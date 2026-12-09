"""#402, phase 0: a manufacturable is exactly one of Express or Advanced."""

import pytest

from inventory.models import Product, ProductCategory, UoM, UoMCategory


@pytest.fixture
def base(db):
    uom = UoM.objects.create(name="unidad", ratio=1, category=UoMCategory.objects.create(name="Unidades"))
    category = ProductCategory.objects.create(name="Imprenta", prefix="IMP")
    return {"uom": uom, "category": category}


def _make(base, **kwargs):
    return Product.objects.create(name="Producto", uom=base["uom"], category=base["category"], **kwargs)


@pytest.mark.django_db
def test_manufacturable_without_flags_becomes_advanced(base):
    """The form used to save both flags off ("Simple") while displaying Advanced."""
    product = _make(base, product_type=Product.Type.MANUFACTURABLE)
    product.refresh_from_db()
    assert product.requires_advanced_manufacturing is True
    assert product.mfg_auto_finalize is False
    assert product.is_express is False


@pytest.mark.django_db
def test_express_turns_advanced_off(base):
    product = _make(
        base,
        product_type=Product.Type.MANUFACTURABLE,
        mfg_auto_finalize=True,
        requires_advanced_manufacturing=True,
    )
    product.refresh_from_db()
    assert product.is_express is True
    assert product.requires_advanced_manufacturing is False


@pytest.mark.django_db
def test_switching_express_to_advanced_takes_effect(base):
    product = _make(base, product_type=Product.Type.MANUFACTURABLE, mfg_auto_finalize=True)
    product.mfg_auto_finalize = False
    product.save()
    product.refresh_from_db()
    assert product.is_express is False
    assert product.requires_advanced_manufacturing is True


@pytest.mark.django_db
@pytest.mark.parametrize("product_type", [Product.Type.STORABLE, Product.Type.SERVICE, Product.Type.CONSUMABLE])
def test_other_types_carry_no_manufacturing_flags(base, product_type):
    product = _make(
        base, product_type=product_type, mfg_auto_finalize=True, requires_advanced_manufacturing=True
    )
    product.refresh_from_db()
    assert product.mfg_auto_finalize is False
    assert product.requires_advanced_manufacturing is False
    assert product.is_express is False
