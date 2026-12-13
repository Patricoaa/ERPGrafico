"""#402 (ADR-0204): only a manufacturable may allow immediate delivery."""

import pytest

from inventory.models import Product, ProductCategory, UoM, UoMCategory


@pytest.fixture
def base(db):
    uom = UoM.objects.create(
        name="unidad", ratio=1, category=UoMCategory.objects.create(name="Unidades")
    )
    category = ProductCategory.objects.create(name="Imprenta", prefix="IMP")
    return {"uom": uom, "category": category}


def _make(base, **kwargs):
    return Product.objects.create(
        name="Producto", uom=base["uom"], category=base["category"], **kwargs
    )


@pytest.mark.django_db
def test_manufacturable_goes_to_the_workshop_by_default(base):
    product = _make(base, product_type=Product.Type.MANUFACTURABLE)
    product.refresh_from_db()
    assert product.allows_immediate_delivery is False
    assert product.allows_immediate is False


@pytest.mark.django_db
def test_switching_immediate_delivery_off_takes_effect(base):
    product = _make(base, product_type=Product.Type.MANUFACTURABLE, allows_immediate_delivery=True)
    assert product.allows_immediate is True
    product.allows_immediate_delivery = False
    product.save()
    product.refresh_from_db()
    assert product.allows_immediate is False


@pytest.mark.django_db
@pytest.mark.parametrize(
    "product_type", [Product.Type.STORABLE, Product.Type.SERVICE, Product.Type.CONSUMABLE]
)
def test_other_types_never_allow_immediate_delivery(base, product_type):
    product = _make(base, product_type=product_type, allows_immediate_delivery=True)
    product.refresh_from_db()
    assert product.allows_immediate_delivery is False
    assert product.allows_immediate is False
