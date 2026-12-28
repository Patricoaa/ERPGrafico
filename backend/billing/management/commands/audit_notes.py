"""Lista NC/ND con IVA que no corresponde al precio o con folio repetido. Solo lee."""

from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db.models import Count

from accounting.models import AccountingSettings
from accounting.vat import gross_from_net
from billing.models import Invoice, InvoiceLine

NOTE_TYPES = [Invoice.DTEType.NOTA_CREDITO, Invoice.DTEType.NOTA_DEBITO]


def _tax(net: Decimal, rate: Decimal) -> Decimal:
    return gross_from_net(net, 1 + rate / 100) - gross_from_net(net, Decimal("1"))


class Command(BaseCommand):
    help = "Revisa (sin modificar) el IVA y los folios de las notas de crédito y débito."

    def handle(self, *args, **options):
        findings = [*self._wrong_tax(), *self._repeated_folios()]
        for finding in findings:
            self.stdout.write(finding)
        self.stdout.write(f"{len(findings)} hallazgos.")

    def _wrong_tax(self):
        settings = AccountingSettings.get_solo()
        vat = settings.default_vat_rate if settings else Decimal("19")
        lines = (
            InvoiceLine.objects.filter(invoice__dte_type__in=NOTE_TYPES)
            .exclude(invoice__status=Invoice.Status.CANCELLED)
            .exclude(tax_rate__in=[Decimal("0"), vat])
            .select_related("invoice")
            .order_by("invoice__date", "pk")
        )
        for line in lines:
            unit_charged = _tax(line.unit_price, line.tax_rate)
            # Bajo un peso por unidad es redondeo, no un IVA de otro precio.
            if abs(_tax(line.unit_price, vat) - unit_charged) < 1:
                continue
            net = line.quantity * line.unit_price
            charged, expected = _tax(net, line.tax_rate), _tax(net, vat)
            yield (
                f"IVA: {line.invoice.display_id} (id {line.invoice_id}, {line.invoice.date})"
                f" · {line.description} · registrado ${charged:.0f}, corresponde ${expected:.0f}"
            )

    def _repeated_folios(self):
        notes = (
            Invoice.objects.filter(dte_type__in=NOTE_TYPES)
            .exclude(number="")
            .exclude(number="Draft")
            .exclude(number__isnull=True)
        )
        groups = (
            notes.values("dte_type", "number", "purchase_order__supplier__name")
            .annotate(total=Count("id"))
            .filter(total__gt=1)
            .order_by("dte_type", "number")
        )
        for group in groups:
            side = group["purchase_order__supplier__name"] or "venta"
            folio = f"{group['dte_type']} {group['number']} ({side})"
            yield f"Folio repetido: {folio} · {group['total']} notas"
