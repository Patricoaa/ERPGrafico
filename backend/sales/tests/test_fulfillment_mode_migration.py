"""Migraciones del #402: modo de fabricación normalizado (inventory 0045) y modo de
cumplimiento congelado en las líneas ya confirmadas (sales 0027, ADR-0204).

Mismo esquema que ``inventory/tests/test_pricing_migration.py``: el fixture ``migrator``
reactiva las migraciones reales, vuelve al estado anterior, crea filas con los modelos
históricos y migra hacia adelante.
"""

from decimal import Decimal

import pytest
from django.db import connection
from django.db.migrations.executor import MigrationExecutor

pytestmark = [pytest.mark.django_db(transaction=True), pytest.mark.migration_test]

BEFORE = [("inventory", "0044_warehouse_internal_locations"), ("sales", "0026_document_terms")]
AFTER = [("inventory", "0045_normalize_manufacturing_mode"), ("sales", "0027_saleline_fulfillment_mode")]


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


def test_modes_are_normalized_and_frozen_on_confirmed_lines(migrator):
    migrator.migrate(BEFORE)
    apps = migrator.apps_at(BEFORE)
    UoM = apps.get_model("inventory", "UoM")
    UoMCategory = apps.get_model("inventory", "UoMCategory")
    ProductCategory = apps.get_model("inventory", "ProductCategory")
    Product = apps.get_model("inventory", "Product")
    Contact = apps.get_model("contacts", "Contact")
    SaleOrder = apps.get_model("sales", "SaleOrder")
    SaleLine = apps.get_model("sales", "SaleLine")

    uom = UoM.objects.create(
        name="Unidad", category=UoMCategory.objects.create(name="Unit"), uom_type="REFERENCE"
    )
    cat = ProductCategory.objects.create(name="Impresos")

    def product(name, **flags):
        return Product.objects.create(name=name, category=cat, uom=uom, internal_code=name, **flags)

    express = product("Fotocopia", product_type="MANUFACTURABLE", mfg_auto_finalize=True)
    simple = product("Simple", product_type="MANUFACTURABLE")
    stale = product("Papel", product_type="STORABLE", requires_advanced_manufacturing=True)

    customer = Contact.objects.create(name="Cliente", tax_id="11111111-1")

    def order(number, status):
        return SaleOrder.objects.create(
            customer=customer, number=number, status=status,
            total=Decimal("0"), total_net=Decimal("0"), total_tax=Decimal("0"),
        )

    def line(order_, product_, **kw):
        return SaleLine.objects.create(
            order=order_, product=product_, description=product_.name,
            unit_price=Decimal("100"), subtotal=Decimal("100"), **kw,
        )

    confirmed = order("SO-1", "CONFIRMED")
    quick = line(confirmed, express)
    designed = line(confirmed, express, manufacturing_data={"phases": {"prepress": True}})
    workshop = line(confirmed, simple)
    storable = line(confirmed, stale)
    draft = line(order("SO-2", "DRAFT"), express)

    migrator.migrate(AFTER)
    apps = migrator.apps_at(AFTER)
    Product = apps.get_model("inventory", "Product")
    SaleLine = apps.get_model("sales", "SaleLine")

    flags = {
        p.name: (p.mfg_auto_finalize, p.requires_advanced_manufacturing)
        for p in Product.objects.filter(pk__in=[express.pk, simple.pk, stale.pk])
    }
    assert flags == {"Fotocopia": (True, False), "Simple": (False, True), "Papel": (False, False)}

    modes = {
        name: SaleLine.objects.get(pk=row.pk).fulfillment_mode
        for name, row in {
            "quick": quick, "designed": designed, "workshop": workshop,
            "storable": storable, "draft": draft,
        }.items()
    }
    assert modes == {
        "quick": "QUICK", "designed": "WORKSHOP", "workshop": "WORKSHOP",
        "storable": None, "draft": None,
    }


def test_express_products_lose_their_unused_default_stages(migrator):
    """inventory 0046: an Express product's stages were hidden and ignored; with ADR-0204
    phase 2 they would send its sales to the workshop."""
    before = [("inventory", "0045_normalize_manufacturing_mode")]
    after = [("inventory", "0046_express_without_default_stages")]
    migrator.migrate(before)
    apps = migrator.apps_at(before)
    UoM = apps.get_model("inventory", "UoM")
    UoMCategory = apps.get_model("inventory", "UoMCategory")
    ProductCategory = apps.get_model("inventory", "ProductCategory")
    Product = apps.get_model("inventory", "Product")
    uom = UoM.objects.create(
        name="Unidad", category=UoMCategory.objects.create(name="Unit"), uom_type="REFERENCE"
    )
    cat = ProductCategory.objects.create(name="Impresos")
    stages = {"mfg_enable_press": True, "mfg_enable_postpress": True}
    express = Product.objects.create(
        name="Impresión a color", category=cat, uom=uom, product_type="MANUFACTURABLE",
        mfg_auto_finalize=True, **stages,
    )
    advanced = Product.objects.create(
        name="Calendario", category=cat, uom=uom, product_type="MANUFACTURABLE",
        requires_advanced_manufacturing=True, **stages,
    )

    migrator.migrate(after)
    Product = migrator.apps_at(after).get_model("inventory", "Product")

    express = Product.objects.get(pk=express.pk)
    advanced = Product.objects.get(pk=advanced.pk)
    assert (express.mfg_enable_press, express.mfg_enable_postpress) == (False, False)
    assert (advanced.mfg_enable_press, advanced.mfg_enable_postpress) == (True, True)
