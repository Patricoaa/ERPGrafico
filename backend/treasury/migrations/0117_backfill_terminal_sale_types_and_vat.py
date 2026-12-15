"""Recalcula desde el crudo guardado el medio de pago, el tipo de tarjeta y el desglose
de la comisión de las ventas de terminal ya importadas (ADR-0224)."""

from decimal import ROUND_HALF_UP, Decimal

from django.db import migrations

_TYPES = {"CASH", "DEBIT", "CREDIT", "PREPAID"}


def _type(row, key):
    value = str((row or {}).get(key) or "").strip().upper()
    return value if value in _TYPES else ""


def forwards(apps, schema_editor):
    TerminalSale = apps.get_model("treasury", "TerminalSale")
    AccountingSettings = apps.get_model("accounting", "AccountingSettings")
    settings = AccountingSettings.objects.first()
    rate = settings.default_vat_rate if settings else Decimal("19.00")
    batch = []
    for sale in TerminalSale.objects.only(
        "id", "raw", "payment_type", "card_type", "commission_amount"
    ).iterator(chunk_size=500):
        branch = (sale.raw or {}).get("branch")
        general = (sale.raw or {}).get("general")
        sale.payment_type = (
            _type(general, "typeTransaction")
            or _type(branch, "transactionType")
            or sale.payment_type
        )
        sale.card_type = _type(branch, "transactionType")
        if sale.commission_amount is not None:
            net = (sale.commission_amount * 100 / (100 + rate)).quantize(
                Decimal("1"), rounding=ROUND_HALF_UP
            )
            sale.commission_net = net
            sale.commission_vat = sale.commission_amount - net
        batch.append(sale)
    TerminalSale.objects.bulk_update(
        batch,
        ["payment_type", "card_type", "commission_net", "commission_vat"],
        batch_size=500,
    )


class Migration(migrations.Migration):
    dependencies = [
        ("treasury", "0116_terminal_settlements"),
        ("accounting", "0059_rcvimportdocument"),
    ]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
