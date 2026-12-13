"""Migración inventory 0050 (ADR-0215 fase 2): consumible → Bien sin stock, suscripción →
Servicio, conservando la cuenta efectiva de cada producto, y su reversa.

Mismo esquema que ``sales/tests/test_fulfillment_mode_migration.py``.
"""

import pytest
from django.db import connection
from django.db.migrations.executor import MigrationExecutor

pytestmark = [pytest.mark.django_db(transaction=True), pytest.mark.migration_test]

BEFORE = [("inventory", "0049_subscription_contract"), ("accounting", "0056_journalentrysequence")]
AFTER = [("inventory", "0050_merge_product_types")]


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


def _seed(apps):
    Account = apps.get_model("accounting", "Account")
    Settings = apps.get_model("accounting", "AccountingSettings")
    UoM = apps.get_model("inventory", "UoM")
    UoMCategory = apps.get_model("inventory", "UoMCategory")
    Category = apps.get_model("inventory", "ProductCategory")
    Product = apps.get_model("inventory", "Product")

    def account(code, kind):
        return Account.objects.create(code=code, name=code, account_type=kind)

    acc = {
        "expense": account("5.0", "EXPENSE"),
        "consumable": account("5.1", "EXPENSE"),
        "service_exp": account("5.2", "EXPENSE"),
        "sub_exp": account("5.3", "EXPENSE"),
        "revenue": account("4.0", "INCOME"),
        "service_rev": account("4.1", "INCOME"),
        "sub_rev": account("4.2", "INCOME"),
        "own_exp": account("5.9", "EXPENSE"),
    }
    Settings.objects.update_or_create(
        pk=Settings.objects.values_list("pk", flat=True).first(),
        defaults={
            "default_expense_account": acc["expense"],
            "default_consumable_account": acc["consumable"],
            "default_service_expense_account": acc["service_exp"],
            "default_subscription_expense_account": acc["sub_exp"],
            "default_revenue_account": acc["revenue"],
            "default_service_revenue_account": acc["service_rev"],
            "default_subscription_revenue_account": acc["sub_rev"],
        },
    )
    uom = UoM.objects.create(
        name="Unidad", category=UoMCategory.objects.create(name="Unit"), uom_type="REFERENCE"
    )

    def product(name, product_type, category, **kw):
        return Product.objects.create(
            name=name,
            internal_code=name,
            uom=uom,
            category=category,
            product_type=product_type,
            **kw,
        )

    only_subs = Category.objects.create(name="Arriendos", prefix="ARR")
    mixed = Category.objects.create(name="Servicios", prefix="SRV")
    own = Category.objects.create(name="Software", prefix="SOF", expense_account=acc["own_exp"])
    office = Category.objects.create(name="Oficina", prefix="OFI")
    rows = {
        "rent": product("Arriendo", "SUBSCRIPTION", only_subs),
        "internet": product("Internet", "SUBSCRIPTION", mixed),
        "design": product("Diseño", "SERVICE", mixed),
        "license": product("Licencia", "SUBSCRIPTION", own),
        "paper_towel": product("Toalla", "CONSUMABLE", office, track_inventory=False),
    }
    return acc, rows


def test_types_merge_and_effective_accounts_are_kept(migrator):
    migrator.migrate(BEFORE)
    acc, rows = _seed(migrator.apps_at(BEFORE))

    migrator.migrate(AFTER)
    from django.core.cache import cache

    from inventory.models import Product, ProductCategory

    cache.clear()  # la configuración contable se cachea; se sembró con modelos históricos

    def get(name):
        return Product.objects.select_related("category").get(pk=rows[name].pk)

    rent, internet, design, license_, towel = (
        get(n) for n in ("rent", "internet", "design", "license", "paper_towel")
    )
    assert {rent.product_type, internet.product_type, license_.product_type} == {"SERVICE"}
    assert (towel.product_type, towel.track_inventory) == ("STORABLE", False)

    # Categoría solo de suscripciones: recibe las cuentas de suscripción.
    assert rent.category.name == "Arriendos"
    assert rent.get_expense_account.pk == acc["sub_exp"].pk
    assert rent.get_income_account.pk == acc["sub_rev"].pk
    # Categoría mixta: la suscripción pasa a una subcategoría; el servicio queda igual.
    assert internet.category.name == "Servicios · contratos"
    assert internet.category.parent_id == design.category_id
    assert internet.get_expense_account.pk == acc["sub_exp"].pk
    assert design.get_expense_account.pk == acc["service_exp"].pk
    # Categoría con cuenta de gasto propia: esa manda, no se toca.
    assert license_.category.name == "Software"
    assert license_.get_expense_account.pk == acc["own_exp"].pk
    # El consumible conserva su cuenta (la del bien sin stock).
    assert towel.get_expense_account.pk == acc["consumable"].pk

    assert ProductCategory.objects.filter(name="Servicios · contratos").count() == 1
    reasons = set(
        Product.history.filter(id=rent.pk).values_list("history_change_reason", flat=True)
    )
    assert "ADR-0215: tipos de producto unificados" in reasons


def test_reverse_restores_types_and_categories(migrator):
    migrator.migrate(BEFORE)
    _acc, rows = _seed(migrator.apps_at(BEFORE))
    migrator.migrate(AFTER)

    migrator.migrate(BEFORE)
    apps = migrator.apps_at(BEFORE)
    Product = apps.get_model("inventory", "Product")
    Category = apps.get_model("inventory", "ProductCategory")

    types = {n: Product.objects.get(pk=p.pk).product_type for n, p in rows.items()}
    assert types == {
        "rent": "SUBSCRIPTION",
        "internet": "SUBSCRIPTION",
        "design": "SERVICE",
        "license": "SUBSCRIPTION",
        "paper_towel": "CONSUMABLE",
    }
    assert Product.objects.get(pk=rows["internet"].pk).category_id == rows["design"].category_id
    assert not Category.objects.filter(name="Servicios · contratos").exists()
    assert Category.objects.get(name="Arriendos").expense_account_id is None
