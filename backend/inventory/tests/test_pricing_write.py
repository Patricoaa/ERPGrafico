"""`Product.pricing`: única vía de escritura del precio de venta (#276 fase 3, ADR-0163).

Upsert por diferencia de BASE + ADJUSTMENT dentro de la transacción del producto, con las
invariantes I3-I5/I7 y los solapes como 400 con ruta.
"""

import json
from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from inventory.models import PricingRule, Product, ProductCategory, UoM, UoMCategory

BASE = PricingRule.Layer.BASE
ADJ = PricingRule.Layer.ADJUSTMENT
URL = "/api/inventory/products/"


@pytest.fixture
def api(db):
    from django.contrib.auth import get_user_model

    client = APIClient()
    client.force_authenticate(
        user=get_user_model().objects.create_superuser(username="pricing-writer", password="x")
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
    def _make(**kwargs):
        values = dict(
            name="Tarjeta",
            category=category,
            uom=uom,
            sale_uom=uom,
            purchase_uom=uom,
            product_type="STORABLE",
        )
        values.update(kwargs)
        return Product.objects.create(**values)

    return _make


def _base(product, mode="FIXED", gross="1190", **kwargs):
    return PricingRule.objects.create(
        name="Precio base",
        product=product,
        layer=BASE,
        base_mode=mode,
        operator="GE",
        min_quantity=Decimal("0"),
        uom=product.uom,
        fixed_price_gross=Decimal(gross) if gross is not None else None,
        **kwargs,
    )


def _adj(product, **kwargs):
    values = dict(
        name="Mayorista",
        product=product,
        operator="GE",
        min_quantity=Decimal("10"),
        uom=product.uom,
        fixed_price_gross=Decimal("1000"),
    )
    values.update(kwargs)
    return PricingRule.objects.create(**values)


def _details(response):
    return response.json()["error"]["details"]


def _patch(api, product, payload):
    return api.patch(f"{URL}{product.id}/", payload, format="json")


def _create_payload(uom, category, **kwargs):
    payload = {
        "name": "Tarjeta",
        "category": category.id,
        "product_type": "STORABLE",
        "uom": uom.id,
    }
    payload.update(kwargs)
    return payload


# --- Alta -------------------------------------------------------------------------------------


def test_create_with_fixed_base_and_adjustment(api, uom, category):
    pricing = {
        "base": {"mode": "FIXED", "gross": 1450},
        "adjustments": [
            {
                "name": "Mayorista",
                "operator": "GE",
                "min_quantity": 10,
                "rule_type": "FIXED",
                "fixed_price_gross": 1200,
                "uom": uom.id,
            },
        ],
    }
    r = api.post(URL, _create_payload(uom, category, pricing=pricing), format="json")
    assert r.status_code == 201, r.json()
    product = Product.objects.get(pk=r.json()["id"])
    base = product.pricing_rules.get(layer=BASE, active=True)
    assert (base.base_mode, base.fixed_price_gross, base.fixed_price) == (
        "FIXED",
        Decimal("1450"),
        Decimal("1218"),
    )
    assert base.uom_id == uom.id and base.min_quantity == 0 and base.operator == "GE"
    adj = product.pricing_rules.get(layer=ADJ)
    assert (adj.name, adj.min_quantity, adj.fixed_price_gross) == (
        "Mayorista",
        Decimal("10"),
        Decimal("1200"),
    )


def test_create_multipart_with_pricing_json_string(api, uom, category):
    pricing = {"base": {"mode": "FIXED", "gross": 1450}}
    r = api.post(
        URL, _create_payload(uom, category, pricing=json.dumps(pricing)), format="multipart"
    )
    assert r.status_code == 201, r.json()
    base = PricingRule.objects.get(product_id=r.json()["id"], layer=BASE)
    assert base.fixed_price_gross == Decimal("1450")


def test_create_sellable_without_base_is_400(api, uom, category):
    r = api.post(URL, _create_payload(uom, category), format="json")
    assert r.status_code == 400
    assert "pricing.base" in _details(r)
    assert not Product.objects.filter(name="Tarjeta").exists()


def test_create_purchase_only_service_needs_no_base(api, uom, category):
    """Un servicio que solo se compra (p. ej. con contrato, ADR-0215) no lleva precio base."""
    r = api.post(
        URL,
        _create_payload(uom, category, product_type="SERVICE", can_be_sold=False),
        format="json",
    )
    assert r.status_code == 201, r.json()
    assert not PricingRule.objects.filter(product_id=r.json()["id"]).exists()


# --- Edición ----------------------------------------------------------------------------------


def test_patch_without_pricing_leaves_rules(api, make):
    product = make()
    base = _base(product)
    adj = _adj(product)
    r = _patch(api, product, {"name": "Tarjeta nueva"})
    assert r.status_code == 200, r.json()
    base.refresh_from_db()
    adj.refresh_from_db()
    assert base.active and adj.active
    assert base.fixed_price_gross == Decimal("1190")


def test_patch_updates_base_in_place(api, make):
    product = make()
    base = _base(product)
    r = _patch(api, product, {"pricing": {"base": {"id": base.id, "mode": "FIXED", "gross": 2380}}})
    assert r.status_code == 200, r.json()
    base.refresh_from_db()
    assert (base.fixed_price_gross, base.fixed_price) == (Decimal("2380"), Decimal("2000"))
    assert product.pricing_rules.filter(layer=BASE).count() == 1


def test_missing_adjustment_is_deactivated_not_deleted(api, make):
    product = make()
    base = _base(product)
    kept = _adj(product, name="Kept", min_quantity=Decimal("5"))
    dropped = _adj(product, name="Dropped", min_quantity=Decimal("10"))
    r = _patch(
        api,
        product,
        {
            "pricing": {
                "base": {"id": base.id, "mode": "FIXED", "gross": 1190},
                "adjustments": [
                    {
                        "id": kept.id,
                        "name": "Kept",
                        "operator": "GE",
                        "min_quantity": 5,
                        "rule_type": "FIXED",
                        "fixed_price_gross": 900,
                        "uom": product.uom_id,
                    }
                ],
            }
        },
    )
    assert r.status_code == 200, r.json()
    kept.refresh_from_db()
    dropped.refresh_from_db()
    assert kept.active and kept.fixed_price_gross == Decimal("900")
    assert dropped.active is False
    assert PricingRule.objects.filter(pk=dropped.pk).exists()


def test_foreign_adjustment_id_is_400(api, make):
    product = make()
    _base(product)
    other = make(name="Otro")
    foreign = _adj(other)
    r = _patch(
        api,
        product,
        {
            "pricing": {
                "adjustments": [
                    {
                        "id": foreign.id,
                        "name": "X",
                        "operator": "GE",
                        "min_quantity": 1,
                        "rule_type": "FIXED",
                        "fixed_price_gross": 900,
                    },
                ]
            }
        },
    )
    assert r.status_code == 400
    assert "pricing.adjustments.0.id" in _details(r)


def test_invalid_adjustment_field_path(api, make):
    product = make()
    _base(product)
    r = _patch(
        api,
        product,
        {
            "pricing": {
                "adjustments": [
                    {
                        "name": "X",
                        "operator": "NOPE",
                        "min_quantity": 1,
                        "rule_type": "FIXED",
                        "fixed_price_gross": 900,
                    },
                ]
            }
        },
    )
    assert r.status_code == 400
    assert "pricing.adjustments.0.operator" in _details(r)


def test_open_with_active_adjustment_is_400(api, make):
    product = make()
    base = _base(product)
    _adj(product)
    r = _patch(api, product, {"pricing": {"base": {"id": base.id, "mode": "OPEN"}}})
    assert r.status_code == 400
    assert "pricing.base.mode" in _details(r)
    base.refresh_from_db()
    assert base.base_mode == "FIXED"


def test_open_with_deactivated_adjustments_ok(api, make):
    product = make()
    base = _base(product)
    adj = _adj(product)
    r = _patch(
        api, product, {"pricing": {"base": {"id": base.id, "mode": "OPEN"}, "adjustments": []}}
    )
    assert r.status_code == 200, r.json()
    base.refresh_from_db()
    adj.refresh_from_db()
    assert (base.base_mode, base.fixed_price_gross, base.fixed_price) == ("OPEN", None, None)
    assert base.active and adj.active is False


def test_fixed_zero_is_400(api, make):
    product = make()
    base = _base(product)
    r = _patch(api, product, {"pricing": {"base": {"id": base.id, "mode": "FIXED", "gross": 0}}})
    assert r.status_code == 400
    assert "pricing.base.gross" in _details(r)


def test_surcharge_on_product_without_template_is_400(api, make):
    product = make()
    _base(product)
    r = _patch(api, product, {"pricing": {"base": {"mode": "SURCHARGE", "gross": 100}}})
    assert r.status_code == 400
    assert "pricing.base.mode" in _details(r)


def test_enable_can_be_sold_without_base_is_400(api, make):
    product = make(can_be_sold=False)
    r = _patch(api, product, {"can_be_sold": True})
    assert r.status_code == 400
    assert "pricing.base" in _details(r)
    product.refresh_from_db()
    assert product.can_be_sold is False


# --- Variantes --------------------------------------------------------------------------------


@pytest.fixture
def template(make):
    tpl = make(name="Polera", has_variants=True)
    _base(tpl, gross="1190")
    return tpl


@pytest.fixture
def variant(make, template):
    return make(name="Polera Roja", parent_template=template)


def test_variant_inherit_deactivates_own_base(api, variant):
    own = _base(variant, gross="2380")
    r = _patch(api, variant, {"pricing": {"base": {"mode": "INHERIT"}}})
    assert r.status_code == 200, r.json()
    own.refresh_from_db()
    assert own.active is False
    assert not variant.pricing_rules.filter(layer=BASE, active=True).exists()


def test_variant_fixed_then_surcharge_updates_same_row(api, variant):
    r = _patch(api, variant, {"pricing": {"base": {"mode": "FIXED", "gross": 2380}}})
    assert r.status_code == 200, r.json()
    own = variant.pricing_rules.get(layer=BASE, active=True)
    r = _patch(
        api, variant, {"pricing": {"base": {"id": own.id, "mode": "SURCHARGE", "gross": 119}}}
    )
    assert r.status_code == 200, r.json()
    assert variant.pricing_rules.filter(layer=BASE).count() == 1


def test_variant_surcharge(api, variant):
    r = _patch(api, variant, {"pricing": {"base": {"mode": "SURCHARGE", "gross": 119}}})
    assert r.status_code == 200, r.json()
    own = variant.pricing_rules.get(layer=BASE, active=True)
    assert (own.base_mode, own.fixed_price_gross, own.fixed_price) == (
        "SURCHARGE",
        Decimal("119"),
        Decimal("100"),
    )


def test_variant_adjustments_rejected(api, variant):
    r = _patch(api, variant, {"pricing": {"base": {"mode": "INHERIT"}, "adjustments": []}})
    assert r.status_code == 400
    assert "pricing.adjustments" in _details(r)


def test_variant_open_mode_rejected(api, variant):
    r = _patch(api, variant, {"pricing": {"base": {"mode": "OPEN"}}})
    assert r.status_code == 400
    assert "pricing.base.mode" in _details(r)


def test_variant_inherit_of_template_without_base_is_400(api, make):
    tpl = make(name="Sin precio", has_variants=True, can_be_sold=False)
    var = make(name="Sin precio Roja", parent_template=tpl)
    own = _base(var, gross="2380")
    r = _patch(api, var, {"pricing": {"base": {"mode": "INHERIT"}}})
    assert r.status_code == 400
    assert "pricing.base" in _details(r)
    own.refresh_from_db()
    assert own.active is True


def test_variant_updates_inline_pricing(api, template, variant):
    r = _patch(
        api,
        template,
        {
            "variant_updates": [
                {"id": variant.id, "pricing": {"base": {"mode": "SURCHARGE", "gross": 238}}},
            ]
        },
    )
    assert r.status_code == 200, r.json()
    own = variant.pricing_rules.get(layer=BASE, active=True)
    assert own.fixed_price_gross == Decimal("238")


def test_variant_updates_inline_pricing_error_path(api, template, variant):
    r = _patch(
        api,
        template,
        {
            "variant_updates": [
                {"id": variant.id, "pricing": {"base": {"mode": "FIXED", "gross": 0}}},
            ]
        },
    )
    assert r.status_code == 400
    assert "variant_updates.0.pricing.base.gross" in _details(r)


# --- Solapes ----------------------------------------------------------------------------------


def _adj_payload(uom, min_quantity, **kwargs):
    values = {
        "name": f"Escalón {min_quantity}",
        "operator": "GE",
        "min_quantity": min_quantity,
        "rule_type": "FIXED",
        "fixed_price_gross": 900,
        "uom": uom.id,
    }
    values.update(kwargs)
    return values


def test_overlapping_adjustments_400(api, make, uom):
    product = make()
    _base(product)
    r = _patch(
        api,
        product,
        {
            "pricing": {
                "adjustments": [
                    _adj_payload(uom, 10),
                    _adj_payload(uom, 10, fixed_price_gross=800),
                ]
            }
        },
    )
    assert r.status_code == 400
    details = _details(r)
    assert any(k.startswith("pricing.adjustments.") for k in details), details


def test_overlap_with_disjoint_dates_ok(api, make, uom):
    product = make()
    _base(product)
    r = _patch(
        api,
        product,
        {
            "pricing": {
                "adjustments": [
                    _adj_payload(uom, 10, start_date="2026-12-01", end_date="2026-12-31"),
                    _adj_payload(uom, 10, start_date="2027-01-01"),
                ]
            }
        },
    )
    assert r.status_code == 200, r.json()


def test_step_adjustments_ok(api, make, uom):
    product = make()
    _base(product)
    r = _patch(
        api, product, {"pricing": {"adjustments": [_adj_payload(uom, 5), _adj_payload(uom, 10)]}}
    )
    assert r.status_code == 200, r.json()
    assert product.pricing_rules.filter(layer=ADJ, active=True).count() == 2


def test_adjustment_net_only_write_derives_gross(api, make, uom):
    product = make()
    _base(product)
    payload = _adj_payload(uom, 10, fixed_price=1000)
    payload.pop("fixed_price_gross")
    r = _patch(api, product, {"pricing": {"adjustments": [payload]}})
    assert r.status_code == 200, r.json()
    adj = product.pricing_rules.get(layer=ADJ)
    assert (adj.fixed_price, adj.fixed_price_gross) == (Decimal("1000"), Decimal("1190"))


# --- Endpoint de reglas -----------------------------------------------------------------------


def test_pricing_rule_endpoint_rejects_base(api, make):
    product = make()
    r = api.post(
        "/api/inventory/pricing-rules/",
        {
            "name": "Base",
            "product": product.id,
            "uom": product.uom_id,
            "layer": "BASE",
            "base_mode": "FIXED",
            "operator": "GE",
            "min_quantity": 0,
            "fixed_price_gross": 1190,
        },
        format="json",
    )
    assert r.status_code == 400
    assert "layer" in _details(r)
    assert not PricingRule.objects.filter(product=product).exists()


def test_pricing_rule_endpoint_exposes_layer(api, make):
    product = make()
    base = _base(product)
    r = api.get(f"/api/inventory/pricing-rules/{base.id}/")
    assert r.status_code == 200
    assert (r.json()["layer"], r.json()["base_mode"]) == ("BASE", "FIXED")


def test_deactivating_last_base_via_rules_endpoint_is_400(api, make):
    product = make()
    base = _base(product)
    r = api.patch(f"/api/inventory/pricing-rules/{base.id}/", {"active": False}, format="json")
    assert r.status_code == 400
    assert "layer" in _details(r)
    base.refresh_from_db()
    assert base.active is True


def test_pricing_rule_endpoint_overlap_is_400(api, make):
    product = make()
    _base(product)
    _adj(product)
    r = api.post(
        "/api/inventory/pricing-rules/",
        {
            "name": "Dup",
            "product": product.id,
            "uom": product.uom_id,
            "operator": "GE",
            "min_quantity": 10,
            "rule_type": "FIXED",
            "fixed_price_gross": 900,
        },
        format="json",
    )
    assert r.status_code == 400


def test_pricing_rule_endpoint_active_adjustment_on_open_base_is_400(api, make):
    product = make()
    _base(product, mode="OPEN", gross=None)
    r = api.post(
        "/api/inventory/pricing-rules/",
        {
            "name": "Mayorista",
            "product": product.id,
            "uom": product.uom_id,
            "operator": "GE",
            "min_quantity": 10,
            "rule_type": "FIXED",
            "fixed_price_gross": 900,
        },
        format="json",
    )
    assert r.status_code == 400
    assert "product" in _details(r)


def test_variant_updates_multipart_with_nested_pricing_string(api, template, variant):
    updates = [
        {"id": variant.id, "pricing": json.dumps({"base": {"mode": "FIXED", "gross": 2380}})}
    ]
    r = api.patch(
        f"{URL}{template.id}/", {"variant_updates": json.dumps(updates)}, format="multipart"
    )
    assert r.status_code == 200, r.json()
    assert variant.pricing_rules.get(layer=BASE, active=True).fixed_price_gross == Decimal("2380")


def test_variant_updates_ignore_what_is_not_theirs(api, template, variant):
    """`variant_updates[i]` procesa `name`, `code`, `barcodes` y `pricing`; el resto se ignora."""
    from production.models import BillOfMaterials

    template_bom = BillOfMaterials.objects.create(
        product=template, name="BOM plantilla", active=True
    )
    variant_bom = BillOfMaterials.objects.create(product=variant, name="BOM variante", active=True)
    r = _patch(
        api,
        template,
        {
            "variant_updates": [
                {
                    "id": variant.id,
                    "copy_bom_from": "template",
                    "code": "NUEVO",
                    "has_bom": True,
                    "sale_uom": None,
                    "sale_price_gross": 9999,
                    "pricing": {"base": {"mode": "FIXED", "gross": 2380}},
                }
            ]
        },
    )
    assert r.status_code == 200, r.json()
    assert list(variant.boms.values_list("pk", flat=True)) == [variant_bom.pk]
    assert template.boms.get().pk == template_bom.pk
    before = Product.objects.get(pk=variant.pk)
    assert (before.code, before.has_bom, before.sale_uom_id) == (
        "NUEVO",
        variant.has_bom,
        variant.sale_uom_id,
    )
    assert variant.pricing_rules.get(layer=BASE, active=True).fixed_price_gross == Decimal("2380")


def test_adjustment_fixed_zero_rejected_in_product_pricing(api, make):
    product = make()
    _base(product)
    r = _patch(
        api,
        product,
        {
            "pricing": {
                "adjustments": [
                    {
                        "name": "Gratis",
                        "operator": "GE",
                        "min_quantity": 1,
                        "rule_type": "PACKAGE_FIXED",
                        "fixed_price_gross": 0,
                    },
                ]
            }
        },
    )
    assert r.status_code == 400
    assert "pricing.adjustments.0.fixed_price_gross" in _details(r)
    assert not product.pricing_rules.filter(layer=ADJ).exists()


def test_adjustment_fixed_zero_rejected_in_rule_endpoint(api, make):
    product = make()
    _base(product)
    r = api.post(
        "/api/inventory/pricing-rules/",
        {
            "name": "Gratis",
            "product": product.id,
            "uom": product.uom_id,
            "operator": "GE",
            "min_quantity": 1,
            "rule_type": "FIXED",
            "fixed_price_gross": 0,
        },
        format="json",
    )
    assert r.status_code == 400
    assert "fixed_price_gross" in _details(r)
    assert not product.pricing_rules.filter(layer=ADJ).exists()


def test_inactive_fixed_zero_adjustment_can_be_saved(api, make):
    """Desactivar siempre se puede: una regla inactiva no se cobra."""
    product = make()
    _base(product)
    r = _patch(
        api,
        product,
        {
            "pricing": {
                "adjustments": [
                    {
                        "name": "Vieja",
                        "operator": "GE",
                        "min_quantity": 1,
                        "rule_type": "FIXED",
                        "fixed_price_gross": 0,
                        "active": False,
                    },
                ]
            }
        },
    )
    assert r.status_code == 200, r.json()


# --- Reglas para algunas variantes (ADR-0248) -------------------------------------------------


@pytest.fixture
def blue(make, template):
    return make(name="Polera Azul", parent_template=template)


def _line_price(product, quantity=10):
    from django.utils import timezone

    from inventory.pricing_engine import resolve_price
    from inventory.pricing_inputs import load_pricing_inputs, uom_ref

    today = timezone.localdate()
    ctx, rules = load_pricing_inputs([product], today)[product.id]
    return resolve_price(ctx, rules, Decimal(quantity), uom_ref(product.uom), today).price_gross


def _save_rules(api, template, *rules):
    return _patch(api, template, {"pricing": {"adjustments": list(rules)}})


def test_rule_for_selected_variants_prices_only_them(api, uom, template, variant, blue):
    r = _save_rules(api, template, _adj_payload(uom, 10, variants=[variant.id]))
    assert r.status_code == 200, r.content
    assert r.json()["pricing"]["adjustments"][0]["variants"] == [variant.id]
    assert (_line_price(variant), _line_price(blue)) == (900, 1190)

    # También con precio propio, y la ficha de la variante la muestra como heredada.
    _base(variant, gross="2380")
    assert _line_price(variant) == 900
    names = {
        p.id: [
            a["name"] for a in api.get(f"{URL}{p.id}/").json()["pricing"]["inherited_adjustments"]
        ]
        for p in (variant, blue)
    }
    assert names == {variant.id: ["Escalón 10"], blue.id: []}


def test_absent_variants_keeps_them_and_null_makes_the_rule_general(
    api, uom, template, variant, blue
):
    r = _save_rules(api, template, _adj_payload(uom, 10, variants=[variant.id]))
    rule_id = r.json()["pricing"]["adjustments"][0]["id"]
    _save_rules(api, template, {"id": rule_id, "name": "Otro nombre"})
    assert _line_price(blue) == 1190
    _save_rules(api, template, {"id": rule_id, "variants": None})
    assert (_line_price(variant), _line_price(blue)) == (900, 900)


def test_rule_without_remaining_variants_applies_to_none(api, uom, template, variant, blue):
    _save_rules(api, template, _adj_payload(uom, 10, variants=[variant.id]))
    PricingRule.objects.get(product=template, layer=ADJ).variants.clear()
    assert (_line_price(variant), _line_price(blue)) == (1190, 1190)


@pytest.mark.parametrize("bad", [[], "x", ["1"], [True]])
def test_invalid_variants_is_400(api, uom, template, variant, bad):
    r = _save_rules(api, template, _adj_payload(uom, 10, variants=bad))
    assert r.status_code == 400
    assert "pricing.adjustments.0.variants" in _details(r)


def test_foreign_variant_is_400(api, make, uom, template):
    r = _save_rules(api, template, _adj_payload(uom, 10, variants=[make(name="Otro").id]))
    assert r.status_code == 400
    assert "pricing.adjustments.0.variants" in _details(r)


def test_selected_rules_overlap_only_if_they_share_a_variant(api, uom, template, variant, blue):
    general = _adj_payload(uom, 10)
    red = _adj_payload(uom, 10, variants=[variant.id])
    assert _save_rules(api, template, general, red).status_code == 200
    ok = _save_rules(api, template, red, _adj_payload(uom, 10, variants=[blue.id]))
    assert ok.status_code == 200, ok.content
    clash = _save_rules(api, template, red, _adj_payload(uom, 10, variants=[variant.id, blue.id]))
    assert clash.status_code == 400


def test_loading_prices_does_not_grow_with_variants(
    api, make, uom, template, variant, blue, django_assert_num_queries
):
    from django.utils import timezone

    from inventory.pricing_inputs import load_pricing_inputs

    _save_rules(api, template, _adj_payload(uom, 10, variants=[variant.id, blue.id]))
    more = [make(name=f"Polera {i}", parent_template=template) for i in range(5)]
    for products in ([variant], [variant, blue, *more]):
        products = list(
            Product.objects.filter(pk__in=[p.pk for p in products]).select_related("uom")
        )
        with django_assert_num_queries(3):  # plantillas, reglas y variantes elegidas
            load_pricing_inputs(products, timezone.localdate())
