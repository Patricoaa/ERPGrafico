"""Nombre y datos heredados de las variantes (ADR-0238)."""

from decimal import Decimal
from importlib import import_module

import pytest
from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from inventory.models import (
    Product,
    ProductAttribute,
    ProductAttributeValue,
    ProductCategory,
    UoM,
    UoMCategory,
)
from inventory.services import ProductService
from inventory.variant_naming import auto_name, refresh_auto_names
from inventory.variant_sharing import VARIANT_SHARED_FIELDS

pytestmark = pytest.mark.django_db


@pytest.fixture
def client():
    client = APIClient()
    user = get_user_model().objects.create_superuser(username="variants", password="x")
    client.force_authenticate(user=user)
    return client


@pytest.fixture
def setup():
    uom = UoM.objects.create(
        name="Unidad", ratio=Decimal("1"), category=UoMCategory.objects.create(name="Unidad")
    )
    template = Product.objects.create(
        name="Tarjeta",
        category=ProductCategory.objects.create(name="Impresos", prefix="IMP"),
        product_type=Product.Type.MANUFACTURABLE,
        uom=uom,
        has_variants=True,
        can_be_sold=False,
        track_inventory=False,
        mfg_enable_prepress=True,
        mfg_prepress_design=True,
        mfg_enable_press=True,
        mfg_press_offset=True,
    )
    template.allowed_sale_uoms.set([uom])
    color = ProductAttribute.objects.create(name="Color")
    size = ProductAttribute.objects.create(name="Tamaño")
    red = ProductAttributeValue.objects.create(attribute=color, value="Rojo")
    blue = ProductAttributeValue.objects.create(attribute=color, value="Azul")
    big = ProductAttributeValue.objects.create(attribute=size, value="Grande")
    ProductService.generate_variants(
        template,
        [
            {"attribute": size.pk, "values": [big.pk]},
            {"attribute": color.pk, "values": [red.pk, blue.pk]},
        ],
    )
    return {"template": template, "red": red, "blue": blue, "big": big}


def _variant(setup, value="red"):
    return Product.objects.get(parent_template=setup["template"], attribute_values=setup[value])


def _put(client, variant, **data):
    payload = {
        "category": variant.category_id,
        "product_type": variant.product_type,
        "uom": variant.uom_id,
        **data,
    }
    response = client.put(f"/api/inventory/products/{variant.pk}/", payload, format="json")
    assert response.status_code == 200, response.content
    variant.refresh_from_db()
    return variant


def test_generated_variants_have_their_full_name(setup):
    names = set(setup["template"].variants.values_list("name", "variant_display_name"))
    assert names == {("Tarjeta (Rojo, Grande)", None), ("Tarjeta (Azul, Grande)", None)}


def test_generated_variant_shares_the_template_data(setup):
    template, variant = setup["template"], _variant(setup)
    template.refresh_from_db()
    for field in VARIANT_SHARED_FIELDS:
        assert getattr(variant, field) == getattr(template, field), field
    assert list(variant.allowed_sale_uoms.all()) == list(template.allowed_sale_uoms.all())
    assert variant.has_bom is False


def test_renaming_the_template_updates_only_automatic_names(client, setup):
    custom = _put(client, _variant(setup, "blue"), name="Tarjeta premium")
    _put(client, setup["template"], name="Tarjeta de visita", has_variants=True)
    custom.refresh_from_db()
    assert custom.name == "Tarjeta premium"
    assert _variant(setup).name == "Tarjeta de visita (Rojo, Grande)"


def test_renaming_an_attribute_value_updates_the_variants(client, setup):
    url = f"/api/inventory/attribute-values/{setup['red'].pk}/"
    response = client.patch(url, {"value": "Carmín"}, format="json")
    assert response.status_code == 200, response.content
    assert _variant(setup).name == "Tarjeta (Carmín, Grande)"


def test_custom_name_and_back_to_automatic(client, setup):
    variant = _put(client, _variant(setup), name="Tarjeta roja")
    assert (variant.name, variant.variant_display_name) == ("Tarjeta roja", "Tarjeta roja")
    _put(client, variant)  # sin `name`: no cambia
    assert variant.name == "Tarjeta roja"
    _put(client, variant, name="")
    assert (variant.name, variant.variant_display_name) == ("Tarjeta (Rojo, Grande)", None)


def test_incoming_display_name_is_ignored(client, setup):
    variant = _put(client, _variant(setup), variant_display_name="Tarjeta (Variante)")
    assert (variant.name, variant.variant_display_name) == ("Tarjeta (Rojo, Grande)", None)


def test_changing_the_attributes_renames_the_variant(client, setup):
    green = ProductAttributeValue.objects.create(attribute=setup["red"].attribute, value="Verde")
    variant = _put(client, _variant(setup), attribute_values=[green.pk, setup["big"].pk])
    assert variant.name == "Tarjeta (Verde, Grande)"


def test_a_plain_product_still_requires_a_name(client, setup):
    template = setup["template"]
    payload = {"category": template.category_id, "product_type": "MANUFACTURABLE"}
    response = client.put(f"/api/inventory/products/{template.pk}/", payload, format="json")
    assert response.status_code == 400
    assert "name" in response.json()["error"]["details"]


def test_create_product_with_a_parent_gets_the_automatic_name(setup):
    template = setup["template"]
    green = ProductAttributeValue.objects.create(attribute=setup["red"].attribute, value="Verde")
    variant = ProductService.create_product(
        {
            "name": template.name,
            "category": template.category,
            "product_type": template.product_type,
            "uom": template.uom,
            "can_be_sold": False,
            "parent_template": template,
            "attribute_values": [green, setup["big"]],
        }
    )
    assert variant.name == "Tarjeta (Verde, Grande)"


def test_name_fits_the_column(setup):
    assert len(auto_name("x" * 250, [setup["red"], setup["big"]])) == 255


def test_refresh_queries_do_not_grow_with_the_variants(setup):
    def rename(name):
        Product.objects.filter(pk=setup["template"].pk).update(name=name)
        with CaptureQueriesContext(connection) as queries:
            refresh_auto_names(setup["template"].variants.all())
        return len(queries)

    before = rename("Uno")
    color = setup["red"].attribute
    values = [
        ProductAttributeValue.objects.create(attribute=color, value=f"C{i}") for i in range(8)
    ]
    ProductService.generate_variants(
        setup["template"],
        [
            {"attribute": color.pk, "values": [v.pk for v in values]},
            {"attribute": setup["big"].attribute_id, "values": [setup["big"].pk]},
        ],
    )
    assert rename("Dos") == before


@pytest.mark.parametrize(
    ("name", "display", "expected"),
    [
        ("Tarjeta", "Tarjeta (Variante)", ("Tarjeta (Rojo, Grande)", None)),
        ("Tarjeta", None, ("Tarjeta (Rojo, Grande)", None)),
        ("Tarjeta", "Tarjeta (Grande, Rojo)", ("Tarjeta (Rojo, Grande)", None)),
        ("Tarjeta", "La roja", ("La roja", "La roja")),
        ("Tarjeta roja", "Tarjeta (Variante)", ("Tarjeta roja", "Tarjeta roja")),
        ("Tarjeta (Rojo, Grande)", None, ("Tarjeta (Rojo, Grande)", None)),
    ],
)
def test_migration_of_existing_names(setup, name, display, expected):
    variant = _variant(setup)
    Product.objects.filter(pk=variant.pk).update(name=name, variant_display_name=display)
    migration = import_module("inventory.migrations.0053_variant_full_names")
    for _ in range(2):  # repetirla no cambia nada
        migration.forwards(django_apps, None)
        variant.refresh_from_db()
        assert (variant.name, variant.variant_display_name) == expected
