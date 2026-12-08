"""La migración de las restricciones se detiene, nombrando las filas, si la base ya tiene apuntes inválidos."""

import pytest
from django.db import connection
from django.db.migrations.executor import MigrationExecutor

pytestmark = [pytest.mark.django_db(transaction=True), pytest.mark.migration_test]

BEFORE = [("accounting", "0054_rcvapikey_remove_monthly_limit")]
AFTER = [("accounting", "0055_journalitem_amount_constraints")]


@pytest.fixture
def migrate(transactional_db, settings):
    """La suite corre con --nomigrations: se registran como aplicadas y se vuelve al estado pedido."""
    settings.MIGRATION_MODULES = {}
    executor = MigrationExecutor(connection)
    recorder = executor.recorder
    recorder.ensure_schema()
    already = set(recorder.applied_migrations())
    added = [key for key in executor.loader.graph.nodes if key not in already]
    for app_label, name in added:
        recorder.record_applied(app_label, name)

    def go(targets):
        executor.loader.build_graph()
        executor.migrate(targets)
        executor.loader.build_graph()
        return executor.loader.project_state(targets).apps

    try:
        yield go
    finally:
        go(executor.loader.graph.leaf_nodes())
        for app_label, name in added:
            recorder.record_unapplied(app_label, name)


def test_stops_and_names_the_invalid_lines_even_in_drafts(migrate):
    apps = migrate(BEFORE)
    Account = apps.get_model("accounting", "Account")
    JournalEntry = apps.get_model("accounting", "JournalEntry")
    JournalItem = apps.get_model("accounting", "JournalItem")
    account = Account.objects.create(code="1.9.01", name="Pruebas", account_type="ASSET")
    entry = JournalEntry.objects.create(description="borrador", status="DRAFT")
    item = JournalItem.objects.create(entry=entry, account=account, debit=-100, credit=0)

    with pytest.raises(RuntimeError, match=f"apunte {item.pk}"):
        migrate(AFTER)

    item.delete()
    migrate(AFTER)
