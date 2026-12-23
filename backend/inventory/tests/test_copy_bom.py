"""Copia de una LdM a las variantes sin borrar las que ya tienen (#851)."""

import uuid
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from rest_framework.test import APIClient

from inventory.models import Product, ProductCategory, UoM, UoMCategory
from production.models import BillOfMaterials
from production.services import BillOfMaterialsService

pytestmark = pytest.mark.django_db


@pytest.fixture
def env():
    uom = UoM.objects.create(
        name="Unidad", ratio=1, category=UoMCategory.objects.create(name="Unidad")
    )
    category = ProductCategory.objects.create(name="Impresos", prefix="IMP")

    def product(name, **kwargs):
        kwargs.setdefault("product_type", Product.Type.MANUFACTURABLE)
        return Product.objects.create(name=name, uom=uom, category=category, **kwargs)

    def bom(owner, name="LdM", quantity=2):
        created = BillOfMaterials.objects.create(
            product=owner, name=name, yield_quantity=100, yield_uom=uom, estimated_press_min=15
        )
        line = {"component": paper, "quantity": Decimal(quantity), "uom": uom}
        BillOfMaterialsService.create_lines(created, [line])
        return created

    paper = product("Papel", product_type=Product.Type.STORABLE)
    template = product("Tarjeta", has_variants=True)
    a, b = (product(name, parent_template=template) for name in ("Tarjeta A", "Tarjeta B"))
    user = get_user_model().objects.create_superuser(username="copy", password="x")
    return {"template": template, "a": a, "b": b, "bom": bom, "product": product, "user": user}


def _copy(env, status=200, key=None, **data):
    client = APIClient()
    client.force_authenticate(user=env["user"])
    response = client.post(
        f"/api/inventory/products/{env['template'].pk}/bulk-clone-bom/",
        data,
        format="json",
        HTTP_IDEMPOTENCY_KEY=key or str(uuid.uuid4()),
    )
    assert response.status_code == status, response.content
    return response.json()


def test_copies_the_template_bom_and_keeps_existing_ones(env):
    env["bom"](env["template"], quantity=3)
    own = env["bom"](env["a"], "Propia")

    result = _copy(env)

    assert result == {"created": [env["b"].pk], "replaced": [], "skipped": [env["a"].pk]}
    own.refresh_from_db()
    assert own.active and own.lines.count() == 1
    copied = env["b"].boms.get()
    assert (copied.active, copied.yield_quantity, copied.estimated_press_min) == (True, 100, 15)
    assert copied.lines.get().quantity == 3
    env["b"].refresh_from_db()
    assert env["b"].has_bom


def test_replacing_keeps_the_previous_bom_as_not_active(env):
    env["bom"](env["template"], quantity=3)
    own = env["bom"](env["a"], "Propia")

    result = _copy(env, variant_ids=[env["a"].pk], replace=True)

    assert result == {"created": [], "replaced": [env["a"].pk], "skipped": []}
    own.refresh_from_db()
    assert own.active is False and own.lines.count() == 1
    assert env["a"].boms.get(active=True).lines.get().quantity == 3


def test_copies_from_another_variant_and_never_onto_itself(env):
    source = env["bom"](env["a"])
    result = _copy(env, source_variant=env["a"].pk, replace=True)
    assert result == {"created": [env["b"].pk], "replaced": [], "skipped": []}
    source.refresh_from_db()
    assert source.active and env["a"].boms.count() == 1


def test_a_retry_with_the_same_key_copies_once(env):
    env["bom"](env["template"])
    first = _copy(env, key="copia-1", replace=True)
    assert _copy(env, key="copia-1", replace=True) == first
    assert env["a"].boms.count() == 1


def test_without_a_source_bom_nothing_changes(env):
    own = env["bom"](env["a"])
    assert "no tiene una LdM vigente" in _copy(env, status=400, replace=True)["error"]
    own.refresh_from_db()
    assert own.active


@pytest.mark.parametrize("case", ["foreign", "archived", "not_manufacturable"])
def test_rejects_invalid_targets_without_partial_copies(env, case):
    env["bom"](env["template"])
    if case == "foreign":
        target = env["product"]("Otro")
    elif case == "archived":
        target = env["product"]("Vieja", parent_template=env["template"], is_active=False)
    else:
        target = env["product"](
            "Guardable", parent_template=env["template"], product_type=Product.Type.STORABLE
        )
    _copy(env, status=400, variant_ids=[env["b"].pk, target.pk])
    assert not env["b"].boms.exists()


def test_replacing_needs_permission_to_change_boms(env):
    env["bom"](env["template"])
    env["user"] = get_user_model().objects.create_user(username="limited", password="x")
    env["user"].user_permissions.set(
        Permission.objects.filter(codename__in=["add_billofmaterials", "view_product"])
    )
    _copy(env, status=403, replace=True)
    assert not env["a"].boms.exists()
    assert len(_copy(env)["created"]) == 2
