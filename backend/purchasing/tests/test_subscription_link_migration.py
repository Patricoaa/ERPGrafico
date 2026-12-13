"""Migraciones de ADR-0215 fase 1: inventory 0049 (el contrato recibe la configuración de
pago de su producto) y purchasing 0016-0018 (la OC se enlaza a su contrato por FK, leída
del texto `[METADATA]` de sus notas).

Mismo esquema que ``sales/tests/test_fulfillment_mode_migration.py``.
"""

from datetime import date
from decimal import Decimal

import pytest
from django.db import connection
from django.db.migrations.executor import MigrationExecutor

pytestmark = [pytest.mark.django_db(transaction=True), pytest.mark.migration_test]

BEFORE = [("inventory", "0048_retire_manufacturing_flags"), ("purchasing", "0015_document_terms")]
AFTER = [("purchasing", "0018_subscription_period_constraints")]


class Migrator:
    def __init__(self):
        self.executor = MigrationExecutor(connection)

    def migrate(self, targets):
        self.executor.loader.build_graph()
        self.executor.migrate(targets)
        self.executor.loader.build_graph()

    def apps_at(self, targets):
        return self.executor.loader.project_state(targets).apps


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


def test_contracts_get_their_product_config_and_orders_their_link(migrator):
    migrator.migrate(BEFORE)
    apps = migrator.apps_at(BEFORE)
    UoM = apps.get_model("inventory", "UoM")
    UoMCategory = apps.get_model("inventory", "UoMCategory")
    ProductCategory = apps.get_model("inventory", "ProductCategory")
    Product = apps.get_model("inventory", "Product")
    Subscription = apps.get_model("inventory", "Subscription")
    Contact = apps.get_model("contacts", "Contact")
    PurchaseOrder = apps.get_model("purchasing", "PurchaseOrder")

    uom = UoM.objects.create(
        name="Unidad", category=UoMCategory.objects.create(name="Unit"), uom_type="REFERENCE"
    )
    product = Product.objects.create(
        name="Luz",
        category=ProductCategory.objects.create(name="Servicios"),
        uom=uom,
        internal_code="LUZ",
        product_type="SUBSCRIPTION",
        recurrence_period="MONTHLY",
        is_variable_amount=True,
        payment_day_type="FIXED_DAY",
        payment_day=12,
        renewal_notice_days=15,
        default_invoice_type="FACTURA",
        subscription_amount=Decimal("50000"),
    )
    supplier = Contact.objects.create(name="Eléctrica", tax_id="22222222-2")
    sub = Subscription.objects.create(
        product=product,
        supplier=supplier,
        start_date=date(2026, 1, 12),
        next_payment_date=date(2026, 3, 12),
        amount=Decimal("47000"),
        recurrence_period="MONTHLY",
    )

    def order(number, period, status="CONFIRMED", sub_id=None):
        return PurchaseOrder.objects.create(
            supplier=supplier,
            number=number,
            status=status,
            notes=f"[METADATA] subscription_id={sub_id or sub.id}, period_date={period}",
        )

    january = order("1", "2026-01-12")
    cancelled = order("2", "2026-02-12", status="CANCELLED")
    february = order("3", "2026-02-12")
    repeated = order("4", "2026-02-12")
    orphan = order("5", "2026-02-12", sub_id=999999)
    manual = PurchaseOrder.objects.create(supplier=supplier, number="6", notes="Pedido normal")

    migrator.migrate(AFTER)
    apps = migrator.apps_at(AFTER)
    Subscription = apps.get_model("inventory", "Subscription")
    PurchaseOrder = apps.get_model("purchasing", "PurchaseOrder")

    sub = Subscription.objects.get(pk=sub.pk)
    assert sub.next_period_date == date(2026, 3, 12)
    assert sub.amount == Decimal("47000")  # el monto del contrato no se toca
    assert (
        sub.is_variable_amount,
        sub.payment_day_type,
        sub.payment_day,
        sub.renewal_notice_days,
        sub.default_invoice_type,
    ) == (True, "FIXED_DAY", 12, 15, "FACTURA")

    links = {
        name: (o.subscription_id, o.subscription_period)
        for name, o in {
            "january": PurchaseOrder.objects.get(pk=january.pk),
            "cancelled": PurchaseOrder.objects.get(pk=cancelled.pk),
            "february": PurchaseOrder.objects.get(pk=february.pk),
            "repeated": PurchaseOrder.objects.get(pk=repeated.pk),
            "orphan": PurchaseOrder.objects.get(pk=orphan.pk),
            "manual": PurchaseOrder.objects.get(pk=manual.pk),
        }.items()
    }
    assert links == {
        "january": (sub.id, date(2026, 1, 12)),
        "cancelled": (sub.id, date(2026, 2, 12)),
        "february": (sub.id, date(2026, 2, 12)),
        "repeated": (None, None),  # dos OC vivas para un período: se enlaza la primera
        "orphan": (None, None),
        "manual": (None, None),
    }
