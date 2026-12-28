"""Lista los reembolsos de proveedor contabilizados contra Clientes. Solo lee: no reclasifica."""

from django.core.management.base import BaseCommand
from django.db.models import Q, Sum

from accounting.models import AccountingSettings, JournalEntry, JournalItem
from billing.models import Invoice
from treasury.models import TreasuryMovement


class Command(BaseCommand):
    help = "Revisa (sin modificar) los ingresos sobre documentos de compra abonados a Clientes."

    def handle(self, *args, **options):
        settings = AccountingSettings.get_solo()
        receivable = settings.default_receivable_account if settings else None
        if receivable is None:
            self.stdout.write("No hay cuenta de Clientes configurada.")
            return

        purchase_document = (
            Q(purchase_order__isnull=False)
            | Q(invoice__purchase_order__isnull=False)
            | Q(invoice__dte_type=Invoice.DTEType.PURCHASE_INV)
        )
        movements = (
            TreasuryMovement.objects.filter(
                purchase_document,
                movement_type=TreasuryMovement.Type.INBOUND,
                sale_order__isnull=True,
                journal_entry__status=JournalEntry.State.POSTED,
            )
            .select_related("contact")
            .order_by("date", "pk")
        )
        credited = dict(
            JournalItem.objects.filter(
                entry__in=movements.values("journal_entry"), account=receivable, credit__gt=0
            )
            .values_list("entry_id")
            .annotate(Sum("credit"))
        )

        found = [m for m in movements if m.journal_entry_id in credited]
        for movement in found:
            contact = movement.contact.name if movement.contact else "sin contacto"
            self.stdout.write(
                f"{movement.date} · movimiento {movement.pk} · asiento {movement.journal_entry_id}"
                f" · {contact} · ${credited[movement.journal_entry_id]:.0f}"
            )
        total = sum(credited[m.journal_entry_id] for m in found)
        self.stdout.write(f"{len(found)} reembolsos por reclasificar, ${total:.0f} en total.")
