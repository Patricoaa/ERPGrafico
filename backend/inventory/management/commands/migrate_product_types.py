"""Vista previa (o ejecución) de la migración de tipos de ADR-0215.

    python manage.py migrate_product_types --dry-run

Antes de `migrate`: dice cuántos consumibles y suscripciones cambiarán y qué categorías se
ajustarán o crearán para conservar las cuentas. Sin `--dry-run` hace lo mismo que la
migración `inventory.0050` (útil si se cargaron datos antiguos después). Temporal: se
retira en la limpieza de la fase 2.
"""

from importlib import import_module

from django.apps import apps
from django.core.management.base import BaseCommand
from django.db import transaction

migration = import_module("inventory.migrations.0050_merge_product_types")


class Command(BaseCommand):
    help = "Retira los tipos CONSUMABLE y SUBSCRIPTION (ADR-0215); --dry-run solo informa."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Informa sin cambiar nada.")

    def handle(self, *args, dry_run=False, **options):
        with transaction.atomic():
            report = migration.run(apps, dry_run=dry_run)
        for line in report.lines():
            self.stdout.write(line)
        self.stdout.write("(sin cambios: --dry-run)" if dry_run else "Hecho.")
