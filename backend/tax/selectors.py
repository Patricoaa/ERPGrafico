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
                }
                for p in pays
            ],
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
