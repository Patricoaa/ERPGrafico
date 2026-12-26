"""resolve_price: motor puro de precios (ADR-0163). Sin BD: reglas sin guardar y contexto armado a mano."""

from datetime import date, timedelta
from decimal import Decimal

import pytest

from inventory.models import PricingRule
from inventory.pricing_engine import (
    IncompatibleUoM,
    NoBasePrice,
    PricingContext,
    UoMRef,
    resolve_price,
)

TODAY = date(2026, 11, 28)
BASE_UOM = UoMRef(1, 100, Decimal("1"))
PACK_UOM = UoMRef(2, 100, Decimal("10"))
KG_UOM = UoMRef(3, 200, Decimal("1"))
BASE_RULE = PricingRule(
    id=100,
    layer="BASE",
    base_mode="FIXED",
    product_id=1,
    uom_id=1,
    operator="GE",
    min_quantity=Decimal("0"),
    fixed_price_gross=Decimal("1000"),
)


def _ctx(**kw):
    defaults = dict(
        product_id=1,
        category_id=10,
        template_id=None,
        base_uom=BASE_UOM,
        base_mode="FIXED",
        base_gross=Decimal("1000"),
        base_rule=BASE_RULE,
        surcharge_gross=Decimal("0"),
        inherits_template_rules=False,
    )
    defaults.update(kw)
    return PricingContext(**defaults)


def _rule(id, **kw):
    defaults = dict(
        product_id=1,
        category_id=None,
        uom_id=1,
        operator="GE",
        min_quantity=Decimal("1"),
        rule_type="FIXED",
        priority=0,
        active=True,
    )
    defaults.update(kw)
    return PricingRule(id=id, **defaults)


def _resolve(ctx, rules, qty="1", uom=BASE_UOM):
    return resolve_price(ctx, rules, Decimal(qty), uom, TODAY)


def test_no_rules_returns_base():
    r = _resolve(_ctx(), [])
    assert (r.price_gross, r.list_price_gross, r.source) == (1000, 1000, "BASE")


def test_base_resolution_carries_base_rule():
    r = _resolve(_ctx(), [])
    assert r.rule is BASE_RULE
    assert r.source == "BASE"


def test_open_base_returns_no_price():
    ctx = _ctx(base_mode="OPEN", base_gross=None)
    r = _resolve(ctx, [_rule(1, fixed_price_gross=Decimal("800"))])
    assert (r.price_gross, r.list_price_gross, r.rule, r.source) == (None, None, None, "OPEN")


def test_missing_base_raises():
    with pytest.raises(NoBasePrice):
        _resolve(_ctx(base_mode=None, base_gross=None, base_rule=None), [])


def test_base_rules_are_never_adjustments():
    other = PricingRule(
        id=7,
        layer="BASE",
        base_mode="FIXED",
        product_id=1,
        uom_id=1,
        operator="GE",
        min_quantity=Decimal("0"),
        fixed_price_gross=Decimal("500"),
        active=True,
    )
    assert _resolve(_ctx(), [other]).price_gross == 1000


def test_fixed_rule_applies():
    r = _resolve(
        _ctx(), [_rule(1, fixed_price_gross=Decimal("800"), min_quantity=Decimal("10"))], qty="10"
    )
    assert r.price_gross == 800
    assert r.rule.id == 1
    assert r.source == "RULE"
    assert r.list_price_gross == 1000


def test_package_fixed_divides_by_quantity():
    rule = _rule(1, rule_type="PACKAGE_FIXED", fixed_price_gross=Decimal("6000"))
    assert _resolve(_ctx(), [rule], qty="4").price_gross == 1500


def test_package_fixed_quantity_zero_returns_total():
    rule = _rule(
        1, rule_type="PACKAGE_FIXED", fixed_price_gross=Decimal("6000"), min_quantity=Decimal("0")
    )
    assert _resolve(_ctx(), [rule], qty="0").price_gross == 6000


def test_discount_applies_on_line_base():
    rule = _rule(1, rule_type="DISCOUNT_PERCENTAGE", discount_percentage=Decimal("10"))
    assert _resolve(_ctx(), [rule]).price_gross == 900


def test_fixed_from_net_only_uses_vat():
    r = resolve_price(
        _ctx(),
        [_rule(1, fixed_price=Decimal("1000"))],
        Decimal("1"),
        BASE_UOM,
        TODAY,
        Decimal("1.19"),
    )
    assert r.price_gross == 1190


def test_fixed_without_price_is_skipped():
    rules = [_rule(2, priority=5), _rule(1, fixed_price_gross=Decimal("700"))]
    r = _resolve(_ctx(), rules)
    assert (r.price_gross, r.rule.id) == (700, 1)


def test_narrower_step_wins_on_tie():
    rules = [
        _rule(1, min_quantity=Decimal("5"), fixed_price_gross=Decimal("900")),
        _rule(2, min_quantity=Decimal("10"), fixed_price_gross=Decimal("800")),
    ]
    assert (
        _resolve(_ctx(), rules, qty="12").rule.id,
        _resolve(_ctx(), rules, qty="12").price_gross,
    ) == (2, 800)
    assert _resolve(_ctx(), rules, qty="7").price_gross == 900


def test_priority_beats_narrower():
    rules = [
        _rule(1, min_quantity=Decimal("5"), priority=1, fixed_price_gross=Decimal("900")),
        _rule(2, min_quantity=Decimal("10"), fixed_price_gross=Decimal("800")),
    ]
    assert _resolve(_ctx(), rules, qty="12").price_gross == 900


def test_scope_product_beats_category():
    rules = [
        _rule(1, product_id=None, category_id=10, priority=9, fixed_price_gross=Decimal("500")),
        _rule(2, fixed_price_gross=Decimal("800")),
    ]
    assert _resolve(_ctx(), rules).price_gross == 800


def test_other_category_rule_is_ignored():
    rules = [_rule(1, product_id=None, category_id=11, fixed_price_gross=Decimal("500"))]
    assert _resolve(_ctx(), rules).price_gross == 1000


def test_template_rules_only_when_inherits():
    rules = [_rule(1, product_id=99, fixed_price_gross=Decimal("800"))]
    assert _resolve(_ctx(template_id=99), rules).price_gross == 1000
    assert _resolve(_ctx(template_id=99, inherits_template_rules=True), rules).price_gross == 800


def test_surcharge_added_to_template_fixed():
    ctx = _ctx(template_id=99, inherits_template_rules=True, surcharge_gross=Decimal("200"))
    assert (
        _resolve(ctx, [_rule(1, product_id=99, fixed_price_gross=Decimal("800"))]).price_gross
        == 1000
    )


def test_rule_uom_must_match_line_uom():
    rules = [_rule(1, uom_id=2, fixed_price_gross=Decimal("8000"))]
    assert _resolve(_ctx(), rules, uom=BASE_UOM).price_gross == 1000
    assert _resolve(_ctx(), rules, uom=PACK_UOM).price_gross == 8000


def test_rule_without_uom_only_in_base_uom():
    rules = [_rule(1, uom_id=None, fixed_price_gross=Decimal("800"))]
    assert _resolve(_ctx(), rules, uom=PACK_UOM).price_gross == 10000
    assert _resolve(_ctx(), rules, uom=BASE_UOM).price_gross == 800


def test_base_converts_proportionally():
    r = _resolve(_ctx(), [], uom=PACK_UOM)
    assert (r.price_gross, r.list_price_gross) == (10000, 10000)


def test_uom_price_is_an_adjustment_with_that_uom():
    rule = _rule(1, uom_id=2, min_quantity=Decimal("0"), fixed_price_gross=Decimal("9000"))
    r = _resolve(_ctx(), [rule], uom=PACK_UOM)
    assert (r.price_gross, r.list_price_gross, r.rule, r.source) == (9000, 10000, rule, "RULE")


def test_incompatible_uom_raises():
    with pytest.raises(IncompatibleUoM):
        _resolve(_ctx(), [], uom=KG_UOM)


def test_dates_and_inactive_filter():
    rules = [
        _rule(1, end_date=TODAY - timedelta(days=1), fixed_price_gross=Decimal("500")),
        _rule(2, active=False, fixed_price_gross=Decimal("500")),
        _rule(3, start_date=TODAY + timedelta(days=1), fixed_price_gross=Decimal("500")),
    ]
    assert _resolve(_ctx(), rules).price_gross == 1000


def test_ties_resolved_by_start_date_then_id():
    dated = [
        _rule(1, start_date=TODAY - timedelta(days=5), fixed_price_gross=Decimal("700")),
        _rule(2, start_date=TODAY - timedelta(days=10), fixed_price_gross=Decimal("600")),
        _rule(3, fixed_price_gross=Decimal("500")),
    ]
    assert _resolve(_ctx(), dated).rule.id == 1
    undated = [
        _rule(4, fixed_price_gross=Decimal("700")),
        _rule(5, fixed_price_gross=Decimal("600")),
    ]
    assert _resolve(_ctx(), undated).rule.id == 5


def test_no_base_uom_returns_base():
    r = _resolve(_ctx(base_uom=None), [_rule(1, fixed_price_gross=Decimal("500"))], uom=None)
    assert (r.price_gross, r.list_price_gross, r.rule, r.source) == (1000, 1000, BASE_RULE, "BASE")


def test_between_without_max_is_lower_bound():
    rule = _rule(
        1,
        operator="BT",
        min_quantity=Decimal("5"),
        max_quantity=None,
        fixed_price_gross=Decimal("800"),
    )
    assert _resolve(_ctx(), [rule], qty="50").price_gross == 800
    assert _resolve(_ctx(), [rule], qty="4").price_gross == 1000


def test_package_fixed_zero_is_ignored():
    """Un paquete en 0 no cobra 0 (antes el 0 se saltaba por falsy; ADR-0163 anti-meta)."""
    rule = _rule(1, rule_type="PACKAGE_FIXED", fixed_price_gross=Decimal("0"))
    r = _resolve(_ctx(), [rule], qty="5")
    assert (r.price_gross, r.source) == (1000, "BASE")


def test_fixed_zero_is_ignored():
    rule = _rule(1, rule_type="FIXED", fixed_price_gross=Decimal("0"))
    r = _resolve(_ctx(), [rule])
    assert (r.price_gross, r.source) == (1000, "BASE")


# ── Reglas para algunas variantes (ADR-0248) ─────────────────────────────


def _selected(id, **kw):
    return _rule(id, product_id=9, selected_variants_only=True, **kw)


def test_selected_rule_beats_a_general_one_with_more_priority():
    ctx = _ctx(template_id=9, inherits_template_rules=True)
    general = _rule(1, product_id=9, priority=5, fixed_price_gross=Decimal("700"))
    r = _resolve(ctx, [general, _selected(2, fixed_price_gross=Decimal("800"))])
    assert (r.price_gross, r.rule.id) == (800, 2)


def test_selected_rule_applies_to_a_variant_with_its_own_price():
    r = _resolve(_ctx(template_id=9), [_selected(1, fixed_price_gross=Decimal("800"))])
    assert r.price_gross == 800


def test_selected_fixed_price_does_not_add_the_surcharge():
    ctx = _ctx(
        template_id=9,
        inherits_template_rules=True,
        base_gross=Decimal("1300"),
        surcharge_gross=Decimal("300"),
    )
    assert _resolve(ctx, [_selected(1, fixed_price_gross=Decimal("800"))]).price_gross == 800
    discount = _selected(2, rule_type="DISCOUNT_PERCENTAGE", discount_percentage=Decimal("10"))
    assert _resolve(ctx, [discount]).price_gross == 1170


def test_selected_rule_never_prices_the_template_itself():
    ctx = _ctx(product_id=9)
    assert _resolve(ctx, [_selected(1, fixed_price_gross=Decimal("800"))]).source == "BASE"
