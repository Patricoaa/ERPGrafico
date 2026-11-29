"""resolve_price: motor puro de precios (ADR-0163). Sin BD: reglas sin guardar y contexto armado a mano."""
from datetime import date, timedelta
from decimal import Decimal

import pytest

from inventory.models import PricingRule
from inventory.pricing_engine import IncompatibleUoM, PricingContext, UoMRef, resolve_price

TODAY = date(2026, 11, 28)
BASE_UOM = UoMRef(1, 100, Decimal("1"))
PACK_UOM = UoMRef(2, 100, Decimal("10"))
KG_UOM = UoMRef(3, 200, Decimal("1"))


def _ctx(**kw):
    defaults = dict(
        product_id=1, category_id=10, template_id=None, base_uom=BASE_UOM,
        base_gross=Decimal("1000"), surcharge_gross=Decimal("0"),
        inherits_template_rules=False, uom_base_overrides={},
    )
    defaults.update(kw)
    return PricingContext(**defaults)


def _rule(id, **kw):
    defaults = dict(
        product_id=1, category_id=None, uom_id=1, operator="GE", min_quantity=Decimal("1"),
        rule_type="FIXED", priority=0, active=True,
    )
    defaults.update(kw)
    return PricingRule(id=id, **defaults)


def _resolve(ctx, rules, qty="1", uom=BASE_UOM):
    return resolve_price(ctx, rules, Decimal(qty), uom, TODAY)


def test_no_rules_returns_base():
    r = _resolve(_ctx(), [])
    assert (r.price_gross, r.list_price_gross, r.rule, r.source) == (1000, 1000, None, "LIST")


def test_fixed_rule_applies():
    r = _resolve(_ctx(), [_rule(1, fixed_price_gross=Decimal("800"), min_quantity=Decimal("10"))], qty="10")
    assert r.price_gross == 800
    assert r.rule.id == 1
    assert r.source == "RULE"
    assert r.list_price_gross == 1000


def test_package_fixed_divides_by_quantity():
    rule = _rule(1, rule_type="PACKAGE_FIXED", fixed_price_gross=Decimal("6000"))
    assert _resolve(_ctx(), [rule], qty="4").price_gross == 1500


def test_package_fixed_quantity_zero_returns_total():
    rule = _rule(1, rule_type="PACKAGE_FIXED", fixed_price_gross=Decimal("6000"), min_quantity=Decimal("0"))
    assert _resolve(_ctx(), [rule], qty="0").price_gross == 6000


def test_discount_applies_on_line_base():
    rule = _rule(1, rule_type="DISCOUNT_PERCENTAGE", discount_percentage=Decimal("10"))
    assert _resolve(_ctx(), [rule]).price_gross == 900


def test_fixed_from_net_only_uses_vat():
    r = resolve_price(_ctx(), [_rule(1, fixed_price=Decimal("1000"))], Decimal("1"), BASE_UOM, TODAY, Decimal("1.19"))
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
    assert (_resolve(_ctx(), rules, qty="12").rule.id, _resolve(_ctx(), rules, qty="12").price_gross) == (2, 800)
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
    assert _resolve(ctx, [_rule(1, product_id=99, fixed_price_gross=Decimal("800"))]).price_gross == 1000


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


def test_uom_override_is_base_with_source():
    r = _resolve(_ctx(uom_base_overrides={2: Decimal("9000")}), [], uom=PACK_UOM)
    assert (r.price_gross, r.list_price_gross, r.rule, r.source) == (9000, 9000, None, "UOM_PRICE")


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
    undated = [_rule(4, fixed_price_gross=Decimal("700")), _rule(5, fixed_price_gross=Decimal("600"))]
    assert _resolve(_ctx(), undated).rule.id == 5


def test_no_base_uom_returns_list():
    r = _resolve(_ctx(base_uom=None), [_rule(1, fixed_price_gross=Decimal("500"))], uom=None)
    assert (r.price_gross, r.list_price_gross, r.rule, r.source) == (1000, 1000, None, "LIST")


def test_between_without_max_is_lower_bound():
    rule = _rule(1, operator="BT", min_quantity=Decimal("5"), max_quantity=None, fixed_price_gross=Decimal("800"))
    assert _resolve(_ctx(), [rule], qty="50").price_gross == 800
    assert _resolve(_ctx(), [rule], qty="4").price_gross == 1000
