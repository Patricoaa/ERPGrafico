"""ADR-0151: un bruto None explícito (sin neto) limpia también el neto."""
from decimal import Decimal

from inventory.models import PricingRule
from inventory.tests.test_sale_price_authority_rules import api, base, product  # noqa: F401


def test_rule_endpoint_patch_gross_none_clears_both(product, api):  # noqa: F811
    # Regla inactiva: un ajuste fijo activo sin precio (o en 0) es 400 (#276, validate_adjustment_price).
    r = PricingRule.objects.create(
        name="R", product=product, operator="GE", min_quantity=Decimal("10"), uom=product.uom,
        fixed_price=Decimal("1000"), fixed_price_gross=Decimal("1190"), active=False,
    )
    resp = api.patch(
        f"/api/inventory/pricing-rules/{r.id}/", {"fixed_price_gross": None}, format="json"
    )
    assert resp.status_code == 200, resp.content
    r.refresh_from_db()
    assert r.fixed_price is None and r.fixed_price_gross is None
