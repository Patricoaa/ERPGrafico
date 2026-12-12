from datetime import date
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Count, Sum
from django.utils import timezone
from django.utils.dateparse import parse_date

from accounting.glosa_builder import GlosaBuilder, Roles
from accounting.models import AccountingSettings, JournalEntry, JournalItem
from accounting.services import JournalEntryService
from billing.fiscal_key import fiscal_direction_expression
from billing.models import Invoice
from core.edit_policy import assert_editable, changed_fields
from workflow.services import WorkflowService

from .models import AccountingPeriod, F29Declaration, F29Payment, TaxPeriod

# Un negativo aquí deja el asiento del F29 descuadrado o con apuntes negativos (#487).
_F29_NON_NEGATIVE_FIELDS = (
    "ppm_amount",
    "withholding_tax",
    "second_category_tax",
    "loan_retention",
    "ila_tax",
    "vat_withholding",
    "vat_credit_carryforward",
    "vat_correction_amount",
    "tax_rate",
)


def _check_non_negative_amounts(values: dict) -> None:
    """Rechaza montos negativos nombrando el campo; acepta el texto que llega del request."""
    negative = []
    for name in _F29_NON_NEGATIVE_FIELDS:
        field = F29Declaration._meta.get_field(name)
        value = field.to_python(values.get(name))
        if value is not None and value < 0:
            negative.append(str(field.verbose_name))
    if negative:
        raise ValidationError(
            f"Estos montos del F29 no pueden ser negativos: {', '.join(negative)}."
        )


def _check_period_closed(period_model, document_date) -> bool:
    """
    Función interna genérica: verifica si el período de la fecha dada está cerrado.
    Funciona para TaxPeriod y AccountingPeriod — solo cambia el modelo recibido.
    Soporta objetos date y strings ISO.
    """
    if not document_date:
        return False
    if isinstance(document_date, str):
        document_date = parse_date(document_date)
        if not document_date:
            return False
    try:
        period = period_model.objects.get(year=document_date.year, month=document_date.month)
        return period.status == period_model.Status.CLOSED
    except period_model.DoesNotExist:
        return False


def _parse_and_check_period_closed(period_model, date_str) -> dict:
    """
    Función interna genérica: parsea una fecha ISO y verifica si su período está cerrado.
    Reutilizada por TaxPeriodService y AccountingPeriodService.
    """
    from datetime import datetime as _datetime

    if not date_str:
        raise ValidationError("Date required")
    try:
        parsed = _datetime.strptime(date_str, "%Y-%m-%d").date()
    except (ValueError, TypeError) as err:
        raise ValidationError("Invalid date") from err
    return {"is_closed": _check_period_closed(period_model, parsed), "date": date_str}


def ensure_no_draft_invoices(year: int, month: int, action: str) -> None:
    """Bloquea `action` si el mes tiene facturas en borrador.

    Un borrador queda fuera del cálculo de IVA, por lo que declarar o cerrar con
    borradores pendientes deja el período inconsistente.
    """
    if month == 12:
        start, end = date(year, 12, 1), date(year + 1, 1, 1)
    else:
        start, end = date(year, month, 1), date(year, month + 1, 1)
    count = Invoice.objects.filter(
        date__gte=start, date__lt=end, status=Invoice.Status.DRAFT
    ).count()
    if count:
        raise ValidationError(
            f"Hay {count} factura(s) en borrador en {month:02d}/{year}. "
            f"Emítalas o anúlelas antes de {action}."
        )


class F29CalculationService:
    """
    Service for calculating F29 tax declaration values from invoice data.
    """

    @staticmethod
    def calculate_f29_for_period(year: int, month: int) -> dict:
        """
        Calculate all F29 values for a given period by querying invoices.

        Returns dict with:
        - sales_taxed, sales_exempt, debit_notes_taxed, credit_notes_taxed
        - purchases_taxed, purchases_exempt, purchase_debit_notes, purchase_credit_notes
        - net_taxed_sales, net_taxed_purchases
        - vat_debit, vat_credit
        """
        # Calculate date range for the period
        start_date = date(year, month, 1)
        if month == 12:
            end_date = date(year + 1, 1, 1)
        else:
            end_date = date(year, month + 1, 1)

        # Query all posted and paid invoices in the period
        invoices = Invoice.objects.filter(
            date__gte=start_date,
            date__lt=end_date,
            status=Invoice.Status.POSTED,  # emitidas con folio (ADR-0084)
        )

        # Initialize accumulators
        sales_taxed = Decimal("0")
        sales_exempt = Decimal("0")
        debit_notes_taxed = Decimal("0")
        credit_notes_taxed = Decimal("0")

        purchases_taxed = Decimal("0")
        purchases_exempt = Decimal("0")
        purchase_debit_notes = Decimal("0")
        purchase_credit_notes = Decimal("0")

        # Per-DTE-type breakdowns
        sales_taxed_by_dte: dict[str, dict] = {}
        sales_exempt_by_dte: dict[str, dict] = {}
        purchases_taxed_by_dte: dict[str, dict] = {}
        purchases_exempt_by_dte: dict[str, dict] = {}

        def _accumulate(
            store: dict[str, dict], dte_type: str, dte_type_display: str, total_net: Decimal
        ) -> None:
            if dte_type not in store:
                store[dte_type] = {
                    "dte_type": dte_type,
                    "dte_type_display": dte_type_display,
                    "total": Decimal("0"),
                    "count": 0,
                }
            store[dte_type]["total"] += total_net
            store[dte_type]["count"] += 1

        # Aggregate in SQL by (direction, dte_type): one row per combination instead of
        # loading every invoice of the month. Same branches as before; exempt = the
        # exempt DTE types (Invoice.is_tax_exempt is derived from dte_type).
        exempt_types = {Invoice.DTEType.FACTURA_EXENTA, Invoice.DTEType.BOLETA_EXENTA}
        buckets = (
            invoices.annotate(direction=fiscal_direction_expression())
            .values("direction", "dte_type")
            .annotate(total=Sum("total_net"), count=Count("id"))
            .order_by("direction", "dte_type")
        )

        for row in buckets:
            dte_type = row["dte_type"]
            is_sale = row["direction"] == "sale"
            is_exempt = dte_type in exempt_types
            total_net = row["total"] or Decimal("0")
            count = row["count"]
            dte_display = str(Invoice(dte_type=dte_type).get_dte_type_display())

            def _add(
                store: dict[str, dict], dte_type: str, dte_display: str, total_net, count
            ) -> None:
                if dte_type not in store:
                    store[dte_type] = {
                        "dte_type": dte_type,
                        "dte_type_display": dte_display,
                        "total": Decimal("0"),
                        "count": 0,
                    }
                store[dte_type]["total"] += total_net
                store[dte_type]["count"] += count

            if is_sale:
                if dte_type == Invoice.DTEType.NOTA_CREDITO:
                    if not is_exempt:
                        credit_notes_taxed += total_net
                elif dte_type == Invoice.DTEType.NOTA_DEBITO:
                    if not is_exempt:
                        debit_notes_taxed += total_net
                elif is_exempt:
                    sales_exempt += total_net
                    _add(sales_exempt_by_dte, dte_type, dte_display, total_net, count)
                else:
                    sales_taxed += total_net
                    _add(sales_taxed_by_dte, dte_type, dte_display, total_net, count)
            else:
                if dte_type == Invoice.DTEType.NOTA_CREDITO:
                    if not is_exempt:
                        purchase_credit_notes += total_net
                elif dte_type == Invoice.DTEType.NOTA_DEBITO:
                    if not is_exempt:
                        purchase_debit_notes += total_net
                elif dte_type in [Invoice.DTEType.BOLETA, Invoice.DTEType.BOLETA_EXENTA]:
                    # Boletas do not generate VAT credit for purchases
                    pass
                elif is_exempt:
                    purchases_exempt += total_net
                    _add(purchases_exempt_by_dte, dte_type, dte_display, total_net, count)
                else:
                    purchases_taxed += total_net
                    _add(purchases_taxed_by_dte, dte_type, dte_display, total_net, count)

        # Calculate net amounts
        net_taxed_sales = sales_taxed + debit_notes_taxed - credit_notes_taxed
        net_taxed_purchases = purchases_taxed + purchase_debit_notes - purchase_credit_notes

        # Get accounting settings for VAT rate and carryforward account
        from accounting.models import AccountingSettings
        from accounting.utils import get_default_vat_rate

        settings = AccountingSettings.get_solo()
        tax_rate = get_default_vat_rate()

        # Calculate VAT
        vat_debit = (net_taxed_sales * tax_rate / Decimal("100")).quantize(
            Decimal("1"), rounding="ROUND_HALF_UP"
        )
        vat_credit = (net_taxed_purchases * tax_rate / Decimal("100")).quantize(
            Decimal("1"), rounding="ROUND_HALF_UP"
        )

        # Get Remanente (Carryforward) from Accounting Account Balance
        vat_credit_carryforward = Decimal("0")
        if settings and settings.vat_carryforward_account:
            # Balance up to (but not including) start_date
            carryforward_items = JournalItem.objects.filter(
                account=settings.vat_carryforward_account,
                entry__status=JournalEntry.State.POSTED,
                entry__date__lt=start_date,
            )
            totals = carryforward_items.aggregate(debit=Sum("debit"), credit=Sum("credit"))
            total_debit = totals["debit"] or Decimal("0")
            total_credit = totals["credit"] or Decimal("0")
            # Remanente is an asset, so Debit - Credit
            vat_credit_carryforward = total_debit - total_credit

        from .fiscal_match.summary import fiscal_mismatch_counts

        # Detect Draft Documents (Advisory)
        draft_invoices = Invoice.objects.filter(
            date__gte=start_date, date__lt=end_date, status=Invoice.Status.DRAFT
        )

        draft_entries = JournalEntry.objects.filter(
            date__gte=start_date, date__lt=end_date, status=JournalEntry.State.DRAFT
        )

        return {
            "sales_taxed": sales_taxed,
            "sales_exempt": sales_exempt,
            "debit_notes_taxed": debit_notes_taxed,
            "credit_notes_taxed": credit_notes_taxed,
            "purchases_taxed": purchases_taxed,
            "purchases_exempt": purchases_exempt,
            "purchase_debit_notes": purchase_debit_notes,
            "purchase_credit_notes": purchase_credit_notes,
            "sales_taxed_by_dte": [v for v in sales_taxed_by_dte.values()],
            "sales_exempt_by_dte": [v for v in sales_exempt_by_dte.values()],
            "purchases_taxed_by_dte": [v for v in purchases_taxed_by_dte.values()],
            "purchases_exempt_by_dte": [v for v in purchases_exempt_by_dte.values()],
            "net_taxed_sales": net_taxed_sales,
            "net_taxed_purchases": net_taxed_purchases,
            "vat_debit": vat_debit,
            "vat_credit": vat_credit,
            "vat_credit_carryforward": vat_credit_carryforward,
            "tax_rate": tax_rate,
            "fiscal_mismatches": fiscal_mismatch_counts(year, month),
            "drafts_summary": {
                "invoices": [
                    {
                        "id": inv.id,
                        "display_id": inv.display_id,
                        "total": float(inv.total),
                        "date": inv.date.isoformat(),
                        "type": "sale" if inv.sale_order_id else "purchase",
                    }
                    for inv in draft_invoices
                ],
                "entries": [
                    {
                        "id": entry.id,
                        "display_id": entry.number,
                        "description": entry.description,
                        "date": entry.date.isoformat(),
                    }
                    for entry in draft_entries
                ],
            },
        }

    @staticmethod
    @transaction.atomic
    def create_or_update_declaration(
        year: int, month: int, manual_fields: dict = None
    ) -> F29Declaration:
        """
        Create or update F29 declaration for a period.

        Args:
            year: Year of the period
            month: Month of the period (1-12)
            manual_fields: Dict with manual fields (ppm_amount, withholding_tax, etc.)

        Returns:
            F29Declaration instance
        """
        # Get or create tax period
        tax_period, _ = TaxPeriod.objects.get_or_create(year=year, month=month)

        # Calculate automatic values
        calc_data = F29CalculationService.calculate_f29_for_period(year, month)

        # Prepare fields for declaration
        declaration_data = {
            "tax_period": tax_period,
            "sales_taxed": calc_data["sales_taxed"],
            "sales_exempt": calc_data["sales_exempt"],
            "debit_notes_taxed": calc_data["debit_notes_taxed"],
            "credit_notes_taxed": calc_data["credit_notes_taxed"],
            "purchases_taxed": calc_data["purchases_taxed"],
            "purchases_exempt": calc_data["purchases_exempt"],
            "purchase_debit_notes": calc_data["purchase_debit_notes"],
            "purchase_credit_notes": calc_data["purchase_credit_notes"],
        }

        # Apply manual fields if provided
        if manual_fields:
            for field in [
                "ppm_amount",
                "withholding_tax",
                "vat_credit_carryforward",
                "vat_correction_amount",
                "second_category_tax",
                "tax_rate",
                "notes",
                "loan_retention",
                "ila_tax",
                "vat_withholding",
            ]:
                if field in manual_fields:
                    declaration_data[field] = manual_fields[field]

        # Auto-populate carryforward from previous period if not provided
        if "vat_credit_carryforward" not in (manual_fields or {}):
            prev_month = month - 1 if month > 1 else 12
            prev_year = year if month > 1 else year - 1

            try:
                prev_declaration = F29Declaration.objects.get(
                    tax_period__year=prev_year, tax_period__month=prev_month
                )
                declaration_data["vat_credit_carryforward"] = prev_declaration.vat_credit_balance
            except F29Declaration.DoesNotExist:
                pass

        _check_non_negative_amounts(declaration_data)

        existing = F29Declaration.objects.filter(tax_period=tax_period).first()
        if existing is not None:
            assert_editable(existing, changed_fields(existing, declaration_data))

        declaration, _ = F29Declaration.objects.update_or_create(
            tax_period=tax_period, defaults=declaration_data
        )

        # Auto-complete recurrent task if exists
        WorkflowService.complete_periodic_task(WorkflowService.F29_CREATE, year, month)

        return declaration

    @staticmethod
    @transaction.atomic
    def register_declaration(
        declaration_id: int,
        folio_number: str = "",
        declaration_date: date = None,
        notes: str | None = None,
    ) -> F29Declaration:
        """
        Officially register an F29 declaration and create accounting entry.

        Creates journal entry with:
        - Debit: IVA Débito Fiscal (closing)
        - Credit: IVA Crédito Fiscal (closing)
        - Debit/Credit: IVA por Pagar or IVA Remanente (result)
        """
        declaration = F29Declaration.objects.get(id=declaration_id)

        if declaration.is_registered:
            raise ValidationError("Esta declaración ya fue registrada.")

        _check_non_negative_amounts(
            {name: getattr(declaration, name) for name in _F29_NON_NEGATIVE_FIELDS}
        )

        ensure_no_draft_invoices(
            declaration.tax_period.year, declaration.tax_period.month, "registrar el F29"
        )

        # Accountant requirement: The tax clearing entry MUST be dated on the last day of the month
        # (accrual/devengo) to correctly zero out the accounts for the period, regardless
        # of when the declaration is filed (payment/declaration_date).
        import calendar

        last_day = calendar.monthrange(declaration.tax_period.year, declaration.tax_period.month)[1]
        accrual_date = date(declaration.tax_period.year, declaration.tax_period.month, last_day)

        # We store the provided declaration_date (filed date) in the model,
        # but the transaction is recorded at accrual_date.
        if not declaration_date:
            declaration_date = accrual_date

        # Get accounting settings
        settings = AccountingSettings.get_solo()
        if not settings:
            raise ValidationError("No se encontró configuración contable.")

        # Validate required accounts
        if not settings.default_tax_payable_account:
            raise ValidationError("Falta configurar cuenta de IVA Débito Fiscal (Pasivo).")

        if not settings.default_tax_receivable_account:
            raise ValidationError("Falta configurar cuenta de IVA Crédito Fiscal (Activo).")

        if not settings.vat_payable_account:
            raise ValidationError(
                "Falta configurar cuenta de IVA por Pagar (F29) en configuración contable."
            )

        from core.prefix_registry import EntityPrefix

        doc_ref = (
            f"{EntityPrefix.F29_DECLARATION}-{folio_number}"
            if folio_number
            else str(EntityPrefix.F29_DECLARATION)
        )
        period_label = f"{declaration.tax_period.get_month_display()} {declaration.tax_period.year}"

        items = []

        # Debit: Close IVA Débito Fiscal (sales tax collected)
        # Con más notas de crédito que ventas el IVA es negativo y se cierra por el lado contrario.
        if declaration.vat_debit != 0:
            items.append(
                {
                    "account": settings.default_tax_payable_account,
                    "debit": max(declaration.vat_debit, Decimal("0")),
                    "credit": max(-declaration.vat_debit, Decimal("0")),
                    "label": GlosaBuilder.item(Roles.CIERRE_IVA, "Debito", doc_ref),
                }
            )

        # Credit: Close IVA Crédito Fiscal (purchase tax paid)
        if declaration.vat_credit != 0:
            items.append(
                {
                    "account": settings.default_tax_receivable_account,
                    "debit": max(-declaration.vat_credit, Decimal("0")),
                    "credit": max(declaration.vat_credit, Decimal("0")),
                    "label": GlosaBuilder.item(Roles.CIERRE_IVA, "Credito", doc_ref),
                }
            )

        # Register result FOR VAT ONLY
        if declaration.vat_to_pay > 0:
            items.append(
                {
                    "account": settings.vat_payable_account,
                    "debit": Decimal("0"),
                    "credit": declaration.vat_to_pay,
                    "label": GlosaBuilder.item(Roles.IVA_PAGAR, period_label, doc_ref),
                }
            )
        elif declaration.vat_credit_balance > 0:
            if not settings.vat_carryforward_account:
                raise ValidationError(
                    "Falta configurar cuenta de IVA Remanente (Remanente del mes) en configuración contable."
                )
            items.append(
                {
                    "account": settings.vat_carryforward_account,
                    "debit": declaration.vat_credit_balance,
                    "credit": Decimal("0"),
                    "label": GlosaBuilder.item(Roles.IVA_REMANENTE, period_label, doc_ref),
                }
            )

        # --- Other Taxes & Credits ---

        # 1. Update/Increase Asset via Monetary Correction
        if declaration.vat_correction_amount > 0:
            if not settings.correction_income_account:
                raise ValidationError(
                    "Falta configurar cuenta de Ingreso por Corrección Monetaria (Ajuste Art. 31)."
                )
            items.append(
                {
                    "account": settings.vat_carryforward_account,
                    "debit": declaration.vat_correction_amount,
                    "credit": Decimal("0"),
                    "label": GlosaBuilder.item(Roles.IVA_REMANENTE, "Reajuste Art.31", doc_ref),
                }
            )
            items.append(
                {
                    "account": settings.correction_income_account,
                    "debit": Decimal("0"),
                    "credit": declaration.vat_correction_amount,
                    "label": GlosaBuilder.item(Roles.INGRESO, "Correccion Monetaria", doc_ref),
                }
            )

        # 2. Consume Asset (Carryforward + Correction)
        total_remanente_to_use = (
            declaration.vat_credit_carryforward + declaration.vat_correction_amount
        )
        if total_remanente_to_use > 0:
            if not settings.vat_carryforward_account:
                raise ValidationError(
                    "Falta configurar cuenta de IVA Remanente (Para uso de crédito anterior)."
                )
            items.append(
                {
                    "account": settings.vat_carryforward_account,
                    "debit": Decimal("0"),
                    "credit": total_remanente_to_use,
                    "label": GlosaBuilder.item(
                        Roles.IVA_REMANENTE, "Uso nominal+reajuste", doc_ref
                    ),
                }
            )

        # 3. Close Other Tax Liabilities
        if declaration.withholding_tax > 0:
            if not settings.withholding_tax_account:
                raise ValidationError("Falta configurar cuenta de Retenciones de Impuestos.")
            items.append(
                {
                    "account": settings.withholding_tax_account,
                    "debit": declaration.withholding_tax,
                    "credit": Decimal("0"),
                    "label": GlosaBuilder.item(Roles.CIERRE_RETENCIONES, "Honorarios", doc_ref),
                }
            )

        if declaration.second_category_tax > 0:
            if not settings.second_category_tax_account:
                raise ValidationError("Falta configurar cuenta de Impuesto Único 2da Categoría.")
            items.append(
                {
                    "account": settings.second_category_tax_account,
                    "debit": declaration.second_category_tax,
                    "credit": Decimal("0"),
                    "label": GlosaBuilder.item(Roles.CIERRE_RETENCIONES, "2da Categoria", doc_ref),
                }
            )

        if declaration.loan_retention > 0:
            if not settings.loan_retention_account:
                raise ValidationError("Falta configurar cuenta de Retención Préstamo Solidario.")
            items.append(
                {
                    "account": settings.loan_retention_account,
                    "debit": declaration.loan_retention,
                    "credit": Decimal("0"),
                    "label": GlosaBuilder.item(
                        Roles.CIERRE_RETENCIONES, "Prestamo Solidario", doc_ref
                    ),
                }
            )

        if declaration.ila_tax > 0:
            if not settings.ila_tax_account:
                raise ValidationError("Falta configurar cuenta de Impuesto ILA por Pagar.")
            items.append(
                {
                    "account": settings.ila_tax_account,
                    "debit": declaration.ila_tax,
                    "credit": Decimal("0"),
                    "label": GlosaBuilder.item(Roles.CIERRE_RETENCIONES, "ILA", doc_ref),
                }
            )

        if declaration.vat_withholding > 0:
            if not settings.vat_withholding_account:
                raise ValidationError("Falta configurar cuenta de Retención IVA por Pagar.")
            items.append(
                {
                    "account": settings.vat_withholding_account,
                    "debit": declaration.vat_withholding,
                    "credit": Decimal("0"),
                    "label": GlosaBuilder.item(
                        Roles.CIERRE_RETENCIONES, "IVA Cambio Sujeto", doc_ref
                    ),
                }
            )

        # 4. Clear Other Credits
        if declaration.ppm_amount > 0:
            if not settings.ppm_account:
                raise ValidationError("Falta configurar cuenta de PPM por Recuperar.")
            items.append(
                {
                    "account": settings.ppm_account,
                    "debit": declaration.ppm_amount,
                    "credit": Decimal("0"),
                    "label": GlosaBuilder.item(Roles.PROVISION_PPM, period_label, doc_ref),
                }
            )

        total_due = declaration.total_amount_due
        if total_due > 0 and not (
            declaration.vat_to_pay > 0 and total_due == declaration.vat_to_pay
        ):
            non_vat_due = (
                declaration.withholding_tax
                + declaration.second_category_tax
                + declaration.loan_retention
                + declaration.ila_tax
                + declaration.vat_withholding
                + declaration.ppm_amount
            )
            items.append(
                {
                    "account": settings.vat_payable_account,
                    "debit": Decimal("0"),
                    "credit": non_vat_due,
                    "label": GlosaBuilder.item(Roles.IVA_PAGAR, "Otras obligaciones F29", doc_ref),
                }
            )

        # Sin montos no hay asiento: la declaración queda registrada sin movimiento (ADR-0178).
        journal_entry = None
        if items:
            journal_entry = JournalEntry.objects.create(
                date=accrual_date,
                description=GlosaBuilder.build(
                    GlosaBuilder.CIERRE_F29,
                    "F29",
                    "",
                    declaration.total_amount_due,
                    extra=[period_label],
                ),
                reference=f"{EntityPrefix.F29_DECLARATION}-{folio_number}" if folio_number else "",
            )

            for item_data in items:
                JournalItem.objects.create(entry=journal_entry, **item_data)

            JournalEntryService.post_entry(journal_entry)

        declaration.declaration_date = declaration_date
        declaration.folio_number = folio_number
        declaration.journal_entry = journal_entry
        declaration.no_movement = journal_entry is None
        if notes is not None:
            declaration.notes = notes
        declaration.save()

        return declaration


class TaxPeriodService:
    """
    Service for managing tax periods and their lifecycle.
    """

    @staticmethod
    def get_or_create_period(year: int, month: int) -> TaxPeriod:
        """Get or create a tax period."""
        period, created = TaxPeriod.objects.get_or_create(year=year, month=month)

        # Ensure it is linked to AccountingPeriod if exists
        from .models import AccountingPeriod

        try:
            acc_period = AccountingPeriod.objects.get(year=year, month=month)
            if not acc_period.tax_period:
                acc_period.tax_period = period
                acc_period.save()
        except AccountingPeriod.DoesNotExist:
            pass

        return period

    @staticmethod
    def is_period_closed(document_date) -> bool:
        """Verifica si la fecha cae dentro de un período tributario cerrado."""
        return _check_period_closed(TaxPeriod, document_date)

    @staticmethod
    def parse_and_check_closed(date_str):
        """Parsea una fecha ISO y verifica si su período tributario está cerrado."""
        return _parse_and_check_period_closed(TaxPeriod, date_str)

    @staticmethod
    def validate_can_close(user):
        if not user.has_perm("tax.can_close_tax_period"):
            raise ValidationError("No tiene permisos para cerrar períodos tributarios.")

    @staticmethod
    def validate_can_reopen(user):
        if not user.has_perm("tax.can_reopen_tax_period"):
            raise ValidationError("No tiene permisos para reabrir períodos tributarios.")

    @staticmethod
    @transaction.atomic
    def close_period(year: int, month: int, user) -> TaxPeriod:
        """
        Close a tax period after validations.

        Validations:
        - User must have can_close_tax_period permission
        - Must have a registered F29 declaration
        - Must not be already closed
        """
        TaxPeriodService.validate_can_close(user)

        period = TaxPeriod.objects.get(year=year, month=month)

        if period.status == TaxPeriod.Status.CLOSED:
            raise ValidationError("El período ya está cerrado.")

        # Validate that declaration exists and is registered
        try:
            declaration = F29Declaration.objects.get(tax_period=period)
            if not declaration.is_registered:
                raise ValidationError(
                    "Debe registrar la declaración F29 antes de cerrar el período."
                )
        except F29Declaration.DoesNotExist as err:
            raise ValidationError(
                "Debe crear y registrar una declaración F29 antes de cerrar el período."
            ) from err

        # Validate payment if amount due
        if declaration.total_amount_due > 0:
            total_paid = sum(
                p.amount for p in declaration.payments.all() if p.status == F29Payment.Status.POSTED
            )
            if total_paid < declaration.total_amount_due:
                pending = declaration.total_amount_due - total_paid
                raise ValidationError(
                    f"Debe registrar el pago del F29 antes de cerrar el período. "
                    f"Saldo pendiente: ${pending:,.0f}"
                )

        # Close the period
        period.status = TaxPeriod.Status.CLOSED
        period.closed_at = timezone.now()
        period.closed_by = user
        period.save()

        # Signal will handle marking invoices as closed

        return period

    @staticmethod
    @transaction.atomic
    def reopen_period(year: int, month: int, user, reason="", ip_address=None) -> TaxPeriod:
        """
        Reopen a closed tax period.

        Validations:
        - User must have can_reopen_tax_period permission
        - Period must be currently closed
        - Accounting period must not be closed (symmetry)

        Audit: creates a PeriodReopenLog entry.
        """
        from core.models import PeriodReopenLog

        from .models import AccountingPeriod

        TaxPeriodService.validate_can_reopen(user)

        period = TaxPeriod.objects.get(year=year, month=month)

        if period.status != TaxPeriod.Status.CLOSED:
            raise ValidationError("El período no está cerrado.")

        # Symmetry: cannot reopen tax period if accounting period is closed
        try:
            acc_period = AccountingPeriod.objects.get(year=year, month=month)
            if acc_period.status == AccountingPeriod.Status.CLOSED:
                raise ValidationError(
                    "No se puede reabrir el período tributario porque "
                    "el período contable está cerrado. Primero debe reabrir el período contable."
                )
        except AccountingPeriod.DoesNotExist:
            pass

        status_before = period.status

        # Reopen the period
        period.status = TaxPeriod.Status.OPEN
        period.closed_at = None
        period.closed_by = None
        period.save()

        # Audit trail
        PeriodReopenLog.objects.create(
            user=user,
            period_type=PeriodReopenLog.PeriodType.TAX,
            year=year,
            month=month,
            period_id=period.pk,
            reason=reason,
            status_before=status_before,
            status_after=period.status,
            ip_address=ip_address,
        )

        # Signal will handle unmarking invoices

        return period

    @staticmethod
    def get_period_status(year: int, month: int) -> dict:
        """
        Get status and checklist for a tax period.

        Returns:
            dict with status info and checklist items
        """
        try:
            period = TaxPeriod.objects.get(year=year, month=month)
        except TaxPeriod.DoesNotExist:
            period = None

        # Get declaration if exists
        declaration = None
        if period:
            try:
                declaration = F29Declaration.objects.get(tax_period=period)
            except F29Declaration.DoesNotExist:
                pass

        # Detect Draft Invoices for this period
        start_date = date(year, month, 1)
        if month == 12:
            end_date = date(year + 1, 1, 1)
        else:
            end_date = date(year, month + 1, 1)

        draft_invoices_count = Invoice.objects.filter(
            date__gte=start_date, date__lt=end_date, status=Invoice.Status.DRAFT
        ).count()

        # Build checklist
        checklist = {
            "has_declaration": declaration is not None,
            "declaration_registered": declaration.is_registered if declaration else False,
            "has_payment": False,
            "period_status": period.status if period else "NOT_CREATED",
            "draft_invoices_count": draft_invoices_count,
        }

        # Check if taxes are paid (if owed)
        if declaration and declaration.vat_to_pay > 0:
            total_paid = sum(
                p.amount for p in declaration.payments.all() if p.status == F29Payment.Status.POSTED
            )
            checklist["has_payment"] = total_paid >= declaration.vat_to_pay
        else:
            checklist["has_payment"] = True  # No payment needed

        return checklist


class F29PaymentService:
    """
    Service for managing F29 tax payments.
    """

    @staticmethod
    @transaction.atomic
    def annul_payment(payment, *, reason: str, user=None):
        """Anula un pago F29: reversa su movimiento de tesorería y lo deja CANCELLED."""
        from core.services.document import lock_document
        from treasury.services import TreasuryService

        lock_document(payment)
        if payment.status == F29Payment.Status.CANCELLED:
            return payment
        movement = getattr(payment.journal_entry, "treasury_movement", None)
        if movement is None:
            raise ValidationError(
                "El pago no tiene un movimiento de tesorería asociado "
                "(registrado antes de la corrección de asientos F29); anúlelo manualmente."
            )
        TreasuryService.annul_movement(movement, user=user, reason=reason, from_owner=True)
        payment.status = F29Payment.Status.CANCELLED
        payment.save(update_fields=["status"])
        return payment

    @staticmethod
    @transaction.atomic
    def register_payment(declaration_id: int, payment_data: dict, user=None):
        """
        Register a tax payment.

        Args:
            declaration_id: ID of F29 declaration
            payment_data: Dict with payment_date, amount, payment_method,
                         treasury_account_id, reference, notes

        Returns:
            F29Payment instance
        """
        from treasury.models import TreasuryAccount, TreasuryMovement
        from treasury.services import TreasuryService

        declaration = F29Declaration.objects.get(id=declaration_id)

        if not declaration.is_registered:
            raise ValidationError("La declaración debe estar registrada antes de registrar pagos.")

        if declaration.total_amount_due <= 0:
            raise ValidationError("Esta declaración no tiene monto a pagar.")

        # Get accounting settings
        settings = AccountingSettings.get_solo()
        if not settings or not settings.vat_payable_account:
            raise ValidationError("Falta configurar cuenta IVA por Pagar.")

        # Handle treasury_account - prioritize treasury_account_id from payload, then use treasury_account object
        # This handles cases where serializer passes the ID instead of the full instance
        treasury_account_id = payment_data.get("treasury_account_id") or payment_data.get(
            "treasury_account"
        )

        if isinstance(treasury_account_id, TreasuryAccount):
            treasury_account = treasury_account_id
        elif treasury_account_id:
            try:
                treasury_account = TreasuryAccount.objects.get(id=treasury_account_id)
            except (ValueError, TypeError, TreasuryAccount.DoesNotExist) as err:
                raise ValidationError(
                    f"Cuenta de tesorería inválida: {treasury_account_id}"
                ) from err
        else:
            raise ValidationError(
                "Se requiere una cuenta de tesorería (treasury_account o treasury_account_id)"
            )

        # Create payment record
        payment = F29Payment.objects.create(
            declaration=declaration,
            payment_date=payment_data.get("payment_date", timezone.localdate()),
            amount=payment_data["amount"],
            payment_method=payment_data.get("payment_method", F29Payment.PaymentMethod.TRANSFER),
            reference=payment_data.get("reference", ""),
            treasury_account=treasury_account,
            notes=payment_data.get("notes", ""),
        )

        period_label = f"{declaration.tax_period.get_month_display()} {declaration.tax_period.year}"
        movement = TreasuryService.create_movement(
            from_account=treasury_account,
            movement_type=TreasuryMovement.Type.OUTBOUND,
            amount=payment.amount,
            date=payment.payment_date,
            notes=f"Pago F29 {period_label}",
            reference=payment.reference or f"F29 {period_label}",
            counterpart_account=settings.vat_payable_account,
            created_by=user,
        )
        payment.journal_entry = movement.journal_entry
        payment.save(update_fields=["journal_entry"])

        # Auto-complete recurrent task if exists
        # Note: We use the period of the declaration
        WorkflowService.complete_periodic_task(
            WorkflowService.F29_PAY, declaration.tax_period.year, declaration.tax_period.month
        )

        return payment


class AccountingPeriodService:
    """
    Service for managing accounting periods and their lifecycle.
    """

    @staticmethod
    def get_or_create_period(year: int, month: int):
        """Get or create an accounting period."""
        from .models import AccountingPeriod

        period, _ = AccountingPeriod.objects.get_or_create(year=year, month=month)
        return period

    @staticmethod
    def is_period_closed(document_date) -> bool:
        """Verifica si la fecha cae dentro de un período contable cerrado."""
        return _check_period_closed(AccountingPeriod, document_date)

    @staticmethod
    def parse_and_check_closed(date_str):
        """Parsea una fecha ISO y verifica si su período contable está cerrado."""
        return _parse_and_check_period_closed(AccountingPeriod, date_str)

    @staticmethod
    def validate_can_close(user):
        if not user.has_perm("tax.can_close_accounting_period"):
            raise ValidationError("No tiene permisos para cerrar periodos contables.")

    @staticmethod
    def validate_can_reopen(user):
        if not user.has_perm("tax.can_reopen_accounting_period"):
            raise ValidationError("No tiene permisos para reabrir periodos contables.")

    @staticmethod
    @transaction.atomic
    def close_period(year: int, month: int, user):
        """
        Close an accounting period after validations.

        Validations:
        - All journal entries must be posted (no drafts)
        - Must not be already closed

        Returns:
            AccountingPeriod instance
        """
        from accounting.models import JournalEntry

        from .models import AccountingPeriod

        period = AccountingPeriod.objects.get(year=year, month=month)

        if period.status == AccountingPeriod.Status.CLOSED:
            raise ValidationError("El período contable ya está cerrado.")

        # Validate no draft entries in this period
        draft_count = period.journal_entries.filter(status=JournalEntry.State.DRAFT).count()

        if draft_count > 0:
            raise ValidationError(
                f"Hay {draft_count} asientos en borrador. "
                "Todos los asientos deben estar publicados antes de cerrar el periodo."
            )

        ensure_no_draft_invoices(year, month, "cerrar el periodo contable")

        # Accountant requirement: Tax cycle MUST be finalized first
        # ensure all VAT journal entries are recorded.
        try:
            tax_period = TaxPeriod.objects.get(year=year, month=month)
            if tax_period.status != TaxPeriod.Status.CLOSED:
                raise ValidationError(
                    f"No se puede cerrar el periodo contable {month}/{year} "
                    "porque el Ciclo Tributario (F29) no ha sido cerrado. "
                    "Debe registrar el F29 y cerrar el Periodo Tributario primero."
                )
        except TaxPeriod.DoesNotExist as err:
            raise ValidationError(
                f"No se ha inicializado el Periodo Tributario para {month}/{year}. "
                "Debe realizar el proceso de F29 primero."
            ) from err

        # Close the period
        period.status = AccountingPeriod.Status.CLOSED
        period.closed_at = timezone.now()
        period.closed_by = user
        period.save()

        # Auto-complete recurrent task if exists
        WorkflowService.complete_periodic_task(WorkflowService.PERIOD_CLOSE, year, month)

        # Signal will handle marking entries as closed

        return period

    @staticmethod
    @transaction.atomic
    def reopen_period(year: int, month: int, user, reason="", ip_address=None):
        """
        Reopen a closed accounting period.

        This should be restricted to users with special permissions.
        Cannot reopen if the corresponding tax period is closed.

        Audit: creates a PeriodReopenLog entry.

        Returns:
            AccountingPeriod instance
        """
        from core.models import PeriodReopenLog

        from .models import AccountingPeriod, TaxPeriod

        period = AccountingPeriod.objects.get(year=year, month=month)

        if period.status != AccountingPeriod.Status.CLOSED:
            raise ValidationError("El período contable no está cerrado.")

        # Check if tax period is closed
        try:
            tax_period = TaxPeriod.objects.get(year=year, month=month)
            if tax_period.status == TaxPeriod.Status.CLOSED:
                raise ValidationError(
                    "No se puede reabrir el periodo contable porque "
                    "el periodo tributario está cerrado. Primero debe reabrir el periodo tributario."
                )
        except TaxPeriod.DoesNotExist:
            # No tax period exists, safe to reopen
            pass

        status_before = period.status

        # Reopen the period
        period.status = AccountingPeriod.Status.OPEN
        period.closed_at = None
        period.closed_by = None
        period.save()

        # Audit trail
        PeriodReopenLog.objects.create(
            user=user,
            period_type=PeriodReopenLog.PeriodType.ACCOUNTING,
            year=year,
            month=month,
            period_id=period.pk,
            reason=reason,
            status_before=status_before,
            status_after=period.status,
            ip_address=ip_address,
        )

        # Signal will handle unmarking entries

        return period

    @staticmethod
    def get_period_status(year: int, month: int) -> dict:
        """
        Get status and checklist for an accounting period.

        Returns:
            dict with status info and checklist items
        """
        from accounting.models import JournalEntry

        from .models import AccountingPeriod

        try:
            period = AccountingPeriod.objects.get(year=year, month=month)
        except AccountingPeriod.DoesNotExist:
            period = None

        # Get tax period status for dependency check
        from .models import TaxPeriod

        tax_closed = False
        tax_period_id = None
        try:
            tax_period = TaxPeriod.objects.get(year=year, month=month)
            tax_closed = tax_period.status == TaxPeriod.Status.CLOSED
            tax_period_id = tax_period.pk
        except TaxPeriod.DoesNotExist:
            pass

        # Detect Drafts by date range (captures extra documents correctly)
        from datetime import date

        from billing.models import Invoice

        start_date = date(year, month, 1)
        if month == 12:
            end_date = date(year + 1, 1, 1)
        else:
            end_date = date(year, month + 1, 1)

        draft_entries_count = JournalEntry.objects.filter(
            date__gte=start_date, date__lt=end_date, status=JournalEntry.State.DRAFT
        ).count()

        draft_invoices_count = Invoice.objects.filter(
            date__gte=start_date, date__lt=end_date, status=Invoice.Status.DRAFT
        ).count()

        # Payroll check
        from hr.models import Payroll

        payroll_count = Payroll.objects.filter(period_year=year, period_month=month).count()
        payroll_posted_count = Payroll.objects.filter(
            period_year=year, period_month=month, status=Payroll.Status.POSTED
        ).count()

        # Bank reconciliation check (CONFIRMED bank statements for the date range)
        from treasury.models import BankStatement

        reconciliation_count = BankStatement.objects.filter(
            statement_date__gte=start_date,
            statement_date__lt=end_date,
        ).count()
        reconciliation_confirmed_count = BankStatement.objects.filter(
            statement_date__gte=start_date,
            statement_date__lt=end_date,
            status=BankStatement.Status.CONFIRMED,
        ).count()

        # Pending documents (max `cap` per category, oldest first)
        cap = 50

        def _item(pk, label, amount, doc_date):
            return {
                "id": pk,
                "label": label,
                "amount": str(amount) if amount is not None else None,
                "date": doc_date.isoformat() if doc_date else None,
            }

        draft_entries = [
            _item(e.pk, f"{e.display_id} {e.description}".strip(), None, e.date)
            for e in JournalEntry.objects.filter(
                date__gte=start_date, date__lt=end_date, status=JournalEntry.State.DRAFT
            ).order_by("date", "id")[:cap]
        ]
        draft_invoices = [
            _item(i.pk, f"{i.get_dte_type_display()} {i.number}".strip(), i.total, i.date)
            for i in Invoice.objects.filter(
                date__gte=start_date, date__lt=end_date, status=Invoice.Status.DRAFT
            )
            .only("id", "dte_type", "number", "total", "date")
            .order_by("date", "id")[:cap]
        ]
        unposted_payrolls = [
            _item(
                p.pk,
                f"{p.employee.contact.name if p.employee.contact else p.employee.code} "
                f"{p.period_month:02d}/{p.period_year}",
                None,  # sin monto: el endpoint no valida permiso de nómina
                date(p.period_year, p.period_month, 1),
            )
            for p in Payroll.objects.filter(period_year=year, period_month=month)
            .exclude(status=Payroll.Status.POSTED)
            .select_related("employee__contact")
            .order_by("id")[:cap]
        ]
        unconfirmed_statements = [
            _item(
                b.pk,
                f"{b.treasury_account.name} {b.statement_date.isoformat()}",
                None,  # sin monto: el endpoint no valida permiso de banco
                b.statement_date,
            )
            for b in BankStatement.objects.filter(
                statement_date__gte=start_date, statement_date__lt=end_date
            )
            .exclude(status=BankStatement.Status.CONFIRMED)
            .select_related("treasury_account")
            .order_by("statement_date", "id")[:cap]
        ]

        from .fiscal_match.summary import fiscal_mismatch_counts

        # Build checklist
        checklist = {
            "tax_period_id": tax_period_id,
            "draft_entries": draft_entries,
            "draft_invoices": draft_invoices,
            "unposted_payrolls": unposted_payrolls,
            "unconfirmed_statements": unconfirmed_statements,
            "fiscal_mismatches": fiscal_mismatch_counts(year, month),
            "period_exists": period is not None,
            "period_status": period.status if period else "NOT_CREATED",
            "tax_period_closed": tax_closed,
            "draft_entries_count": draft_entries_count,
            "draft_invoices_count": draft_invoices_count,
            "payroll_count": payroll_count,
            "payroll_posted_count": payroll_posted_count,
            "reconciliation_count": reconciliation_count,
            "reconciliation_confirmed_count": reconciliation_confirmed_count,
            "is_fully_closable": tax_closed
            and draft_entries_count == 0
            and draft_invoices_count == 0,
        }

        return checklist


def validate_period_open(document_date, action: str = "modificar"):
    """
    Guard compartido para cancel/annul (deletion-policy): bloquea la operación
    si la fecha cae en un período tributario (F29) o contable cerrado.
    """
    if TaxPeriodService.is_period_closed(document_date):
        raise ValidationError(
            f"No se puede {action}: el período tributario (F29) de la fecha "
            f"{document_date} ya se encuentra cerrado."
        )
    if AccountingPeriodService.is_period_closed(document_date):
        raise ValidationError(
            f"No se puede {action}: el período contable de la fecha "
            f"{document_date} ya se encuentra cerrado."
        )
