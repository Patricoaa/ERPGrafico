"""Lo que una variante comparte con su plantilla (ADR-0238, #851)."""

from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from inventory.models import (
    Location,
    Product,
    ProductAttribute,
    ProductAttributeValue,
    ProductCategory,
    StockMove,
    UoM,
    UoMCategory,
    Warehouse,
)
from inventory.services import ProductService

pytestmark = pytest.mark.django_db


@pytest.fixture
def setup():
    category = UoMCategory.objects.create(name="Unidad")
    uom = UoM.objects.create(name="Unidad", ratio=Decimal("1"), category=category)
    template = Product.objects.create(
        name="Tarjeta",
        category=ProductCategory.objects.create(name="Impresos", prefix="IMP"),
        product_type=Product.Type.MANUFACTURABLE,
        uom=uom,
        has_variants=True,
        can_be_sold=False,
        track_inventory=True,
    )
    color = ProductAttribute.objects.create(name="Color")
    values = [ProductAttributeValue.objects.create(attribute=color, value=v) for v in "AB"]
    ProductService.generate_variants(
        template, [{"attribute": color.pk, "values": [v.pk for v in values]}]
    )
    client = APIClient()
    client.force_authenticate(
        user=get_user_model().objects.create_superuser(username="sharing", password="x")
    )
    a, b = template.variants.order_by("id")
    return {
        "client": client,
        "template": template,
        "a": a,
        "b": b,
        "uom": uom,
        "dozen": UoM.objects.create(
            name="Docena", ratio=Decimal("12"), category=category, uom_type="BIGGER"
        ),
    }


def _patch(setup, product, status=200, **data):
    url = f"/api/inventory/products/{product.pk}/"
    response = setup["client"].patch(url, data, format="json")
    assert response.status_code == status, response.content
    for key in ("template", "a", "b"):
        setup[key] = Product.objects.get(pk=setup[key].pk)
    return response


def _move(setup, product):
    warehouse = Warehouse.objects.create(name="Bodega", code="B1")
    location = Location.objects.create(
        name="Estante", location_type=Location.Type.INTERNAL, warehouse=warehouse
    )
    StockMove.objects.create(
        product=product,
        uom=setup["uom"],
        quantity=1,
        source_location=location,
        destination_location=location,
    )


def test_stages_reach_every_variant(setup):
    _patch(setup, setup["template"], mfg_enable_press=True, mfg_press_offset=True)
    for key in ("a", "b"):
        assert setup[key].mfg_enable_press and setup[key].mfg_press_offset


def test_sale_units_reach_every_variant(setup):
    dozen = setup["dozen"]
    _patch(setup, setup["template"], sale_uom=dozen.pk, allowed_sale_uoms=[dozen.pk])
    assert setup["a"].sale_uom_id == dozen.pk
    assert list(setup["a"].allowed_sale_uoms.all()) == [dozen]


def test_a_previous_difference_is_aligned_when_the_template_is_saved(setup):
    Product.objects.filter(pk=setup["a"].pk).update(mfg_enable_prepress=True)
    _patch(setup, setup["template"], cost_price="10")
    assert setup["a"].mfg_enable_prepress is False


def test_a_variant_off_sale_stays_off_when_the_template_is_saved(setup):
    from inventory.testing import set_base_price

    set_base_price(setup["template"], 1190)
    _patch(setup, setup["template"], can_be_sold=True)
    assert setup["a"].can_be_sold and setup["b"].can_be_sold

    _patch(setup, setup["a"], can_be_sold=False)
    _patch(setup, setup["template"], can_be_sold=True, mfg_enable_press=True)
    assert (setup["a"].can_be_sold, setup["b"].can_be_sold) == (False, True)

    _patch(setup, setup["template"], can_be_sold=False)
    assert setup["b"].can_be_sold is False


@pytest.mark.parametrize("change", ["uom", "allows_immediate_delivery"])
def test_a_variant_with_moves_blocks_the_change_for_all(setup, change):
    _move(setup, setup["b"])
    # `allows_immediate_delivery` apaga el control de inventario en `save()`.
    value = setup["dozen"].pk if change == "uom" else True
    response = _patch(setup, setup["template"], status=400, **{change: value})
    assert setup["b"].name in str(response.json())
    for key in ("template", "a", "b"):
        assert setup[key].uom_id == setup["uom"].pk
        assert setup[key].track_inventory is True


def test_an_older_difference_with_moves_does_not_block_saving(setup):
    _move(setup, setup["b"])
    Product.objects.filter(pk=setup["template"].pk).update(
        track_inventory=False, allows_immediate_delivery=True
    )
    _patch(setup, setup["template"], mfg_enable_press=True)
    assert setup["a"].allows_immediate_delivery and not setup["a"].track_inventory
    assert setup["b"].track_inventory and not setup["b"].allows_immediate_delivery
    assert setup["b"].mfg_enable_press


def test_the_type_of_a_template_with_variants_is_fixed(setup):
    response = _patch(setup, setup["template"], status=400, product_type="STORABLE")
    assert "tipo de una plantilla" in str(response.json())


@pytest.mark.parametrize(
    "field", ["mfg_enable_press", "category", "uom", "product_type", "allowed_sale_uoms"]
)
def test_a_variant_cannot_change_shared_data(setup, field):
    other = ProductCategory.objects.create(name="Otra", prefix="OTR")
    value = {
        "mfg_enable_press": True,
        "category": other.pk,
        "uom": setup["dozen"].pk,
        "product_type": "STORABLE",
        "allowed_sale_uoms": [setup["dozen"].pk],
    }[field]
    response = _patch(setup, setup["a"], status=400, **{field: value})
    assert "se define en la plantilla" in str(response.json())


def test_a_variant_accepts_its_own_data_and_unchanged_shared_data(setup):
    variant = setup["a"]
    _patch(setup, variant, code="TAR-A", category=variant.category_id, mfg_enable_press=False)
    assert setup["a"].code == "TAR-A"


def test_a_variant_is_saved_without_its_shared_data(setup):
    url = f"/api/inventory/products/{setup['a'].pk}/"
    response = setup["client"].put(url, {"code": "TAR-A"}, format="json")
    assert response.status_code == 200, response.content
