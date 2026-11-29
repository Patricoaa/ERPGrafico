"""audit_sale_prices: re-deriva netos de PricingRule desde el bruto (ADR-0151; solo reglas desde ADR-0163)."""
from decimal import Decimal

import pytest
from django.core.management import call_command

from inventory.models import PricingRule, Product, ProductCategory, UoM, UoMCategory
from inventory.price_rederivation import rederive_sale_prices

M = Decimal("1.19")


def _run(apply):
    return rederive_sale_prices(pricing_rule=PricingRule, multiplier=M, apply=apply)


@pytest.fixture
def rule(db):
    uom = UoM.objects.create(name="Unidad", category=UoMCategory.objects.create(name="Unit"), uom_type="REFERENCE")
    cat = ProductCategory.objects.create(name="Gen")
    p = Product.objects.create(
        name="P", category=cat, uom=uom, sale_uom=uom, purchase_uom=uom, product_type="STORABLE",
    )
    return PricingRule.objects.create(product=p, uom=uom, fixed_price=Decimal("100"))


def _raw(rule, **kw):
    PricingRule.objects.filter(pk=rule.pk).update(**kw)


@pytest.mark.django_db
def test_only_pricing_rule_is_audited(rule):
    assert list(_run(False)) == ["PricingRule"]


@pytest.mark.django_db
def test_consistent_row_unchanged(rule):
    _raw(rule, fixed_price=Decimal("1218"), fixed_price_gross=Decimal("1449"))
    assert _run(True)["PricingRule"].changed == 0


@pytest.mark.django_db
def test_drifted_net_rederived_from_gross_and_idempotent(rule):
    _raw(rule, fixed_price=Decimal("1000"), fixed_price_gross=Decimal("1450"))
    first = _run(True)["PricingRule"]
    assert first.changed == 1 and first.samples[0][0] == rule.pk
    rule.refresh_from_db()
    assert (rule.fixed_price, rule.fixed_price_gross) == (1218, 1450)
    assert _run(True)["PricingRule"].changed == 0


@pytest.mark.django_db
def test_dry_run_changes_nothing(rule, capsys):
    _raw(rule, fixed_price=Decimal("1000"), fixed_price_gross=Decimal("1450"))
    assert _run(False)["PricingRule"].changed == 1
    call_command("audit_sale_prices")
    rule.refresh_from_db()
    assert rule.fixed_price == 1000
    assert "DRY-RUN" in capsys.readouterr().out
    call_command("audit_sale_prices", "--apply")
    rule.refresh_from_db()
    assert rule.fixed_price == 1218


@pytest.mark.django_db
def test_migration_frozen_logic_matches_service_for_rules(rule):
    """La copia congelada de la migración 0039 da lo mismo que el servicio sobre PricingRule."""
    import importlib

    frozen = importlib.import_module("inventory.migrations.0039_rederive_sale_prices")
    other = PricingRule.objects.create(product=rule.product, uom=rule.uom, fixed_price=Decimal("5"), priority=1)
    _raw(rule, fixed_price=Decimal("1000"), fixed_price_gross=Decimal("1450"))
    _raw(other, fixed_price=Decimal("5"), fixed_price_gross=Decimal("6"))

    def snapshot():
        return list(PricingRule.objects.order_by("pk").values())

    seed = snapshot()
    service_changed = _run(True)["PricingRule"].changed
    service_result = snapshot()
    for row in seed:
        PricingRule.objects.filter(pk=row["id"]).update(**row)
    frozen_changed = frozen.rederive_model(PricingRule, M)

    assert snapshot() == service_result
    assert frozen_changed == service_changed
    assert service_changed >= 1
