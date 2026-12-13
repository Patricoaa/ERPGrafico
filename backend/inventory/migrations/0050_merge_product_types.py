"""ADR-0215 fase 2: CONSUMABLE → Bien sin stock, SUBSCRIPTION → Servicio.

- CONSUMABLE → STORABLE sin control de stock: su estrategia contable es la misma (la del
  bien sin stock usa `default_consumable_account`), así que sus cuentas no cambian.
- SUBSCRIPTION → SERVICE. El servicio usa las cuentas por defecto de servicio; si las de
  suscripción eran otras y la categoría del producto no fija la suya, la cuenta efectiva
  cambiaría. Para conservarla:
    · categoría solo de suscripciones → se le asigna la cuenta de suscripción;
    · categoría mixta (o sin categoría) → los productos pasan a una subcategoría
      «<categoría> · contratos» que la fija.

`run(apps)` sirve a esta migración (modelos históricos) y al comando
`migrate_product_types` (modelos vivos, con `dry_run` para ver sin cambiar). Cada cambio
queda en `ProductTypeMigrationLog` para `revert(apps)`.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from django.db import connection, migrations, models
from django.utils import timezone

REASON = "ADR-0215: tipos de producto unificados"
CONTRACTS_SUFFIX = " · contratos"
ORPHAN_CATEGORY = "Servicios con contrato"


@dataclass
class Report:
    consumables: int = 0
    subscriptions: int = 0
    categories_updated: list[str] = field(default_factory=list)
    categories_created: list[str] = field(default_factory=list)

    def lines(self) -> list[str]:
        out = [
            f"Consumibles → Bien sin control de stock: {self.consumables}",
            f"Suscripciones → Servicio: {self.subscriptions}",
        ]
        out += [f"Categoría con cuenta de suscripción asignada: {c}" for c in self.categories_updated]
        out += [f"Subcategoría creada: {c}" for c in self.categories_created]
        return out


def _account_overrides(apps) -> dict[str, int]:
    """Cuentas de suscripción que difieren de las de servicio (lo que se perdería).

    Lee las columnas de la tabla y no del modelo: el comando corre con el modelo vivo, que
    ya no tiene las cuentas de suscripción (accounting 0058 las borra después).
    """
    table = apps.get_model("accounting", "AccountingSettings")._meta.db_table
    with connection.cursor() as cursor:
        present = {c.name for c in connection.introspection.get_table_description(cursor, table)}
        names = [
            f"default_{kind}_{side}_account_id"
            for kind in ("subscription", "service")
            for side in ("expense", "revenue")
        ] + ["default_expense_account_id", "default_revenue_account_id"]
        cols = [n for n in names if n in present]
        q = connection.ops.quote_name
        # Identificadores de una lista fija (columnas presentes y la tabla del modelo).
        sql = f"SELECT {', '.join(map(q, cols))} FROM {q(table)} ORDER BY id LIMIT 1"  # noqa: S608
        cursor.execute(sql)
        row = cursor.fetchone()
    if row is None:
        return {}
    values = dict(zip(cols, row, strict=True))

    def pick(*keys):
        return next((values[k] for k in keys if values.get(k)), None)

    pairs = {
        "expense_account_id": (
            pick("default_subscription_expense_account_id", "default_expense_account_id"),
            pick("default_service_expense_account_id", "default_expense_account_id"),
        ),
        "income_account_id": (
            pick("default_subscription_revenue_account_id", "default_revenue_account_id"),
            pick("default_service_revenue_account_id", "default_revenue_account_id"),
        ),
    }
    return {f: sub for f, (sub, svc) in pairs.items() if sub is not None and sub != svc}


def _history(apps, products) -> None:
    """Fila de historial por producto cambiado, con el motivo de la migración."""
    try:
        Historical = apps.get_model("inventory", "HistoricalProduct")
    except LookupError:
        return
    now = timezone.now()
    own = [
        f.attname
        for f in Historical._meta.fields
        if not f.attname.startswith("history_") and f.attname != "history_id"
    ]
    Historical.objects.bulk_create(
        [
            Historical(
                **{name: getattr(p, name) for name in own if hasattr(p, name)},
                history_date=now,
                history_type="~",
                history_change_reason=REASON,
            )
            for p in products
        ],
        batch_size=500,
    )


def run(apps, *, dry_run: bool = False) -> Report:
    Product = apps.get_model("inventory", "Product")
    Category = apps.get_model("inventory", "ProductCategory")
    Log = None if dry_run else apps.get_model("inventory", "ProductTypeMigrationLog")
    report = Report()

    def log(kind, object_id, before):
        if Log is not None:
            Log.objects.create(kind=kind, object_id=object_id, before=before)

    # 1. Conservar la cuenta efectiva de las suscripciones.
    overrides = _account_overrides(apps)
    subs = Product.objects.filter(product_type="SUBSCRIPTION")
    new_category: dict[int | None, int] = {}
    if overrides:
        for cat_id in sorted(set(subs.values_list("category_id", flat=True)), key=lambda c: c or 0):
            cat = Category.objects.filter(pk=cat_id).first() if cat_id else None
            missing = {f: v for f, v in overrides.items() if cat is None or getattr(cat, f) is None}
            if not missing:
                continue
            mixed = cat is None or Product.objects.filter(category=cat).exclude(product_type="SUBSCRIPTION").exists()
            if not mixed:
                log("CATEGORY", cat.pk, {f: getattr(cat, f) for f in missing})
                if not dry_run:
                    Category.objects.filter(pk=cat.pk).update(**missing)
                report.categories_updated.append(cat.name)
                continue
            name = f"{cat.name}{CONTRACTS_SUFFIX}" if cat else ORPHAN_CATEGORY
            report.categories_created.append(name)
            if dry_run:
                continue
            base = (
                {
                    "prefix": cat.prefix,
                    "icon": cat.icon,
                    "parent_id": cat.pk,
                    "asset_account_id": cat.asset_account_id,
                    "income_account_id": cat.income_account_id,
                    "expense_account_id": cat.expense_account_id,
                }
                if cat
                else {}
            )
            created = Category.objects.create(name=name, **{**base, **missing})
            log("CATEGORY", created.pk, {"created": True})
            new_category[cat_id] = created.pk

    # 2. Cambiar los tipos (QuerySet.update: salta edit_policy y save()).
    changed_ids: list[int] = []
    for p in Product.objects.filter(product_type="CONSUMABLE").only("id", "track_inventory"):
        log("PRODUCT", p.pk, {"product_type": "CONSUMABLE", "track_inventory": p.track_inventory})
        changed_ids.append(p.pk)
        report.consumables += 1
    for p in subs.only("id", "category_id"):
        log("PRODUCT", p.pk, {"product_type": "SUBSCRIPTION", "category_id": p.category_id})
        changed_ids.append(p.pk)
        report.subscriptions += 1
    if dry_run:
        return report

    Product.objects.filter(product_type="CONSUMABLE").update(
        product_type="STORABLE", track_inventory=False
    )
    for old, new in new_category.items():
        subs.filter(category_id=old).update(category_id=new)
    subs.update(product_type="SERVICE")
    _history(apps, Product.objects.filter(pk__in=changed_ids))
    return report


def revert(apps) -> None:
    Product = apps.get_model("inventory", "Product")
    Category = apps.get_model("inventory", "ProductCategory")
    Log = apps.get_model("inventory", "ProductTypeMigrationLog")
    for entry in Log.objects.filter(kind="PRODUCT"):
        before = dict(entry.before)
        Product.objects.filter(pk=entry.object_id).update(**before)
    for entry in Log.objects.filter(kind="CATEGORY").order_by("-id"):
        if entry.before.get("created"):
            Category.objects.filter(pk=entry.object_id).delete()
        else:
            Category.objects.filter(pk=entry.object_id).update(**entry.before)
    Log.objects.all().delete()



def forward(apps, schema_editor):
    for line in run(apps).lines():
        print(f"\n  {line}", end="")


def backward(apps, schema_editor):
    revert(apps)


class Migration(migrations.Migration):

    dependencies = [
        ('inventory', '0049_subscription_contract'),
        ('accounting', '0057_consumable_account_label'),
    ]

    operations = [
        migrations.AlterField(
            model_name='historicalproduct',
            name='product_type',
            field=models.CharField(choices=[('STORABLE', 'Bien'), ('MANUFACTURABLE', 'Fabricable'), ('SERVICE', 'Servicio')], default='STORABLE', max_length=30, verbose_name='Tipo'),
        ),
        migrations.AlterField(
            model_name='product',
            name='product_type',
            field=models.CharField(choices=[('STORABLE', 'Bien'), ('MANUFACTURABLE', 'Fabricable'), ('SERVICE', 'Servicio')], default='STORABLE', max_length=30, verbose_name='Tipo'),
        ),
        migrations.CreateModel(
            name='ProductTypeMigrationLog',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('kind', models.CharField(choices=[('PRODUCT', 'Producto'), ('CATEGORY', 'Categoría')], max_length=10)),
                ('object_id', models.PositiveIntegerField()),
                ('before', models.JSONField(default=dict)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
            ],
            options={
                'verbose_name': 'Registro de migración de tipos',
                'indexes': [models.Index(fields=['kind', 'object_id'], name='ptml_kind_object')],
            },
        ),
        migrations.RunPython(forward, backward),
    ]
