"""Lista revisada de variantes: crear, corregir y restaurar en una operación (ADR-0239, #851)."""

import pytest
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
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
    next_internal_codes,
)
from inventory.services import ProductService
from inventory.variant_set import MAX_VARIANTS

pytestmark = pytest.mark.django_db


@pytest.fixture
def env():
    uom = UoM.objects.create(
        name="Unidad", ratio=1, category=UoMCategory.objects.create(name="Unidad")
    )
    category = ProductCategory.objects.create(name="Impresos", prefix="IMP")
    template = Product.objects.create(
        name="Tarjeta", category=category, uom=uom, has_variants=True, can_be_sold=False
    )
    values = {}
    for name, options in (("Papel", ("Couché", "Bond")), ("Terminación", ("Mate", "Brillo"))):
        attribute = ProductAttribute.objects.create(name=name)
        for option in options:
            values[option] = ProductAttributeValue.objects.create(attribute=attribute, value=option)
    client = APIClient()
    client.force_authenticate(
        user=get_user_model().objects.create_superuser(username="variants", password="x")
    )
    return {"template": template, "values": values, "client": client, "uom": uom}


def _ids(env, *names):
    return [env["values"][name].pk for name in names]


def _save(env, *rows, status=200):
    url = f"/api/inventory/products/{env['template'].pk}/save-variants/"
    response = env["client"].post(url, {"variants": list(rows)}, format="json")
    assert response.status_code == status, response.content
    return response.json()


def _names(env, **filters):
    return sorted(env["template"].variants.filter(**filters).values_list("name", flat=True))


def _patch(env, product, status=200, **data):
    url = f"/api/inventory/products/{product.pk}/"
    response = env["client"].patch(url, data, format="json")
    assert response.status_code == status, response.content
    return response.json()


def test_creates_only_the_reviewed_combinations_with_their_names(env):
    result = _save(
        env,
        {"values": _ids(env, "Couché", "Mate")},
        {"values": _ids(env, "Bond", "Brillo"), "name": "Tarjeta económica"},
    )
    assert len(result["created"]) == 2 and not result["updated"] and not result["restored"]
    assert _names(env) == ["Tarjeta (Couché, Mate)", "Tarjeta económica"]
    codes = set(env["template"].variants.values_list("internal_code", flat=True))
    assert codes == {"IMP-0002", "IMP-0003"}


def test_corrects_a_value_and_keeps_a_custom_name(env):
    auto, custom = _save(
        env,
        {"values": _ids(env, "Couché", "Mate")},
        {"values": _ids(env, "Bond", "Mate"), "name": "Económica"},
    )["created"]
    result = _save(
        env,
        {"id": auto, "values": _ids(env, "Couché", "Brillo")},
        {"id": custom, "values": _ids(env, "Bond", "Brillo")},
    )
    assert result["updated"] == [auto, custom]
    assert _names(env) == ["Económica", "Tarjeta (Couché, Brillo)"]
    _save(env, {"id": custom, "name": None})
    assert _names(env) == ["Tarjeta (Bond, Brillo)", "Tarjeta (Couché, Brillo)"]


def test_two_variants_can_swap_their_values(env):
    a, b = _save(env, {"values": _ids(env, "Couché")}, {"values": _ids(env, "Bond")})["created"]
    _save(
        env,
        {"id": a, "values": _ids(env, "Bond")},
        {"id": b, "values": _ids(env, "Couché")},
    )
    assert Product.objects.get(pk=a).name == "Tarjeta (Bond)"
    assert Product.objects.get(pk=b).name == "Tarjeta (Couché)"


def test_a_new_attribute_needs_a_value_in_every_active_variant(env):
    a, b = _save(env, {"values": _ids(env, "Couché")}, {"values": _ids(env, "Bond")})["created"]
    new = {"values": _ids(env, "Couché", "Brillo")}
    error = _save(env, {"id": a, "values": _ids(env, "Couché", "Mate")}, new, status=400)
    assert "Tarjeta (Bond)" in str(error)
    assert _names(env) == ["Tarjeta (Bond)", "Tarjeta (Couché)"]

    _save(
        env,
        {"id": a, "values": _ids(env, "Couché", "Mate")},
        {"id": b, "values": _ids(env, "Bond", "Mate")},
        new,
    )
    assert len(_names(env)) == 3


def test_an_archived_combination_is_restored_not_duplicated(env):
    old = _save(env, {"values": _ids(env, "Couché")})["created"][0]
    Product.objects.filter(pk=old).update(is_active=False)
    assert _save(env, {"values": _ids(env, "Couché")}) == {
        "created": [],
        "updated": [],
        "restored": [old],
    }
    assert env["template"].variants.get().is_active


def test_saving_the_same_rows_changes_nothing(env):
    a = _save(env, {"values": _ids(env, "Couché")})["created"][0]
    result = _save(env, {"id": a, "values": _ids(env, "Couché")})
    assert result == {"created": [], "updated": [], "restored": []}
    assert Product.objects.get(pk=a).history.count() == 1


@pytest.mark.parametrize(
    ("rows", "key"),
    [
        (lambda e: [{"values": _ids(e, "Couché", "Bond")}], "variants.0.values"),
        (lambda e: [{"values": [999999]}], "variants.0.values"),
        (lambda e: [{"values": []}], "variants.0.values"),
        (lambda e: [{"values": "x"}], "variants.0.values"),
        (lambda e: [{"name": "Sin atributos"}], "variants.0.values"),
        (lambda e: [{"values": _ids(e, "Bond"), "name": "x" * 256}], "variants.0.name"),
        (lambda e: [{"id": 999999, "name": "Ajena"}], "variants.0.id"),
        (lambda e: [{"values": _ids(e, "Bond")}] * 2, "variants.1.values"),
        (
            lambda e: [{"values": _ids(e, "Bond")}, {"values": _ids(e, "Couché", "Mate")}],
            "variants.1.values",
        ),
        (lambda e: ["x"], "variants.0"),
        (lambda e: [], "variants"),
    ],
)
def test_rejects_the_row_that_is_wrong_and_creates_nothing(env, rows, key):
    assert key in _save(env, *rows(env), status=400)
    assert not env["template"].variants.exists()


def test_rejects_a_combination_in_use(env):
    _save(env, {"values": _ids(env, "Couché")})
    error = _save(env, {"values": _ids(env, "Couché")}, status=400)
    assert "Tarjeta (Couché)" in str(error["variants.0.values"])


def test_the_limit_counts_existing_variants(env):
    attribute = env["values"]["Couché"].attribute
    values = ProductAttributeValue.objects.bulk_create(
        ProductAttributeValue(attribute=attribute, value=f"P{i}") for i in range(3)
    )
    pks = ProductAttributeValue.objects.filter(value__in=[v.value for v in values])
    Product.objects.bulk_create(
        Product(
            name=f"V{i}",
            internal_code=f"X-{i}",
            category=env["template"].category,
            uom=env["uom"],
            parent_template=env["template"],
            is_active=False,
        )
        for i in range(MAX_VARIANTS - 2)
    )
    error = _save(env, *[{"values": [v.pk]} for v in pks], status=400)
    assert str(MAX_VARIANTS) in str(error)


def test_reads_do_not_grow_with_rows(env):
    attribute = env["values"]["Couché"].attribute

    def rows(prefix, count):
        return [
            {"values": [ProductAttributeValue.objects.create(attribute=attribute, value=v).pk]}
            for v in (f"{prefix}{i}" for i in range(count))
        ]

    def selects(payload):
        with CaptureQueriesContext(connection) as captured:
            ids = ProductService.save_variants(env["template"], payload)["created"]
        # Guardar otra vez lo mismo solo lee: ninguna fila cambia.
        same = [{"id": pk, "values": row["values"]} for pk, row in zip(ids, payload, strict=True)]
        with CaptureQueriesContext(connection) as captured:
            ProductService.save_variants(env["template"], same)
        return len(captured)

    assert selects(rows("a", 2)) == selects(rows("b", 12))


def test_creating_a_product_with_its_variants_is_one_operation(env):
    payload = {
        "name": "Afiche",
        "category": env["template"].category_id,
        "uom": env["uom"].pk,
        "product_type": "STORABLE",
        "can_be_sold": False,
        "has_variants": True,
        "new_variants": [{"values": _ids(env, "Bond"), "name": "Afiche básico"}],
    }
    response = env["client"].post("/api/inventory/products/", payload, format="json")
    assert response.status_code == 201, response.content
    assert Product.objects.get(name="Afiche básico").parent_template.name == "Afiche"

    payload.update(name="Otro", new_variants=[{"values": []}])
    response = env["client"].post("/api/inventory/products/", payload, format="json")
    assert response.status_code == 400
    assert not Product.objects.filter(name="Otro").exists()


def test_a_template_with_active_variants_stays_a_template(env):
    variant = Product.objects.get(pk=_save(env, {"values": _ids(env, "Bond")})["created"][0])
    assert "has_variants" in str(_patch(env, env["template"], 400, has_variants=False))
    for value in (False, "false"):
        error = _patch(env, env["template"], 400, is_active=value)
        assert error["restrictions"][0]["type"] == "variants"
    assert "has_variants" in str(_patch(env, variant, 400, has_variants=True))

    _patch(env, variant, is_active=False)
    _patch(env, env["template"], is_active=False)
    assert "is_active" in str(_patch(env, variant, 400, is_active=True))


def test_restoring_or_editing_a_variant_respects_the_set(env):
    a, b = _save(env, {"values": _ids(env, "Couché")}, {"values": _ids(env, "Bond")})["created"]
    a, b = Product.objects.get(pk=a), Product.objects.get(pk=b)
    assert "Tarjeta (Bond)" in str(_patch(env, a, 400, attribute_values=_ids(env, "Bond")))
    _patch(env, a, 400, attribute_values=_ids(env, "Couché", "Mate"))
    _patch(env, a, attribute_values=_ids(env, "Couché"))

    _patch(env, a, is_active=False)
    _save(env, {"id": b.pk, "values": _ids(env, "Bond", "Mate")})
    assert "mismos atributos" in str(_patch(env, a, 400, is_active=True))
    assert _save(env, {"id": a.pk, "values": _ids(env, "Couché", "Mate")})["restored"] == [a.pk]


def test_needs_permission_to_create_and_change(env):
    user = get_user_model().objects.create_user(username="limited", password="x")
    user.user_permissions.set(Permission.objects.filter(codename="add_product"))
    env["client"].force_authenticate(user=user)
    _save(env, {"values": _ids(env, "Bond")}, status=403)


def test_internal_codes_ignore_other_formats(env):
    category = env["template"].category
    Product.objects.filter(pk=env["template"].pk).update(internal_code="IMP-0041")
    Product.objects.create(name="Raro", category=category, uom=env["uom"], internal_code="IMP-9-B")
    assert next_internal_codes(category, 2) == ["IMP-0042", "IMP-0043"]
