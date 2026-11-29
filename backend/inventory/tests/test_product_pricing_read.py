"""Lectura del precio de venta (#276 fase 3, ADR-0163).

El listado expone el precio de lista desde la BASE (anotado en SQL, sin N+1) y `price_mode`; el
detalle trae el bloque `pricing` con la misma forma que la escritura, más los ajustes heredados.
"""
from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from inventory.models import PricingRule, Product, ProductCategory, UoM, UoMCategory

BASE = PricingRule.Layer.BASE
ADJ = PricingRule.Layer.ADJUSTMENT
URL = "/api/inventory/products/"
VARIANTS = "?show_technical_variants=true"


@pytest.fixture
def api(db):
    from django.contrib.auth import get_user_model

    client = APIClient()
    client.force_authenticate(
        user=get_user_model().objects.create_superuser(username="pricing-reader", password="x")
    )
    return client


@pytest.fixture
def uom(db):
    return UoM.objects.create(
        name="Unidad", category=UoMCategory.objects.create(name="Unit"), uom_type="REFERENCE"
    )


@pytest.fixture
def category(db):
    return ProductCategory.objects.create(name="Impresos")


@pytest.fixture
def make(uom, category):
    def _make(name="Tarjeta", **kwargs):
        values = dict(
            name=name, category=category, uom=uom, sale_uom=uom, purchase_uom=uom,
            product_type="STORABLE",
        )
        values.update(kwargs)
        return Product.objects.create(**values)

    return _make


def _base(product, mode="FIXED", gross="1450", **kwargs):
    return PricingRule.objects.create(
        name="Precio base", product=product, layer=BASE, base_mode=mode, operator="GE",
        min_quantity=Decimal("0"), uom=product.uom,
        fixed_price_gross=Decimal(gross) if gross is not None else None, **kwargs,
    )


def _adj(owner=None, **kwargs):
    values = dict(
        name="Mayorista", operator="GE", min_quantity=Decimal("10"),
        fixed_price_gross=Decimal("1000"),
    )
    if isinstance(owner, Product):
        values.update(product=owner, uom=owner.uom)
    elif owner is not None:
        values.update(category=owner)
    values.update(kwargs)
    return PricingRule.objects.create(**values)


def _rows(api, query=""):
    response = api.get(f"{URL}{query}")
    assert response.status_code == 200
    return {row["name"]: row for row in response.data["results"]}


@pytest.mark.django_db
def test_list_exposes_list_price_and_mode(api, make):
    _base(make("Tarjeta"), gross="1450")

    row = _rows(api)["Tarjeta"]

    assert row["list_price_gross"] == 1450
    assert row["list_price_net"] == 1218
    assert row["price_mode"] == "FIXED"


@pytest.mark.django_db
def test_list_open_product_nulls(api, make):
    _base(make("Diseño"), mode="OPEN", gross=None)

    row = _rows(api)["Diseño"]

    assert row["price_mode"] == "OPEN"
    assert row["list_price_gross"] is None
    assert row["list_price_net"] is None
    assert row["effective_price"] is None
    assert row["effective_price_net"] is None


@pytest.mark.django_db
def test_list_inherit_and_surcharge_variants(api, make):
    template = make("Polera", has_variants=True)
    _base(template, gross="1450")
    make("Polera S", parent_template=template)
    _base(make("Polera XL", parent_template=template), mode="SURCHARGE", gross="600")
    _base(make("Polera única", parent_template=template), gross="990")

    rows = _rows(api, VARIANTS)

    assert rows["Polera S"]["price_mode"] == "INHERIT"
    assert rows["Polera S"]["list_price_gross"] == 1450
    assert rows["Polera XL"]["price_mode"] == "SURCHARGE"
    assert rows["Polera XL"]["list_price_gross"] == 2050
    assert rows["Polera única"]["price_mode"] == "FIXED"
    assert rows["Polera única"]["list_price_gross"] == 990
    assert rows["Polera"]["min_variant_price_gross"] == 990


@pytest.mark.django_db
def test_list_variants_of_open_template_are_open(api, make):
    template = make("Servicio", has_variants=True)
    _base(template, mode="OPEN", gross=None)
    make("Servicio A", parent_template=template)
    _base(make("Servicio B", parent_template=template), mode="SURCHARGE", gross="600")

    rows = _rows(api, VARIANTS)

    for name in ("Servicio A", "Servicio B"):
        assert rows[name]["price_mode"] == "OPEN"
        assert rows[name]["list_price_gross"] is None
    assert rows["Servicio"]["min_variant_price_gross"] is None


@pytest.mark.django_db
def test_list_without_base_has_no_list_price(api, make):
    make("Sin base")

    row = _rows(api)["Sin base"]

    assert row["list_price_gross"] is None
    assert row["price_mode"] is None


@pytest.mark.django_db
def test_list_ignores_inactive_base(api, make):
    product = make("Tarjeta")
    _base(product, gross="999", active=False)
    _base(product, gross="1450")

    assert _rows(api)["Tarjeta"]["list_price_gross"] == 1450


@pytest.mark.django_db
def test_list_ordering_by_list_price(api, make):
    for name, gross in (("Bond", "3000"), ("Couché", "1000"), ("Cyan", "2000")):
        _base(make(name), gross=gross)

    response = api.get(f"{URL}?ordering=-list_price_gross,-id")
    assert response.status_code == 200
    assert [r["name"] for r in response.data["results"]] == ["Bond", "Cyan", "Couché"]
    response = api.get(f"{URL}?ordering=list_price_gross,id")
    assert [r["name"] for r in response.data["results"]] == ["Couché", "Cyan", "Bond"]


def _catalog(make, start, count):
    for i in range(start, start + count):
        template = make(f"Plantilla {i}", has_variants=True)
        _base(template, gross="1000")
        make(f"Plantilla {i} A", parent_template=template)
        _base(make(f"Plantilla {i} B", parent_template=template), mode="SURCHARGE", gross="300")
        _base(make(f"Simple {i}"), mode="OPEN" if i % 2 else "FIXED", gross=None if i % 2 else "500")


@pytest.mark.django_db
def test_list_query_count_constant(api, make):
    _catalog(make, 0, 1)
    with CaptureQueriesContext(connection) as small:
        assert api.get(f"{URL}{VARIANTS}").status_code == 200
    _catalog(make, 1, 2)
    with CaptureQueriesContext(connection) as big:
        response = api.get(f"{URL}{VARIANTS}")
    assert response.status_code == 200
    assert response.data["count"] == 12
    assert len(big) == len(small)


@pytest.mark.django_db
def test_detail_pricing_block(api, make, category):
    product = make("Tarjeta")
    base = _base(product, gross="1450")
    active = _adj(product, name="Mayorista")
    inactive = _adj(product, name="Antigua", min_quantity=Decimal("50"), active=False)
    from_category = _adj(category, name="Categoría", rule_type="DISCOUNT_PERCENTAGE",
                         fixed_price_gross=None, discount_percentage=Decimal("5"))
    _adj(category, name="Categoría inactiva", active=False)

    response = api.get(f"{URL}{product.id}/")

    assert response.status_code == 200
    data = response.data
    assert data["list_price_gross"] == 1450
    assert data["price_mode"] == "FIXED"
    pricing = data["pricing"]
    assert pricing["base"] == {"id": base.id, "mode": "FIXED", "gross": 1450, "net": 1218}
    assert {a["id"] for a in pricing["adjustments"]} == {active.id, inactive.id}
    adjustment = next(a for a in pricing["adjustments"] if a["id"] == active.id)
    assert adjustment["name"] == "Mayorista"
    assert adjustment["uom_name"] == "Unidad"
    assert adjustment["layer"] == ADJ
    assert pricing["inherited_adjustments"] == [{
        "id": from_category.id, "name": "Categoría", "scope": "category",
        "rule_type": "DISCOUNT_PERCENTAGE", "fixed_price_gross": None,
        "discount_percentage": "5.00", "operator": "GE", "min_quantity": "10.0000",
        "max_quantity": None, "uom": None,
    }]


@pytest.mark.django_db
def test_detail_pricing_block_of_variants(api, make):
    template = make("Polera", has_variants=True)
    _base(template, gross="1450")
    template_adj = _adj(template, name="Docena", min_quantity=Decimal("12"))
    inherit = make("Polera S", parent_template=template)
    surcharge = make("Polera XL", parent_template=template)
    surcharge_base = _base(surcharge, mode="SURCHARGE", gross="600")
    fixed = make("Polera única", parent_template=template)
    _base(fixed, gross="990")

    inherit_pricing = api.get(f"{URL}{inherit.id}/").data["pricing"]
    assert inherit_pricing["base"] == {"id": None, "mode": "INHERIT", "gross": None, "net": None}
    assert inherit_pricing["adjustments"] == []
    assert [(a["id"], a["scope"]) for a in inherit_pricing["inherited_adjustments"]] == [
        (template_adj.id, "template")
    ]

    surcharge_data = api.get(f"{URL}{surcharge.id}/").data
    assert surcharge_data["pricing"]["base"] == {
        "id": surcharge_base.id, "mode": "SURCHARGE", "gross": 600, "net": 504,
    }
    assert surcharge_data["list_price_gross"] == 2050
    assert [a["scope"] for a in surcharge_data["pricing"]["inherited_adjustments"]] == ["template"]

    assert api.get(f"{URL}{fixed.id}/").data["pricing"]["inherited_adjustments"] == []

    template_data = api.get(f"{URL}{template.id}/").data
    variants = {v["name"]: v for v in template_data["variants"]}
    assert variants["Polera S"]["list_price_gross"] == 1450
    assert variants["Polera XL"]["list_price_gross"] == 2050
    assert variants["Polera XL"]["effective_price"] == 2050
    assert variants["Polera única"]["pricing"]["base"]["mode"] == "FIXED"


def _template_with_variants(make, start, count, template=None):
    if template is None:
        template = make("Plantilla", has_variants=True)
        _base(template, gross="1000")
        _adj(template, name="Docena", min_quantity=Decimal("12"))
        _adj(template.category, name="Categoría", min_quantity=Decimal("24"))
    for i in range(start, start + count):
        variant = make(f"Variante {i}", parent_template=template)
        if i % 2:
            _base(variant, mode="SURCHARGE", gross="200")
    return template


# Tablas que lee el precio (BASE, ajustes, precios por unidad transitorios, plantilla, categoría).
_PRICING_TABLES = (
    '"inventory_pricingrule"', '"inventory_productuomprice"', 'FROM "inventory_product" ',
    'FROM "inventory_productcategory"',
)


def _pricing_queries(ctx):
    return [q["sql"] for q in ctx.captured_queries if any(t in q["sql"] for t in _PRICING_TABLES)]


@pytest.mark.django_db
def test_detail_query_count_constant_in_variants(api, make):
    """El precio de las variantes anidadas no hace queries por variante.

    Solo cuenta las queries de precio: el detalle anidado arrastra otros N+1 previos (BOM, adjuntos,
    reservas, unidades, edit policy) que no son de esta tarea.
    """
    template = _template_with_variants(make, 0, 2)
    with CaptureQueriesContext(connection) as small:
        assert api.get(f"{URL}{template.id}/").status_code == 200
    _template_with_variants(make, 2, 4, template)
    with CaptureQueriesContext(connection) as big:
        response = api.get(f"{URL}{template.id}/")
    assert response.status_code == 200
    assert len(response.data["variants"]) == 6
    assert _pricing_queries(small)
    assert len(_pricing_queries(big)) == len(_pricing_queries(small))


@pytest.mark.django_db
def test_variants_action_exposes_list_price(api, make):
    template = make("Polera", has_variants=True)
    _base(template, gross="1450")
    make("Polera S", parent_template=template)

    response = api.get(f"{URL}{template.id}/variants/")

    assert response.status_code == 200
    assert response.data[0]["list_price_gross"] == 1450
    assert response.data[0]["price_mode"] == "INHERIT"


@pytest.mark.django_db
def test_groups_endpoint_tolerates_list_price_annotations(api, make):
    """`groups/` reutiliza el queryset anotado del listado (ADR-0158 §7)."""
    _base(make("Bond"), gross="3000")
    _base(make("Diseño"), mode="OPEN", gross=None)

    response = api.get(f"{URL}groups/?group_by=category&ordering=-list_price_gross")

    assert response.status_code == 200


def test_annotate_list_price_reads_each_source_once():
    """Una subquery para el modo y otra para el bruto, sin JOINs (presupuesto de `test_product_list_joins`).

    Antes, cada `When` copiaba los alias de Subquery: 29 SELECT por fila (44 ordenando por precio).
    Ahora 3 (la query + 2 subqueries); ordenar por `list_price_gross` copia la del bruto: 4.
    """
    from inventory.pricing_inputs import annotate_list_price

    qs = annotate_list_price(Product.objects.all())
    plain = str(qs.query)
    assert plain.count("SELECT") == 3
    assert plain.count(" JOIN ") == 0
    assert str(qs.order_by("-list_price_gross", "-id").query).count("SELECT") == 4


def test_create_response_includes_pricing(api, uom, category):
    """El drawer sigue con la respuesta del POST si falla el refetch: debe traer `pricing`."""
    r = api.post(URL, {
        "name": "Tarjeta", "category": category.id, "product_type": "STORABLE", "uom": uom.id,
        "pricing": {
            "base": {"mode": "FIXED", "gross": 1190},
            "adjustments": [{
                "name": "Mayorista", "uom": uom.id, "operator": "GE", "min_quantity": 10,
                "rule_type": "FIXED", "fixed_price_gross": 1000,
            }],
        },
    }, format="json")
    assert r.status_code == 201, r.json()
    pricing = r.json()["pricing"]
    assert (pricing["base"]["mode"], pricing["base"]["gross"]) == ("FIXED", 1190)
    assert [a["name"] for a in pricing["adjustments"]] == ["Mayorista"]
