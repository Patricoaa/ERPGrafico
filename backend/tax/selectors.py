from django.db.models import Count


class TaxSelectorExt:
    @staticmethod
    def get_declaration_summary(obj):
        d = obj.declarations.first()
        if not d:
            return None
        pays = [p for p in d.payments.all() if p.status == p.Status.POSTED]
        paid = sum(p.amount for p in pays)
        due = d.total_amount_due
        return {
            "id": d.id,
            "vat_to_pay": due,
            "total_paid": paid,
            "is_fully_paid": paid >= due and due > 0 or due == 0,
            "folio_number": d.folio_number,
            "document": d.document.url if d.document else None,
            "payments": [
                {
                    "id": p.id,
                    "payment_date": p.payment_date,
                    "amount": p.amount,
                    "payment_method_display": p.get_payment_method_display(),
                    **TaxSelectorExt._movement_ref(p),
                }
                for p in pays
            ],
        }

    @staticmethod
    def _movement_ref(payment) -> dict:
        """Movimiento de tesorería del pago; los pagos antiguos pueden no tenerlo."""
        movement = getattr(payment.journal_entry, "treasury_movement", None)
        return {
            "movement_id": movement.id if movement else None,
            "movement_code": movement.display_id if movement else None,
        }

    @staticmethod
    def get_declaration_documents_queryset(declaration):
        from datetime import date

        from billing.models import Invoice

        p = declaration.tax_period
        sd = date(p.year, p.month, 1)
        ed = date(p.year + 1, 1, 1) if p.month == 12 else date(p.year, p.month + 1, 1)
        return (
            Invoice.objects.filter(date__gte=sd, date__lt=ed, status=Invoice.Status.POSTED)
            .select_related(
                "contact",
                "sale_order__customer",
                "purchase_order__supplier",
                "journal_entry",
            )
            .prefetch_related(
                "payments",
                "payment_allocations",
            )
            .order_by("date", "id")
        )


class ClosingOverviewSelector:
    """Estado de cierre de los 12 meses de un ejercicio (ADR-0216), con consultas constantes."""

    @staticmethod
    def _draft_counts(queryset, year: int) -> dict[int, int]:
        rows = (
            queryset.filter(date__year=year)
            .order_by()
            .values("date__month")
            .annotate(total=Count("id"))
        )
        return {row["date__month"]: row["total"] for row in rows}

    @classmethod
    def for_year(cls, year: int) -> list[dict]:
        from accounting.models import JournalEntry
        from billing.models import Invoice

        from .models import AccountingPeriod, TaxPeriod

        tax_periods = {
            period.month: period
            for period in TaxPeriod.objects.filter(year=year)
            .select_related("closed_by")
            .prefetch_related("declarations__payments__journal_entry__treasury_movement")
        }
        acct_periods = {
            period.month: period
            for period in AccountingPeriod.objects.filter(year=year).select_related(
                "closed_by", "tax_period"
            )
        }
        draft_entries = cls._draft_counts(
            JournalEntry.objects.filter(status=JournalEntry.State.DRAFT), year
        )
        draft_invoices = cls._draft_counts(
            Invoice.objects.filter(status=Invoice.Status.DRAFT), year
        )

        return [
            {
                "month": month,
                "tax": tax_periods.get(month),
                "acct": acct_periods.get(month),
                "draft_entries_count": draft_entries.get(month, 0),
                "draft_invoices_count": draft_invoices.get(month, 0),
            }
            for month in range(1, 13)
        ]
