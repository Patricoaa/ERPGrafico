"""Migración de precios de Product a reglas BASE (#276, fase 3, T2).

La suite corre con ``--nomigrations``: el esquema de la BD de test sale de los modelos
actuales. Para ejercitar las migraciones reales, el fixture ``migrator`` reactiva los
módulos de migración, registra todas como aplicadas (el esquema ya es el último), vuelve
al estado pedido, crea filas con los modelos históricos de ese estado y migra hacia
adelante. Al final deja la BD en los nodos hoja y borra los registros que agregó.
"""

import io
from datetime import UTC, datetime
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.db import connection
from django.db.migrations.executor import MigrationExecutor

from inventory.pricing_migration import CHANGE_REASON, migrate_prices_to_rules

pytestmark = [pytest.mark.django_db(transaction=True), pytest.mark.migration_test]

INV_BEFORE = [("inventory", "0040_pricingrule_layer_base_mode")]
INV_AFTER = [("inventory", "0041_prices_to_rules")]
SALES_BEFORE = [("sales", "0024_remove_saleorder_notes")]
SALES_AFTER = [("sales", "0025_price_source_base")]


class Migrator:
    def __init__(self):
        self.executor = MigrationExecutor(connection)

    def _reload(self):
        self.executor.loader.build_graph()

    def migrate(self, targets):
        self._reload()
        self.executor.migrate(targets)
        self._reload()

    def apps_at(self, targets):
        return self.executor.loader.project_state(targets).apps

    def go_to(self, targets):
        """Migra a ``targets`` y devuelve los modelos históricos de ese estado."""
        self.migrate(targets)
        return self.apps_at(targets)


@pytest.fixture
def migrator(transactional_db, settings):
    settings.MIGRATION_MODULES = {}
    m = Migrator()
    recorder = m.executor.recorder
    recorder.ensure_schema()
    already = set(recorder.applied_migrations())
    leaves = m.executor.loader.graph.leaf_nodes()
    added = [key for key in m.executor.loader.graph.nodes if key not in already]
    for app_label, name in added:
        recorder.record_applied(app_label, name)
    try:
        yield m
    finally:
        m.migrate(leaves)
        for app_label, name in added:
            recorder.record_unapplied(app_label, name)


def _base_env(apps):
    UoMCategory = apps.get_model("inventory", "UoMCategory")
    UoM = apps.get_model("inventory", "UoM")
    ProductCategory = apps.get_model("inventory", "ProductCategory")
    uom = UoM.objects.create(
        name="Unidad", category=UoMCategory.objects.create(name="Unit"), uom_type="REFERENCE"
    )
    return uom, ProductCategory.objects.create(name="Impresos")


def _product(apps, uom, cat, name="Tarjeta", **kw):
    Product = apps.get_model("inventory", "Product")
    fields = dict(name=name, category=cat, uom=uom, product_type="STORABLE")
    fields.update(kw)
    return Product.objects.create(**fields)


def _bases(apps, product_id):
    PricingRule = apps.get_model("inventory", "PricingRule")
    return list(PricingRule.objects.filter(product_id=product_id, layer="BASE"))


def test_fixed_base_from_gross(migrator):
    apps = migrator.go_to(INV_BEFORE)
    uom, cat = _base_env(apps)
    p = _product(apps, uom, cat, sale_price=Decimal("1218"), sale_price_gross=Decimal("1450"))

    migrator.migrate(INV_AFTER)

    [base] = _bases(migrator.apps_at(INV_AFTER), p.pk)
    assert base.active and base.base_mode == "FIXED" and base.name == "Precio base"
    assert base.fixed_price_gross == 1450
    assert base.fixed_price == 1218
    assert base.uom_id == p.uom_id
    assert base.min_quantity == 0 and base.operator == "GE"


def test_dynamic_becomes_open(migrator):
    apps = migrator.go_to(INV_BEFORE)
    uom, cat = _base_env(apps)
    p = _product(apps, uom, cat, is_dynamic_pricing=True, sale_price_gross=Decimal("5000"))

    migrator.migrate(INV_AFTER)

    [base] = _bases(migrator.apps_at(INV_AFTER), p.pk)
    assert base.base_mode == "OPEN"
    assert base.fixed_price_gross is None


def test_zero_gross_sellable_becomes_open_and_is_reported(migrator):
    apps = migrator.go_to(INV_BEFORE)
    uom, cat = _base_env(apps)
    p = _product(apps, uom, cat, name="Sin precio", sale_price_gross=Decimal("0"))
    _product(apps, uom, cat, name="Con precio", sale_price_gross=Decimal("990"))
    _product(apps, uom, cat, name="Dinámico", is_dynamic_pricing=True)

    out = io.StringIO()
    counts = migrate_prices_to_rules(apps, stdout=out)

    assert counts["zero_to_open"] == 1
    assert counts["bases_open"] == 2 and counts["bases_fixed"] == 1
    assert "Sin precio" in out.getvalue()
    assert "Con precio" not in out.getvalue() and "Dinámico" not in out.getvalue()
    [base] = _bases(apps, p.pk)
    assert base.base_mode == "OPEN"


def test_not_sellable_and_subscription_get_no_base(migrator):
    apps = migrator.go_to(INV_BEFORE)
    uom, cat = _base_env(apps)
    no_sale = _product(apps, uom, cat, can_be_sold=False, sale_price_gross=Decimal("1000"))
    sub = _product(
        apps, uom, cat, name="Plan", product_type="SUBSCRIPTION", sale_price_gross=Decimal("1000")
    )

    migrator.migrate(INV_AFTER)

    after = migrator.apps_at(INV_AFTER)
    assert _bases(after, no_sale.pk) == []
    assert _bases(after, sub.pk) == []


def test_variants_by_mode(migrator):
    apps = migrator.go_to(INV_BEFORE)
    uom, cat = _base_env(apps)
    tpl = _product(apps, uom, cat, name="Plantilla", has_variants=True, sale_price_gross=Decimal("1000"))
    inherit = _product(
        apps, uom, cat, name="V-inherit", parent_template=tpl, price_inheritance_mode="INHERIT",
        sale_price_gross=Decimal("1000"),
    )
    override = _product(
        apps, uom, cat, name="V-override", parent_template=tpl, price_inheritance_mode="OVERRIDE",
        sale_price_gross=Decimal("1500"),
    )
    surcharge = _product(
        apps, uom, cat, name="V-surcharge", parent_template=tpl, price_inheritance_mode="SURCHARGE",
        price_surcharge_gross=Decimal("600"), price_surcharge=Decimal("504"),
    )
    surcharge_net_only = _product(
        apps, uom, cat, name="V-surcharge-net", parent_template=tpl,
        price_inheritance_mode="SURCHARGE", price_surcharge=Decimal("504"),
    )

    migrator.migrate(INV_AFTER)

    after = migrator.apps_at(INV_AFTER)
    assert _bases(after, inherit.pk) == []
    [b_tpl] = _bases(after, tpl.pk)
    assert (b_tpl.base_mode, b_tpl.fixed_price_gross) == ("FIXED", 1000)
    [b_over] = _bases(after, override.pk)
    assert (b_over.base_mode, b_over.fixed_price_gross) == ("FIXED", 1500)
    [b_sur] = _bases(after, surcharge.pk)
    assert (b_sur.base_mode, b_sur.fixed_price_gross, b_sur.fixed_price) == ("SURCHARGE", 600, 504)
    [b_sur_net] = _bases(after, surcharge_net_only.pk)
    assert (b_sur_net.base_mode, b_sur_net.fixed_price_gross) == ("SURCHARGE", 600)


def test_uom_price_becomes_adjustment(migrator):
    apps = migrator.go_to(INV_BEFORE)
    uom, cat = _base_env(apps)
    UoM = apps.get_model("inventory", "UoM")
    caja = UoM.objects.create(name="Caja", category=uom.category, uom_type="BIGGER", ratio=Decimal("10"))
    p = _product(apps, uom, cat, sale_price_gross=Decimal("1190"))
    apps.get_model("inventory", "ProductUoMPrice").objects.create(
        product=p, uom=caja, price_net=Decimal("8403"), price_gross=Decimal("10000")
    )

    migrator.migrate(INV_AFTER)

    PricingRule = migrator.apps_at(INV_AFTER).get_model("inventory", "PricingRule")
    [adj] = PricingRule.objects.filter(product_id=p.pk, layer="ADJUSTMENT")
    assert adj.name == "Precio por Caja"
    assert adj.base_mode is None and adj.rule_type == "FIXED"
    assert adj.uom_id == caja.pk and adj.operator == "GE" and adj.min_quantity == 0
    assert (adj.fixed_price_gross, adj.fixed_price) == (10000, 8403)
    assert adj.active and adj.category_id is None


def test_existing_adjustment_rules_untouched(migrator):
    apps = migrator.go_to(INV_BEFORE)
    uom, cat = _base_env(apps)
    p = _product(apps, uom, cat, sale_price_gross=Decimal("1190"))
    PricingRule = apps.get_model("inventory", "PricingRule")
    rule = PricingRule.objects.create(
        name="Mayorista", product=p, operator="GE", min_quantity=Decimal("10"),
        rule_type="FIXED", fixed_price_gross=Decimal("1000"), fixed_price=Decimal("840"),
    )

    migrator.migrate(INV_AFTER)

    PricingRule = migrator.apps_at(INV_AFTER).get_model("inventory", "PricingRule")
    same = PricingRule.objects.get(pk=rule.pk)
    assert (same.layer, same.min_quantity, same.fixed_price_gross) == ("ADJUSTMENT", 10, 1000)
    assert PricingRule.objects.filter(product_id=p.pk).count() == 2


def test_history_carried_to_base_rule(migrator):
    apps = migrator.go_to(INV_BEFORE)
    uom, cat = _base_env(apps)
    # Modelo real: el estado histórico de core.User no coincide con el esquema --nomigrations.
    user = get_user_model().objects.create(username="vendedor")
    p = _product(apps, uom, cat, sale_price_gross=Decimal("1200"))
    HistoricalProduct = apps.get_model("inventory", "HistoricalProduct")
    d1 = datetime(2026, 1, 5, 12, 0, tzinfo=UTC)
    d2 = datetime(2026, 3, 9, 15, 30, tzinfo=UTC)
    d3 = datetime(2026, 4, 1, 9, 0, tzinfo=UTC)
    snapshot = {
        f.attname: getattr(p, f.attname)
        for f in apps.get_model("inventory", "Product")._meta.concrete_fields
    }
    for when, gross, kind, who in (
        (d1, "1000", "+", user.pk),
        (d2, "1200", "~", None),
        (d3, "1200", "~", user.pk),  # cambio en otro campo: no repite el precio
    ):
        HistoricalProduct.objects.create(
            **{**snapshot, "sale_price_gross": Decimal(gross)},
            history_date=when, history_type=kind, history_user_id=who,
        )
    started = datetime.now(UTC)

    migrator.migrate(INV_AFTER)

    after = migrator.apps_at(INV_AFTER)
    [base] = _bases(after, p.pk)
    rows = list(
        after.get_model("inventory", "HistoricalPricingRule")
        .objects.filter(id=base.pk)
        .order_by("history_date")
    )
    assert [(r.fixed_price_gross, r.history_date, r.history_type) for r in rows] == [
        (1000, d1, "+"),
        (1200, d2, "~"),
    ]
    assert [r.fixed_price for r in rows] == [840, 1008]
    assert [r.history_user_id for r in rows] == [user.pk, None]
    assert all(r.history_change_reason == CHANGE_REASON for r in rows)
    assert all(r.layer == "BASE" and r.base_mode == "FIXED" and r.product_id == p.pk for r in rows)
    assert not any(r.history_date >= started for r in rows)


def test_sale_line_list_becomes_base(migrator):
    apps = migrator.go_to(SALES_BEFORE)
    Contact = apps.get_model("contacts", "Contact")
    SaleOrder = apps.get_model("sales", "SaleOrder")
    SaleLine = apps.get_model("sales", "SaleLine")
    order = SaleOrder.objects.create(
        customer=Contact.objects.create(name="Cliente", tax_id="11111111-1"), number="SO-1",
        total=Decimal("0"), total_net=Decimal("0"), total_tax=Decimal("0"),
    )
    lines = {
        src: SaleLine.objects.create(
            order=order, description=src or "none", unit_price=Decimal("1000"),
            subtotal=Decimal("1000"), price_source=src,
        )
        for src in ("LIST", "UOM_PRICE", "RULE", "MANUAL", None)
    }

    migrator.migrate(SALES_AFTER)

    SaleLine = migrator.apps_at(SALES_AFTER).get_model("sales", "SaleLine")
    got = {src: SaleLine.objects.get(pk=line.pk).price_source for src, line in lines.items()}
    assert got == {"LIST": "BASE", "UOM_PRICE": "RULE", "RULE": "RULE", "MANUAL": "MANUAL", None: None}


def test_override_variant_zero_gross_becomes_open(migrator):
    apps = migrator.go_to(INV_BEFORE)
    uom, cat = _base_env(apps)
    tpl = _product(apps, uom, cat, name="Plantilla", has_variants=True, sale_price_gross=Decimal("1000"))
    v = _product(
        apps, uom, cat, name="V-cero", parent_template=tpl, price_inheritance_mode="OVERRIDE",
        sale_price_gross=Decimal("0"),
    )
    out = io.StringIO()
    counts = migrate_prices_to_rules(apps, stdout=out)
    assert counts["zero_to_open"] == 1
    [base] = _bases(apps, v.pk)
    assert base.base_mode == "OPEN"
    assert "V-cero" in out.getvalue()


def test_dynamic_override_variant_becomes_open(migrator):
    apps = migrator.go_to(INV_BEFORE)
    uom, cat = _base_env(apps)
    tpl = _product(apps, uom, cat, name="Plantilla", has_variants=True, sale_price_gross=Decimal("1000"))
    v = _product(
        apps, uom, cat, name="V-dinámica", parent_template=tpl, price_inheritance_mode="OVERRIDE",
        is_dynamic_pricing=True, sale_price_gross=Decimal("1500"),
    )
    counts = migrate_prices_to_rules(apps)
    [base] = _bases(apps, v.pk)
    assert (base.base_mode, base.fixed_price_gross) == ("OPEN", None)
    assert counts["zero_to_open"] == 0


def test_surcharge_variant_without_surcharge_gets_zero_surcharge_base(migrator):
    """Sin recargo, la variante SURCHARGE cobra lo de la plantilla: BASE SURCHARGE con recargo 0."""
    apps = migrator.go_to(INV_BEFORE)
    uom, cat = _base_env(apps)
    tpl = _product(apps, uom, cat, name="Plantilla", has_variants=True, sale_price_gross=Decimal("1000"))
    v = _product(apps, uom, cat, name="V-sin-recargo", parent_template=tpl, price_inheritance_mode="SURCHARGE")
    migrate_prices_to_rules(apps)
    [base] = _bases(apps, v.pk)
    assert (base.base_mode, base.fixed_price_gross) == ("SURCHARGE", 0)


def test_product_without_uom_is_reported(migrator):
    apps = migrator.go_to(INV_BEFORE)
    _, cat = _base_env(apps)
    p = _product(apps, None, cat, name="Sin unidad", sale_price_gross=Decimal("990"))
    out = io.StringIO()
    counts = migrate_prices_to_rules(apps, stdout=out)
    assert counts["no_uom"] == 1
    assert f"sin unidad base: Sin unidad (id {p.pk})" in out.getvalue()
    [base] = _bases(apps, p.pk)
    assert (base.base_mode, base.uom_id) == ("FIXED", None)


def test_history_closing_row_when_latest_differs(migrator):
    """0039 cambió brutos sin historial: el último registro traspasado no es el precio vigente."""
    apps = migrator.go_to(INV_BEFORE)
    uom, cat = _base_env(apps)
    p = _product(apps, uom, cat, sale_price_gross=Decimal("1450"))
    HistoricalProduct = apps.get_model("inventory", "HistoricalProduct")
    snapshot = {
        f.attname: getattr(p, f.attname)
        for f in apps.get_model("inventory", "Product")._meta.concrete_fields
    }
    d1 = datetime(2026, 1, 5, 12, 0, tzinfo=UTC)
    d2 = datetime(2026, 2, 1, 9, 0, tzinfo=UTC)
    HistoricalProduct.objects.create(**{**snapshot, "sale_price_gross": Decimal("1449")},
                                     history_date=d1, history_type="+", history_user_id=None)
    HistoricalProduct.objects.create(**{**snapshot, "sale_price_gross": Decimal("1449"), "name": "Otro"},
                                     history_date=d2, history_type="~", history_user_id=None)

    counts = migrate_prices_to_rules(apps)

    [base] = _bases(apps, p.pk)
    rows = list(
        apps.get_model("inventory", "HistoricalPricingRule").objects.filter(id=base.pk).order_by("history_date", "history_id")
    )
    assert [(r.fixed_price_gross, r.history_date, r.history_type) for r in rows] == [
        (1449, d1, "+"),
        (1450, d2, "~"),
    ]
    assert counts["history_closing"] == 1
    assert counts["history_rows"] == 2
