"""Equivalent materials per BOM line: model, validation, serializer and clone (ADR-0237, #830)."""

from decimal import Decimal

import pytest
from django.db import connection
from django.db.models import Prefetch
from django.test.utils import CaptureQueriesContext
from rest_framework.exceptions import ValidationError

from inventory.models import Product, ProductCategory, UoM, UoMCategory
from inventory.selectors import products_with_stock
from production.models import BillOfMaterials, BillOfMaterialsLine
from production.serializers import BillOfMaterialsLineSerializer, BillOfMaterialsSerializer
from production.services import BillOfMaterialsService


@pytest.fixture
def env(db):
    units, _ = UoMCategory.objects.get_or_create(name="Unidades")
    unit, _ = UoM.objects.get_or_create(name="unidad", defaults={"ratio": 1, "category": units})
    weights, _ = UoMCategory.objects.get_or_create(name="Peso")
    kilo, _ = UoM.objects.get_or_create(name="kilo", defaults={"ratio": 1, "category": weights})
    category, _ = ProductCategory.objects.get_or_create(name="Test", defaults={"prefix": "TST"})

    def product(code, uom=unit, **kwargs):
        return Product.objects.create(
            name=code, internal_code=code, uom=uom, category=category, **kwargs
        )

    made = product("F", product_type=Product.Type.MANUFACTURABLE)
    return {"unit": unit, "kilo": kilo, "product": product, "made": made}


def _line(env, component, substitutes=(), **extra):
    return {
        "component": component,
        "quantity": Decimal("2"),
        "uom": env["unit"],
        "substitutes": [
            {"component": c, "priority": i + 1, "quantity_factor": f}
            for i, (c, f) in enumerate(substitutes)
        ],
        **extra,
    }


def test_substitutes_are_written_with_their_line_and_ordered_by_priority(env):
    a, b, c = env["product"]("A"), env["product"]("B"), env["product"]("C")
    bom = BillOfMaterials.objects.create(product=env["made"], name="v1")
    BillOfMaterialsService.replace_lines(
        bom, [_line(env, a, [(b, Decimal("1.5")), (c, Decimal("1"))])]
    )
    line = bom.lines.get()
    assert [(s.component_id, s.priority, s.quantity_factor) for s in line.substitutes.all()] == [
        (b.id, 1, Decimal("1.5000")),
        (c.id, 2, Decimal("1.0000")),
    ]


def test_replace_recreates_substitutes_instead_of_accumulating(env):
    a, b = env["product"]("A"), env["product"]("B")
    bom = BillOfMaterials.objects.create(product=env["made"], name="v1")
    BillOfMaterialsService.replace_lines(bom, [_line(env, a, [(b, Decimal("1"))])])
    BillOfMaterialsService.replace_lines(bom, [_line(env, a)])
    assert bom.lines.get().substitutes.count() == 0


def test_a_component_appears_once_in_the_whole_bom(env):
    a, b, c = env["product"]("A"), env["product"]("B"), env["product"]("C")
    bom = BillOfMaterials.objects.create(product=env["made"], name="v1")
    with pytest.raises(ValidationError):  # substitute of one line is primary of another
        BillOfMaterialsService.replace_lines(
            bom, [_line(env, a, [(b, Decimal("1"))]), _line(env, b)]
        )
    with pytest.raises(ValidationError):  # same substitute under two lines
        BillOfMaterialsService.replace_lines(
            bom, [_line(env, a, [(c, Decimal("1"))]), _line(env, b, [(c, Decimal("1"))])]
        )


def _serializer(env, lines):
    data = {
        "product": env["made"].pk,
        "name": "v1",
        "lines": [
            {
                "component": ln["component"].pk,
                "quantity": "2",
                "uom": env["unit"].pk,
                "is_outsourced": ln.get("is_outsourced", False),
                "substitutes": [
                    {"component": s["component"].pk, "priority": 1, "quantity_factor": s["f"]}
                    for s in ln.get("subs", [])
                ],
            }
            for ln in lines
        ],
    }
    return BillOfMaterialsSerializer(data=data)


def test_serializer_rejects_factor_not_positive_and_primary_as_substitute(env):
    a, b = env["product"]("A"), env["product"]("B")
    zero = _serializer(env, [{"component": a, "subs": [{"component": b, "f": "0"}]}])
    assert not zero.is_valid()
    same = _serializer(env, [{"component": a, "subs": [{"component": a, "f": "1"}]}])
    assert not same.is_valid()


def test_serializer_rejects_incompatible_unit_category(env):
    a = env["product"]("A")
    paper_kg = env["product"]("K", uom=env["kilo"])
    s = _serializer(env, [{"component": a, "subs": [{"component": paper_kg, "f": "1"}]}])
    assert not s.is_valid()


def test_serializer_roundtrip_exposes_substitutes_with_component_data(env):
    a, b = env["product"]("A"), env["product"]("B")
    s = _serializer(env, [{"component": a, "subs": [{"component": b, "f": "1.2"}]}])
    assert s.is_valid(), s.errors
    bom = s.save()
    data = BillOfMaterialsSerializer(BillOfMaterials.objects.get(pk=bom.pk)).data
    sub = data["lines"][0]["substitutes"][0]
    assert sub["component"] == b.id and sub["component_name"] == "B"
    assert Decimal(str(sub["quantity_factor"])) == Decimal("1.2")


def test_clone_copies_substitutes(env):
    a, b = env["product"]("A"), env["product"]("B")
    source = BillOfMaterials.objects.create(product=env["made"], name="src")
    BillOfMaterialsService.create_lines(source, [_line(env, a, [(b, Decimal("2"))])])
    target = BillOfMaterials.objects.create(product=env["product"]("G"), name="dst")
    BillOfMaterialsService.clone_lines(source, target)
    sub = target.lines.get().substitutes.get()
    assert (sub.component_id, sub.quantity_factor) == (b.id, Decimal("2.0000"))


def test_substitutes_add_no_queries_per_line(env):
    """Same lines with and without substitutes cost the same queries (I14)."""

    def count():
        with CaptureQueriesContext(connection) as ctx:
            stocked = products_with_stock()
            lines = BillOfMaterialsLine.objects.select_related("uom").prefetch_related(
                Prefetch("component", queryset=stocked),
                Prefetch("substitutes__component", queryset=stocked),
            )
            _ = BillOfMaterialsLineSerializer(lines, many=True).data
        return len(ctx)

    bom = BillOfMaterials.objects.create(product=env["made"], name="v1")
    comps = [env["product"](f"C{i}") for i in range(9)]
    BillOfMaterialsService.replace_lines(
        bom, [_line(env, comps[i], [(comps[i + 3], Decimal("1"))]) for i in range(3)]
    )
    with_one = count()
    BillOfMaterialsService.replace_lines(
        bom,
        [
            _line(env, comps[i], [(comps[i + 3], Decimal("1")), (comps[i + 6], Decimal("1"))])
            for i in range(3)
        ],
    )
    assert count() == with_one
