from datetime import timedelta
from decimal import Decimal

from django.contrib.auth.models import Permission
from django.db.models import (
    Count,
    DecimalField,
    OuterRef,
    Prefetch,
    Q,
    QuerySet,
    Subquery,
    Sum,
    Value,
)
from django.db.models.functions import Coalesce
from django.utils import timezone

from core.edit_policy import annotate_edit_usage
from core.prefix_registry import EntityPrefix

from .models import (
    Bank,
    BankLoan,
    BankStatement,
    BankStatementLine,
    CardPendingCharge,
    CardPurchaseInstallment,
    Check,
    CreditCardStatement,
    CreditLine,
    LoanInstallment,
    PaymentMethod,
    PaymentTerminalProvider,
    POSSession,
    POSTerminal,
    TerminalSale,
    TerminalSettlement,
    TerminalSyncRun,
    TerminalSyncRunSale,
    TreasuryAccount,
    TreasuryMovement,
)
from .serializers import BankSerializer


def _total_of(queryset: QuerySet, group_by: str, amount: str) -> Coalesce:
    """Correlated SUM of ``amount`` for the outer row (0 when there are no rows)."""
    money = DecimalField(max_digits=20, decimal_places=2)
    total = queryset.order_by().values(group_by).annotate(total=Sum(amount)).values("total")
    return Coalesce(Subquery(total, output_field=money), Value(Decimal("0"), output_field=money))


def annotate_credit_line_usage(queryset: QuerySet[CreditLine]) -> QuerySet[CreditLine]:
    """``CreditLine.used_amount`` precomputed. For read responses only: writes must query it."""
    movements = TreasuryMovement.objects.filter(credit_line=OuterRef("pk"))
    draws = movements.filter(movement_type=TreasuryMovement.Type.CREDIT_LINE_DRAW)
    repays = movements.filter(movement_type=TreasuryMovement.Type.CREDIT_LINE_REPAY)
    return queryset.annotate(
        annotated_used_amount=_total_of(draws, "credit_line", "amount")
        - _total_of(repays, "credit_line", "amount")
    )


def payment_methods_for_read(queryset: QuerySet[PaymentMethod]) -> QuerySet[PaymentMethod]:
    """Everything `PaymentMethodSerializer` reads, at a fixed number of queries."""
    return annotate_edit_usage(
        queryset.select_related(
            "treasury_account",
            "settlement_account",
            "linked_terminal_device__provider__bank_treasury_account",
        )
    )


def pos_terminals_for_read(queryset: QuerySet[POSTerminal]) -> QuerySet[POSTerminal]:
    """Everything `POSTerminalSerializer` reads, nested accounts and methods included."""
    accounts = treasury_accounts_for_read(
        annotate_edit_usage(TreasuryAccount.objects.select_related("bank", "account"))
    )
    return queryset.select_related(
        "default_treasury_account__account", "payment_terminal_device"
    ).prefetch_related(
        Prefetch("allowed_treasury_accounts", queryset=accounts),
        Prefetch(
            "allowed_payment_methods",
            queryset=payment_methods_for_read(PaymentMethod.objects.all()),
        ),
    )


def treasury_accounts_for_read(queryset: QuerySet[TreasuryAccount]) -> QuerySet[TreasuryAccount]:
    """Everything `TreasuryAccountSerializer` reads, at a fixed number of queries. Read responses only."""
    charges = CardPendingCharge.objects.filter(card_account=OuterRef("pk"), is_billed=False)
    installments = CardPurchaseInstallment.objects.filter(
        card_purchase_group__card_account=OuterRef("pk"), is_billed=False
    )
    methods = payment_methods_for_read(PaymentMethod.objects.all())
    return queryset.annotate(
        annotated_unbilled_amount=_total_of(charges, "card_account", "amount")
        + _total_of(installments, "card_purchase_group__card_account", "principal_amount")
    ).prefetch_related(
        Prefetch("payment_methods", queryset=methods),
        Prefetch("credit_line", queryset=annotate_credit_line_usage(CreditLine.objects.all())),
        "terminal_providers__bank_treasury_account",
    )


def terminal_providers_with_usage(
    queryset: QuerySet[PaymentTerminalProvider],
) -> QuerySet[PaymentTerminalProvider]:
    """Anota ``used_this_month``: respuestas del proveedor guardadas desde el día 1 (hora local).

    Un reintento reemplaza las respuestas de la ejecución, así que cuenta el último intento.
    """
    month_start = timezone.localtime().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return queryset.annotate(
        used_this_month=Count(
            "sync_runs__payloads", filter=Q(sync_runs__payloads__created_at__gte=month_start)
        )
    )


class BankSelector:
    @staticmethod
    def get_overview(bank: Bank) -> dict:
        # Cuentas de tesorería del banco
        accounts = (
            TreasuryAccount.objects.filter(bank=bank)
            .select_related("account", "credit_line")
            .order_by("account_type", "name")
        )

        # Balance contable de todas las cuentas en una sola consulta agrupada
        from accounting.models import JournalEntry, JournalItem

        account_ids = [a.account_id for a in accounts if a.account_id]
        balance_map = {}
        if account_ids:
            balance_map = {
                r["account_id"]: (r["d"] or Decimal("0"), r["c"] or Decimal("0"))
                for r in JournalItem.objects.filter(
                    account_id__in=account_ids,
                    entry__status__in=JournalEntry.balance_affecting_statuses(),
                )
                .values("account_id")
                .annotate(d=Sum("debit"), c=Sum("credit"))
            }
        for acc in accounts:
            d, c = balance_map.get(acc.account_id, (Decimal("0"), Decimal("0")))
            if acc.account:
                acc.account.annotated_debit_total = d
                acc.account.annotated_credit_total = c

        accounts_data = []
        for acc in accounts:
            try:
                credit_line_credit_limit = float(acc.credit_line.credit_limit)
            except TreasuryAccount.credit_line.RelatedObjectDoesNotExist:
                credit_line_credit_limit = None

            accounts_data.append(
                {
                    "id": acc.id,
                    "name": acc.name,
                    "code": acc.code,
                    "account_number": acc.account_number,
                    "card_number": acc.card_number,
                    "account_type": acc.account_type,
                    "account_type_display": acc.get_account_type_display(),
                    "current_balance": float(acc.current_balance),
                    "currency": acc.currency,
                    "credit_limit": float(acc.credit_limit) if acc.credit_limit else None,
                    "credit_line_credit_limit": credit_line_credit_limit,
                }
            )

        # Tarjetas de crédito del banco (cuentas CREDIT_CARD)
        card_accounts = accounts.filter(account_type=TreasuryAccount.Type.CREDIT_CARD)

        open_statements = CreditCardStatement.objects.filter(
            card_account__in=card_accounts,
            status__in=[CreditCardStatement.Status.OPEN, CreditCardStatement.Status.OVERDUE],
        ).order_by("due_date")
        card_debt = sum(
            (s.total_to_pay for s in open_statements),
            Decimal("0"),
        )

        # Cheques en cartera y propios girados
        portfolio_checks = (
            Check.objects.filter(
                bank=bank,
                direction=Check.Direction.RECEIVED,
                status=Check.Status.IN_PORTFOLIO,
            ).aggregate(total=Sum("amount"))["total"]
            or 0
        )
        issued_checks_qs = Check.objects.filter(
            bank=bank,
            direction=Check.Direction.ISSUED,
            status=Check.Status.ISSUED,
        )
        issued_checks = issued_checks_qs.aggregate(total=Sum("amount"))["total"] or 0

        # Créditos activos
        active_loans = BankLoan.objects.filter(
            lender=bank,
            status=BankLoan.Status.ACTIVE,
        )
        total_loan_debt = LoanInstallment.objects.filter(
            loan__in=active_loans,
        ).exclude(
            status__in=[LoanInstallment.Status.PAID, LoanInstallment.Status.CANCELED]
        ).aggregate(
            s=Sum("principal_amount"),
        )["s"] or Decimal("0")

        # Préstamos activos (hasta 10 items para el dashboard)
        active_loans_data = []
        for loan in active_loans[:10].select_related("lender").prefetch_related("installments"):
            next_inst = (
                loan.installments.filter(
                    status=LoanInstallment.Status.PENDING,
                )
                .order_by("due_date")
                .first()
            )
            active_loans_data.append(
                {
                    "id": loan.id,
                    "display_id": loan.display_id,
                    "loan_number": loan.loan_number,
                    "principal": float(loan.principal),
                    "outstanding_balance": float(loan.outstanding_balance),
                    "next_due_date": next_inst.due_date.isoformat() if next_inst else None,
                    "next_installment_amount": float(next_inst.total_amount) if next_inst else None,
                    "installments_count": loan.installments.count(),
                    "paid_installments_count": loan.installments.filter(
                        status=LoanInstallment.Status.PAID
                    ).count(),
                }
            )

        # Cheques girados (hasta 10 items para el dashboard)
        issued_checks_list_data = []
        for chk in issued_checks_qs[:10].select_related("counterparty"):
            issued_checks_list_data.append(
                {
                    "id": chk.id,
                    "display_id": chk.display_id,
                    "check_number": chk.check_number,
                    "amount": float(chk.amount),
                    "issue_date": chk.issue_date.isoformat(),
                    "due_date": chk.due_date.isoformat(),
                    "counterparty_name": chk.counterparty.name if chk.counterparty else None,
                    "drawer_name": chk.drawer_name,
                }
            )

        # Próximos vencimientos (cuotas, cheques, tarjetas) — horizonte 30 días
        today = timezone.localdate()
        horizon = today + timedelta(days=30)
        upcoming = []

        # Cuotas de préstamo
        upcoming_installments = (
            LoanInstallment.objects.filter(
                loan__lender=bank,
                loan__status=BankLoan.Status.ACTIVE,
                status__in=[LoanInstallment.Status.PENDING, LoanInstallment.Status.OVERDUE],
                due_date__lte=horizon,
            )
            .select_related("loan")
            .order_by("due_date")[:20]
        )
        for inst in upcoming_installments:
            upcoming.append(
                {
                    "type": "LOAN_INSTALLMENT",
                    "label": f"Cuota #{inst.number} — {inst.loan.display_id}",
                    "due_date": inst.due_date.isoformat(),
                    "amount": float(inst.total_amount),
                    "entity_id": inst.loan.id,
                    "display_id": inst.loan.display_id,
                }
            )

        # Cheques recibidos por vencer
        expiring_checks = Check.objects.filter(
            bank=bank,
            direction=Check.Direction.RECEIVED,
            status=Check.Status.IN_PORTFOLIO,
            due_date__lte=horizon,
        ).order_by("due_date")[:20]
        for ch in expiring_checks:
            upcoming.append(
                {
                    "type": "CHECK",
                    "label": f"Cheque {ch.check_number}",
                    "due_date": ch.due_date.isoformat(),
                    "amount": float(ch.amount),
                    "entity_id": ch.id,
                    "display_id": ch.display_id,
                }
            )

        # Estados de cuenta de tarjeta por vencer
        upcoming_statements = CreditCardStatement.objects.filter(
            card_account__in=card_accounts,
            status__in=[CreditCardStatement.Status.OPEN, CreditCardStatement.Status.OVERDUE],
            due_date__lte=horizon,
        ).order_by("due_date")[:20]
        for stmt in upcoming_statements:
            upcoming.append(
                {
                    "type": "CARD_STATEMENT",
                    "label": f"Estado {stmt.period_month:02d}/{stmt.period_year}",
                    "due_date": stmt.due_date.isoformat(),
                    "amount": float(stmt.total_to_pay),
                    "entity_id": stmt.id,
                    "display_id": stmt.display_id,
                }
            )

        upcoming.sort(key=lambda x: x["due_date"])

        # Conciliación: último estado de cuenta y líneas sin reconciliar
        latest_statement = (
            BankStatement.objects.filter(
                treasury_account__bank=bank,
            )
            .order_by("-statement_date")
            .first()
        )
        reconciliation_summary = None
        if latest_statement:
            unreconciled_lines = BankStatementLine.objects.filter(
                statement__treasury_account__bank=bank,
                reconciliation_status=BankStatementLine.ReconciliationStatus.UNRECONCILED,
            ).count()
            reconciliation_summary = {
                "latest_statement_id": latest_statement.id,
                "latest_statement_date": latest_statement.statement_date.isoformat(),
                "latest_statement_status": latest_statement.status,
                "unreconciled_lines": unreconciled_lines,
            }

        # Movimientos recientes (últimos 5) de las cuentas del banco
        account_ids = accounts.values_list("id", flat=True)
        recent_movements_list = (
            TreasuryMovement.objects.filter(
                Q(from_account_id__in=account_ids) | Q(to_account_id__in=account_ids),
            )
            .select_related(
                "from_account",
                "to_account",
            )
            .order_by("-date")[:5]
        )
        recent_movements = [
            {
                "id": m.id,
                "display_id": m.display_id,
                "movement_type": m.movement_type,
                "movement_type_display": m.get_movement_type_display(),
                "amount": float(m.amount),
                "date": m.date.isoformat(),
                "from_account_id": m.from_account_id,
                "from_account_name": m.from_account.name if m.from_account else None,
                "to_account_id": m.to_account_id,
                "to_account_name": m.to_account.name if m.to_account else None,
                "payment_method": m.payment_method,
                "payment_method_display": m.get_payment_method_display(),
            }
            for m in recent_movements_list
        ]

        return {
            "bank": BankSerializer(bank).data,
            "accounts": accounts_data,
            "summary": {
                "total_accounts": len(accounts_data),
                "card_count": card_accounts.count(),
                "card_debt": float(card_debt),
                "portfolio_checks": float(portfolio_checks),
                "issued_checks": float(issued_checks),
                "active_loan_count": active_loans.count(),
                "total_loan_debt": float(total_loan_debt),
                "reconciliation": reconciliation_summary,
            },
            "upcoming_maturities": upcoming,
            "recent_movements": recent_movements,
            "active_loans": active_loans_data,
            "issued_checks_list": issued_checks_list_data,
        }


class TreasuryDashboardSelector:
    @staticmethod
    def get_stats():
        bank_balance = sum(
            a.current_balance
            for a in TreasuryAccount.objects.filter(
                account_type=TreasuryAccount.Type.CHECKING
            ).select_related("account")
        )
        cash_balance = sum(
            a.current_balance
            for a in TreasuryAccount.objects.filter(
                account_type=TreasuryAccount.Type.CASH
            ).select_related("account")
        )
        return {
            "bank_total": bank_balance,
            "cash_total": cash_balance,
            "total_available": bank_balance + cash_balance,
        }

    @staticmethod
    def list_dashboard_accounts():
        accounts = treasury_accounts_for_read(
            annotate_edit_usage(TreasuryAccount.objects.select_related("bank", "account"))
        ).order_by("account_type", "name")
        from .serializers import TreasuryAccountSerializer

        return TreasuryAccountSerializer(accounts, many=True).data

    @staticmethod
    def get_future_maturities(days: int = 90, treasury_account_id: int = None) -> dict:
        today = timezone.localdate()
        horizon = today + timedelta(days=days)
        items = []

        # Cuotas de préstamo pendientes
        installments_qs = LoanInstallment.objects.filter(
            status__in=[LoanInstallment.Status.PENDING, LoanInstallment.Status.OVERDUE],
            due_date__gte=today,
            due_date__lte=horizon,
        ).select_related("loan", "loan__lender")
        if treasury_account_id:
            installments_qs = installments_qs.filter(
                loan__disbursement_account_id=treasury_account_id
            )
        for inst in installments_qs:
            items.append(
                {
                    "type": "LOAN_INSTALLMENT",
                    "direction": "OUTBOUND",
                    "label": f"Cuota #{inst.number} — {inst.loan.display_id}",
                    "due_date": inst.due_date.isoformat(),
                    "amount": float(inst.total_amount),
                    "account_id": inst.loan.disbursement_account_id,
                }
            )

        # Cheques recibidos en cartera por vencer
        checks_qs = Check.objects.filter(
            direction=Check.Direction.RECEIVED,
            status=Check.Status.IN_PORTFOLIO,
            due_date__gte=today,
            due_date__lte=horizon,
        )
        if treasury_account_id:
            checks_qs = checks_qs.filter(deposit_account_id=treasury_account_id)
        for ch in checks_qs:
            items.append(
                {
                    "type": "CHECK_RECEIVED",
                    "direction": "INBOUND",
                    "label": f"Cheque {ch.check_number} — {ch.display_id}",
                    "due_date": ch.due_date.isoformat(),
                    "amount": float(ch.amount),
                    "account_id": ch.deposit_account_id,
                }
            )

        # Cheques propios girados por vencer
        issued_checks_qs = Check.objects.filter(
            direction=Check.Direction.ISSUED,
            status=Check.Status.ISSUED,
            due_date__gte=today,
            due_date__lte=horizon,
        )
        if treasury_account_id:
            issued_checks_qs = issued_checks_qs.filter(payment_account_id=treasury_account_id)
        for ch in issued_checks_qs:
            items.append(
                {
                    "type": "CHECK_ISSUED",
                    "direction": "OUTBOUND",
                    "label": f"Cheque propio {ch.check_number} — {ch.display_id}",
                    "due_date": ch.due_date.isoformat(),
                    "amount": float(ch.amount),
                    "account_id": ch.payment_account_id,
                }
            )

        # Estados de cuenta de tarjeta por vencer
        statements_qs = CreditCardStatement.objects.filter(
            status__in=[CreditCardStatement.Status.OPEN, CreditCardStatement.Status.OVERDUE],
            due_date__gte=today,
            due_date__lte=horizon,
        ).select_related("card_account")
        if treasury_account_id:
            statements_qs = statements_qs.filter(card_account_id=treasury_account_id)
        for stmt in statements_qs:
            items.append(
                {
                    "type": "CARD_STATEMENT",
                    "direction": "OUTBOUND",
                    "label": f"Estado tarjeta {stmt.period_month:02d}/{stmt.period_year} — {stmt.display_id}",
                    "due_date": stmt.due_date.isoformat(),
                    "amount": float(stmt.total_to_pay),
                    "account_id": stmt.card_account_id,
                }
            )

        items.sort(key=lambda x: x["due_date"])

        # Aggregate by month for the projection
        from collections import defaultdict

        monthly = defaultdict(lambda: {"inbound": 0, "outbound": 0})
        for item in items:
            month_key = item["due_date"][:7]  # YYYY-MM
            if item["direction"] == "INBOUND":
                monthly[month_key]["inbound"] += item["amount"]
            else:
                monthly[month_key]["outbound"] += item["amount"]

        return {
            "items": items,
            "monthly_summary": [
                {
                    "month": k,
                    "inbound": v["inbound"],
                    "outbound": v["outbound"],
                    "net": v["inbound"] - v["outbound"],
                }
                for k, v in sorted(monthly.items())
            ],
        }

    @staticmethod
    def get_cash_flows(
        flow_type: str = "all", date_from=None, date_to=None, treasury_account_id=None
    ) -> list:
        # Build Query
        query = TreasuryMovement.objects.select_related(
            "from_account", "to_account", "contact", "invoice__contact"
        ).exclude(journal_entry__status="CANCELLED")

        if date_from:
            query = query.filter(date__gte=date_from)
        if date_to:
            query = query.filter(date__lte=date_to)

        if treasury_account_id:
            query = query.filter(
                Q(treasury_account_id=treasury_account_id)
                | Q(from_account_id=treasury_account_id)
                | Q(to_account_id=treasury_account_id)
            )

        if flow_type == "third_party":
            # Strictly Inbound/Outbound moves with partners or invoices
            query = query.filter(movement_type__in=["INBOUND", "OUTBOUND"])
        elif flow_type == "internal":
            # Transfers, adjustments, etc.
            query = query.filter(movement_type__in=["TRANSFER", "ADJUSTMENT"])

        results = []
        for mv in query.order_by("-date")[:50]:
            # Determine partner name
            partner_name = None
            if mv.contact:
                partner_name = mv.contact.name
            elif mv.invoice and mv.invoice.contact:
                partner_name = mv.invoice.contact.name

            # Determine account name for display
            acc_name = "N/A"
            if mv.treasury_account:
                acc_name = mv.treasury_account.name
            elif mv.from_account and mv.to_account:
                acc_name = f"{mv.from_account.name} -> {mv.to_account.name}"
            elif mv.from_account:
                acc_name = mv.from_account.name
            elif mv.to_account:
                acc_name = mv.to_account.name

            # Map source as 'PAYMENT' if it has partner/invoice, else 'CASH_MOVEMENT'
            source = (
                "PAYMENT"
                if (mv.contact or mv.invoice or mv.sale_order or mv.purchase_order)
                else "CASH_MOVEMENT"
            )

            results.append(
                {
                    "id": mv.id,
                    "source": source,
                    "type": mv.get_movement_type_display(),
                    "date": mv.date,
                    "amount": mv.amount,
                    "description": mv.notes or mv.reference or f"Movimiento {mv.display_id}",
                    "treasury_account_name": acc_name,
                    "partner_name": partner_name,
                    "reference": mv.display_id,
                    "is_internal": mv.movement_type in ["TRANSFER", "ADJUSTMENT"],
                }
            )

        return results


class POSSelector:
    @staticmethod
    def get_payment_methods_for_terminal(terminal, operation=None):
        methods = terminal.allowed_payment_methods.filter(is_active=True)
        if operation == "sales":
            methods = methods.filter(allow_for_sales=True)
        elif operation == "purchases":
            methods = methods.filter(allow_for_purchases=True)
        return methods

    #: Motivo → campo de AccountingSettings con su cuenta (espejo de TreasuryService._get_reason_account).
    _REASON_ACCOUNT_FIELDS = {
        "COUNTING_ERROR": "pos_counting_error_account",
        "SYSTEM_ERROR": "pos_system_error_account",
        "TIP": "pos_tip_account",
        "OTHER_IN": "pos_other_inflow_account",
        "THEFT": "pos_theft_account",
        "PARTNER_WITHDRAWAL": "pos_partner_withdrawal_account",
        "CASHBACK": "pos_cashback_error_account",
        "OTHER_OUT": "pos_other_outflow_account",
    }

    @staticmethod
    def _reason_availability(settings) -> dict:
        """Qué motivos tienen cuenta contable propia (los demás no se ofrecen en la caja)."""
        flags = {
            reason: getattr(settings, f"{field}_id") is not None
            for reason, field in POSSelector._REASON_ACCOUNT_FIELDS.items()
        }
        flags["ROUNDING"] = (
            settings.pos_rounding_adjustment_account_id is not None
            or settings.rounding_adjustment_account_id is not None
        )
        # Diferencia sin explicar (ADR-0130): cuentas genéricas de sobrante / faltante de caja.
        flags["UNEXPLAINED_GAIN"] = settings.pos_cash_difference_gain_account_id is not None
        flags["UNEXPLAINED_LOSS"] = settings.pos_cash_difference_loss_account_id is not None
        return flags

    @staticmethod
    def get_justify_options():
        """ADR-0128: lo que el cajero necesita para justificar una diferencia de efectivo.

        - ``reasons``: por motivo, si su cuenta contable está configurada (sin cuenta, se ocultan).
        - ``accounts``: cuentas de efectivo/banco activas que pueden ser origen o destino de un traspaso,
          con el saldo de las cajas para avisar si no alcanza (el de bancos va en ``None``). Sin datos
          bancarios ni de la cuenta contable.
        """
        from accounting.services import AccountingService

        settings = AccountingService.get_or_create_current_settings()
        accounts = (
            TreasuryAccount.objects.filter(
                is_active=True,
                account_type__in=[TreasuryAccount.Type.CASH, TreasuryAccount.Type.CHECKING],
            )
            .select_related("account")
            .order_by("account_type", "name")
        )
        from contacts.models import Contact

        partners = (
            Contact.objects.filter(is_active=True, is_partner=True)
            .order_by("name")
            .values("id", "name")
        )
        return {
            "reasons": POSSelector._reason_availability(settings),
            # ADR-0131: socios que pueden retirar efectivo (solo id y nombre).
            "partners": list(partners),
            "accounts": [
                {
                    "id": acc.id,
                    "name": acc.name,
                    "account_type": acc.account_type,
                    # Solo el saldo de cajas físicas: el de bancos no le corresponde al cajero.
                    "current_balance": (
                        float(acc.current_balance)
                        if acc.account_type == TreasuryAccount.Type.CASH
                        else None
                    ),
                }
                for acc in accounts
            ],
        }

    @staticmethod
    def get_current_session(user):
        session = POSSession.objects.filter(user=user, status="OPEN").first()
        return session

    @staticmethod
    def with_session_relations(queryset, user):
        """Lo que lee cada fila de una sesión de caja, sin consultas por fila (I14, ADR-0196)."""
        from .pos_cash_ledger import annotate_ledger_cash_net

        queryset = annotate_ledger_cash_net(  # ADR-0109: expected_cash
            queryset.select_related(
                "treasury_account",
                "user",
                "closed_by",
                "audit",
                "terminal__default_treasury_account",
                "terminal__payment_terminal_device",
            )
        )
        return POSSelector.with_device_modes(queryset, user) if user.is_authenticated else queryset

    @staticmethod
    def with_movements(queryset):
        """Precarga los movimientos de caja que anida el detalle de una sesión."""
        from django.db.models import Prefetch

        from .models import TreasuryMovement

        return queryset.prefetch_related(
            Prefetch(
                "movements",
                queryset=TreasuryMovement.objects.select_related(
                    "account",
                    "payment_method_new",
                    "contact",
                    "sale_order__customer",
                    "invoice__contact",
                    "invoice__sale_order__customer",
                    "purchase_order__supplier",
                    "invoice__purchase_order__supplier",
                    "journal_entry",
                    "card_purchase_group__partner",
                    "bank_statement_line__statement",
                    "reconciled_by",
                    "created_by",
                ),
            )
        )

    @staticmethod
    def with_device_modes(queryset, user):
        """Precarga, sin consultas por fila, el modo de caja del equipo de ``user`` (``my_devices``)
        y el de quien abrió cada sesión (``opener_devices``), que hereda quien se une (ADR-0195)."""
        from django.db.models import F, Prefetch

        from .models import POSSessionDevice

        return queryset.prefetch_related(
            Prefetch(
                "devices", queryset=POSSessionDevice.objects.filter(user=user), to_attr="my_devices"
            ),
            Prefetch(
                "devices",
                queryset=POSSessionDevice.objects.filter(user_id=F("session__user_id")),
                to_attr="opener_devices",
            ),
        )

    @staticmethod
    def list_operators(*, session=None, purpose: str = ""):
        """Usuarios que pueden operar una caja MULTI: activos y con permiso de
        crear ventas (directo o por grupo), o superusuarios. Una sola consulta.

        Para cerrar (``SESSION_CLOSE``) se suma quien abrió ``session``, aunque no
        cree ventas: es quien puede cerrarla (ADR-0193)."""
        from django.contrib.auth import get_user_model

        from .models import POSOperatorPass

        opener = Q()
        if session is not None and purpose == POSOperatorPass.Purpose.SESSION_CLOSE:
            opener = Q(pk=session.user_id)

        perm = {"codename": "add_saleorder", "content_type__app_label": "sales"}
        return (
            get_user_model()
            .objects.filter(is_active=True)
            .filter(
                Q(is_superuser=True)
                | Q(user_permissions__in=Permission.objects.filter(**perm))
                | Q(groups__permissions__in=Permission.objects.filter(**perm))
                | opener
            )
            .distinct()
            .order_by("first_name", "last_name", "username")
        )

    @staticmethod
    def get_summary(session) -> dict:
        def _generate():
            totals = {
                "session_id": session.id,
                "treasury_account_id": session.treasury_account_id
                or (session.terminal.default_treasury_account_id if session.terminal else None),
                "opening_balance": session.opening_balance,
                "total_cash_sales": session.total_cash_sales,
                "total_card_sales": session.total_card_sales,
                "total_transfer_sales": session.total_transfer_sales,
                "total_credit_sales": session.total_credit_sales,
                "total_check_sales": session.total_check_sales,
                "expected_cash": session.expected_cash,
                "total_sales": (
                    session.total_cash_sales
                    + session.total_card_sales
                    + session.total_transfer_sales
                    + session.total_credit_sales
                    + session.total_check_sales
                ),
            }

            sales_by_category = {}

            movements_with_invoice = session.movements.filter(invoice__isnull=False).select_related(
                "invoice"
            )
            invoices = {m.invoice for m in movements_with_invoice}

            for invoice in invoices:
                lines = []
                if invoice.sale_order:
                    lines = invoice.sale_order.lines.all().select_related(
                        "product", "product__category"
                    )

                for line in lines:
                    category_name = "Sin Categoría"
                    if line.product and line.product.category:
                        category_name = line.product.category.name

                    if category_name not in sales_by_category:
                        sales_by_category[category_name] = 0

                    amount = (
                        line.total if hasattr(line, "total") else (line.quantity * line.unit_price)
                    )
                    sales_by_category[category_name] += amount or 0

            category_data = [{"name": k, "value": v} for k, v in sales_by_category.items()]
            category_data.sort(key=lambda x: x["value"], reverse=True)

            manual_movements = session.movements.filter(
                invoice__isnull=True, sale_order__isnull=True, purchase_order__isnull=True
            ).order_by("-created_at")

            from .serializers import TreasuryMovementSerializer

            manual_movements_data = TreasuryMovementSerializer(manual_movements, many=True).data

            from django.db.models import Count, Sum

            from billing.models import Invoice

            card_terminal_sales = (
                session.movements.filter(
                    payment_method=TreasuryMovement.Method.CARD_TERMINAL,
                    movement_type=TreasuryMovement.Type.INBOUND,
                ).aggregate(total=Sum("amount"))["total"]
                or 0
            )

            sale_order_count = (
                session.movements.filter(sale_order__isnull=False)
                .values("sale_order")
                .distinct()
                .count()
            )

            dte_breakdown = (
                Invoice.objects.filter(payments__pos_session=session)
                .values("dte_type")
                .annotate(count=Count("id", distinct=True))
                .order_by("-count")
            )

            user_name = session.user.get_full_name() or session.user.username
            terminal_name = session.terminal.name if session.terminal else ""

            cash_ledger = POSSelector._cash_ledger_section(session)

            return {
                **totals,
                **cash_ledger,
                "total_card_terminal_sales": card_terminal_sales,
                "manual_movements": manual_movements_data,
                "sales_by_category": category_data,
                "sale_order_count": sale_order_count,
                "dte_breakdown": list(dte_breakdown),
                "user_name": user_name,
                "terminal_name": terminal_name,
                "opened_at": session.opened_at,
                "closed_at": session.closed_at,
            }

        # Sin caché: el X/Z debe reflejar la realidad al instante (ADR-0126); la invalidación
        # por tiempo dejaba el efectivo esperado hasta 60 s desfasado.
        return _generate()

    @staticmethod
    def _cash_ledger_section(session) -> dict:
        """
        Control de caja del informe X/Z.

        Sesión con libro de caja (ADR-0109): desglose derivado de los movimientos
        de la cuenta de la caja, incluidos los externos a la sesión y las
        anulaciones. Sesión legacy: contadores de la sesión, sin recalcular.
        """
        if not session.uses_cash_ledger:
            return {
                "cash_ledger_mode": False,
                "total_manual_inflow": session.total_other_cash_inflow,
                "total_manual_outflow": session.total_other_cash_outflow,
                "cash_breakdown": None,
                "out_of_session_movements": [],
            }

        from .pos_cash_ledger import (
            ledger_breakdown,
            ledger_entries,
            serialize_out_of_session_entries,
        )

        entries = ledger_entries(session)
        breakdown = ledger_breakdown(entries)
        return {
            "cash_ledger_mode": True,
            "total_manual_inflow": breakdown["manual_inflow"],
            "total_manual_outflow": breakdown["manual_outflow"],
            "cash_breakdown": breakdown,
            "out_of_session_movements": serialize_out_of_session_entries(entries),
        }


class CardSelector:
    @staticmethod
    def get_unbilled_charges_data(
        card_account_id: int | None = None,
        cut_off_date=None,
        bank_id: int | None = None,
    ) -> dict:
        """
        Cargos no facturados de tarjetas de crédito.

        - Con `card_account_id`: una tarjeta concreta.
        - Sin `card_account_id`: agrega todas las tarjetas (opcionalmente
          las de un `bank_id`).
        """
        accounts_qs = TreasuryAccount.objects.filter(account_type=TreasuryAccount.Type.CREDIT_CARD)
        if card_account_id:
            accounts_qs = accounts_qs.filter(pk=card_account_id)
        elif bank_id:
            accounts_qs = accounts_qs.filter(bank_id=bank_id)
        accounts = list(accounts_qs)

        if card_account_id and not accounts:
            raise TreasuryAccount.DoesNotExist(f"Cuenta de tarjeta {card_account_id} no existe.")

        chunks = [
            CardSelector._get_unbilled_for_account(acc, cut_off_date=cut_off_date)
            for acc in accounts
        ]
        if len(chunks) == 1:
            return chunks[0]
        if not chunks:
            return CardSelector._empty_unbilled()
        return CardSelector._merge_unbilled_chunks(chunks)

    @staticmethod
    def _get_unbilled_for_account(card_account: TreasuryAccount, cut_off_date=None) -> dict:
        from django.db.models import CharField, IntegerField, OuterRef, Subquery

        from .card_service import CardService
        from .models import TreasuryMovement
        from .serializers import CardPendingChargeSerializer

        pending = CardService.get_pending_charges(card_account, cut_off_date=cut_off_date)
        summary = CardService.get_unbilled_summary(card_account, cut_off_date=cut_off_date)
        installments = CardService.get_unbilled_installments(
            card_account, cut_off_date=cut_off_date
        )

        po_subq = Subquery(
            TreasuryMovement.objects.filter(
                card_purchase_group=OuterRef("card_purchase_group"),
                movement_type=TreasuryMovement.Type.OUTBOUND,
            ).values("purchase_order_id")[:1],
            output_field=IntegerField(),
        )
        po_number_subq = Subquery(
            TreasuryMovement.objects.filter(
                card_purchase_group=OuterRef("card_purchase_group"),
                movement_type=TreasuryMovement.Type.OUTBOUND,
            ).values("purchase_order__number")[:1],
            output_field=CharField(max_length=20),
        )
        installments = installments.annotate(po_id=po_subq, po_display_number=po_number_subq)

        installments_data = [
            {
                "id": inst.id,
                "number": inst.number,
                "due_date": inst.due_date.isoformat(),
                "principal_amount": str(inst.principal_amount),
                "group_id": inst.card_purchase_group_id,
                "group_uuid": str(inst.card_purchase_group.uuid),
                "group_display_id": inst.card_purchase_group.display_id,
                "purchase_order_id": inst.po_id,
                "purchase_order_display_id": f"{EntityPrefix.PURCHASE_ORDER}-{inst.po_display_number}"
                if inst.po_display_number
                else None,
                "partner_name": (
                    inst.card_purchase_group.partner.name
                    if inst.card_purchase_group.partner
                    else None
                ),
                "total_installments": inst.card_purchase_group.installments,
            }
            for inst in installments
        ]

        charges_data = []

        for p in CardPendingChargeSerializer(pending, many=True).data:
            charges_data.append(
                {
                    "id": p["id"],
                    "amount": str(p["amount"]),
                    "date": p["date"].isoformat() if hasattr(p["date"], "isoformat") else p["date"],
                    "charge_type": p["charge_type"],
                    "charge_type_display": p["charge_type_display"],
                    "description": p.get("description", ""),
                    "reference": "",
                    "source": "pending",
                    "from_account_name": None,
                    "partner_name": None,
                }
            )

        forecast = CardService.get_forecast(card_account, cut_off_date=cut_off_date)

        return {
            "charges": charges_data,
            "upcoming_installments": installments_data,
            "summary": summary,
            "forecast": forecast,
        }

    @staticmethod
    def _empty_unbilled() -> dict:
        return {
            "charges": [],
            "upcoming_installments": [],
            "summary": {"total": 0, "count": 0, "charges": 0, "installments": 0},
            "forecast": {
                "next_statement_date": None,
                "days_to_next_statement": None,
                "next_statement_total": "0",
                "pending_until_next_statement": "0",
                "installments_until_next_statement": "0",
                "by_month": {},
                "credit_limit": None,
                "total_used": "0",
                "current_debt": "0",
                "total_unbilled": "0",
                "available_credit": None,
            },
        }

    @staticmethod
    def _merge_unbilled_chunks(chunks: list[dict]) -> dict:
        """Agrega los cargos no facturados de varias tarjetas de crédito."""

        def _sum(values) -> Decimal:
            return sum((Decimal(str(v)) for v in values if v not in (None, "")), Decimal("0"))

        summary = {
            "total": _sum(c["summary"]["total"] for c in chunks),
            "count": sum(c["summary"]["count"] for c in chunks),
            "charges": _sum(c["summary"]["charges"] for c in chunks),
            "installments": _sum(c["summary"]["installments"] for c in chunks),
        }

        charges = [p for c in chunks for p in c["charges"]]
        installments = [i for c in chunks for i in c["upcoming_installments"]]

        by_month: dict[str, dict] = {}
        for c in chunks:
            for month, item in (c["forecast"].get("by_month") or {}).items():
                bucket = by_month.setdefault(month, {"total": Decimal("0"), "count": 0})
                bucket["total"] += Decimal(str(item["total"]))
                bucket["count"] += item["count"]

        dates = [c["forecast"].get("next_statement_date") for c in chunks]
        dates = [d for d in dates if d]
        days = [c["forecast"].get("days_to_next_statement") for c in chunks]
        days = [d for d in days if d is not None]
        limits = [c["forecast"].get("credit_limit") for c in chunks]
        has_limit = any(limit not in (None, "") for limit in limits)

        forecast = {
            "next_statement_date": min(dates) if dates else None,
            "days_to_next_statement": min(days) if days else None,
            "next_statement_total": str(
                _sum(c["forecast"].get("next_statement_total") for c in chunks)
            ),
            "pending_until_next_statement": str(
                _sum(c["forecast"].get("pending_until_next_statement") for c in chunks)
            ),
            "installments_until_next_statement": str(
                _sum(c["forecast"].get("installments_until_next_statement") for c in chunks)
            ),
            "by_month": {
                m: {"total": str(v["total"]), "count": v["count"]} for m, v in by_month.items()
            },
            "credit_limit": str(_sum(limits)) if has_limit else None,
            "total_used": str(_sum(c["forecast"].get("total_used") for c in chunks)),
            "current_debt": str(_sum(c["forecast"].get("current_debt") for c in chunks)),
            "total_unbilled": str(_sum(c["forecast"].get("total_unbilled") for c in chunks)),
            "available_credit": str(_sum(c["forecast"].get("available_credit") for c in chunks))
            if has_limit
            else None,
        }

        return {
            "charges": charges,
            "upcoming_installments": installments,
            "summary": summary,
            "forecast": forecast,
        }

    @staticmethod
    def get_statement_charges(stmt) -> dict:
        """
        Retorna cargos facturados en un statement específico
        (movimientos + cuotas + pendientes).
        """
        from django.db.models import CharField, IntegerField, OuterRef, Subquery

        from .models import CardPendingCharge, CardPurchaseInstallment, TreasuryMovement
        from .serializers import CardPendingChargeSerializer, TreasuryMovementSerializer

        movements = (
            TreasuryMovement.objects.filter(
                billed_in_statement=stmt,
            )
            .select_related("card_purchase_group", "card_purchase_group__partner")
            .order_by("-date", "-id")
        )
        pending = CardPendingCharge.objects.filter(
            billed_in_statement=stmt,
        ).order_by("-date", "-id")
        installments = (
            CardPurchaseInstallment.objects.filter(
                billed_in_statement=stmt,
            )
            .select_related("card_purchase_group", "card_purchase_group__partner")
            .order_by("-due_date", "-id")
        )

        po_subq = Subquery(
            TreasuryMovement.objects.filter(
                card_purchase_group=OuterRef("card_purchase_group"),
                movement_type=TreasuryMovement.Type.OUTBOUND,
            ).values("purchase_order_id")[:1],
            output_field=IntegerField(),
        )
        po_number_subq = Subquery(
            TreasuryMovement.objects.filter(
                card_purchase_group=OuterRef("card_purchase_group"),
                movement_type=TreasuryMovement.Type.OUTBOUND,
            ).values("purchase_order__number")[:1],
            output_field=CharField(max_length=20),
        )
        installments = installments.annotate(po_id=po_subq, po_display_number=po_number_subq)

        installments_data = [
            {
                "id": inst.id,
                "number": inst.number,
                "due_date": inst.due_date.isoformat(),
                "principal_amount": str(inst.principal_amount),
                "group_uuid": str(inst.card_purchase_group.uuid)
                if inst.card_purchase_group
                else None,
                "group_display_id": inst.card_purchase_group.display_id
                if inst.card_purchase_group
                else None,
                "partner_name": (
                    inst.card_purchase_group.partner.name
                    if inst.card_purchase_group and inst.card_purchase_group.partner
                    else None
                ),
                "total_installments": inst.card_purchase_group.installments
                if inst.card_purchase_group
                else None,
                "purchase_order_id": inst.po_id,
                "purchase_order_display_id": f"{EntityPrefix.PURCHASE_ORDER}-{inst.po_display_number}"
                if inst.po_display_number
                else None,
            }
            for inst in installments
        ]
        return {
            "movements": TreasuryMovementSerializer(movements, many=True).data,
            "installments": installments_data,
            "pending_charges": CardPendingChargeSerializer(pending, many=True).data,
        }


class PaymentSelector:
    """
    Single source for "amount paid" of a commercial document (GAP-04, document audit).

    Works over already-loaded iterables (prefetched `payments` / `payment_allocations`)
    so model properties and serializers share the rule:

    - CANCELLED movements are ignored.
    - Direction is signed: for a sale document INBOUND adds and OUTBOUND (refund)
      subtracts; for a purchase document the opposite (also for allocations). A credit
      note is settled by its refund, so `Invoice.total_paid` passes the opposite side.
    - Optionally ignores movements whose invoice is a credit/debit note.
    - Each movement is distributed once (M4d): its explicit allocations
      (`PaymentAllocation`) and, for its FK document, the remainder.
      * ``fk_remainder=True`` (invoices): an FK movement contributes
        ``amount − Σ its allocations``; allocations to this document add on top.
      * ``fk_remainder=False`` (orders): an FK movement contributes its full amount
        (its allocations to the order's own invoices stay within the order, e.g.
        advances split across partial invoices, D2); only allocations coming from
        movements *without* this FK are added.
    """

    NOTE_DTE_TYPES = ("NOTA_CREDITO", "NOTA_DEBITO")

    @staticmethod
    def _signed(amount, movement, sale_side: bool) -> Decimal:
        from .models import TreasuryMovement

        value = Decimal(str(amount))
        inbound, outbound = TreasuryMovement.Type.INBOUND, TreasuryMovement.Type.OUTBOUND
        if (
            movement.movement_type in (inbound, outbound)
            and (movement.movement_type == inbound) != sale_side
        ):
            value = -value
        return value

    @staticmethod
    def paid_amount(
        movements,
        *,
        sale_side: bool,
        allocations=(),
        exclude_note_payments: bool = False,
        fk_field: str | None = None,
        document=None,
        fk_remainder: bool = False,
    ):
        from .models import TreasuryMovement

        cancelled = TreasuryMovement.MovementStatus.CANCELLED
        total = Decimal("0")
        for m in movements:
            if m.status == cancelled:
                continue
            if (
                exclude_note_payments
                and m.invoice_id
                and m.invoice.dte_type in PaymentSelector.NOTE_DTE_TYPES
            ):
                continue
            amount = Decimal(str(m.amount))
            if fk_remainder:
                amount -= sum((Decimal(str(a.amount)) for a in m.allocations.all()), Decimal("0"))
            total += PaymentSelector._signed(amount, m, sale_side)
        for a in allocations:
            movement = a.treasury_movement
            if movement.status == cancelled:
                continue
            if (
                not fk_remainder
                and fk_field
                and document is not None
                and getattr(movement, f"{fk_field}_id") == document.pk
            ):
                continue  # ya contado por la FK (importe completo)
            total += PaymentSelector._signed(a.amount, movement, sale_side)
        return total


# Everything TreasuryMovementSerializer reads beyond the movement itself.
MOVEMENT_SERIALIZER_RELATIONS = (
    "account",
    "from_account__account",
    "to_account__account",
    "payment_method_new",
    "reconciled_by",
    "created_by",
    "contact",
    "invoice__contact",
    "invoice__sale_order__customer",
    "invoice__purchase_order__supplier",
    "sale_order__customer",
    "purchase_order__supplier",
    "journal_entry",
    "card_purchase_group__partner",
    "bank_statement_line__statement",
)


class TreasuryMovementSelector:
    @staticmethod
    def get_cancel_impact(movement) -> dict:
        from .models import TreasuryMovement

        return {
            "document_type": "TreasuryMovement",
            "document_id": movement.id,
            "display_id": movement.display_id,
            "status": movement.status,
            "is_cancellable": movement.status == TreasuryMovement.MovementStatus.DRAFT,
            "warning": "",
        }

    @staticmethod
    def list_treasury_movements(qs, params: dict):
        import re

        from django.db.models import Q

        from .models import PaymentMethod, TreasuryAccount

        qs = qs.select_related(*MOVEMENT_SERIALIZER_RELATIONS)

        bank_id = params.get("bank")
        if bank_id:
            bank_accounts = TreasuryAccount.objects.filter(bank_id=bank_id).values_list(
                "id", flat=True
            )
            qs = qs.filter(
                Q(from_account_id__in=bank_accounts) | Q(to_account_id__in=bank_accounts)
            )
        elif str(params.get("bank_only", "")).lower() == "true":
            # Agregado de todos los bancos: solo movimientos de cuentas bancarias.
            qs = qs.filter(Q(from_account__bank__isnull=False) | Q(to_account__bank__isnull=False))

        treasury_account = params.get("treasury_account")
        if treasury_account:
            qs = qs.filter(Q(from_account_id=treasury_account) | Q(to_account_id=treasury_account))

        if (is_rec := params.get("is_reconciled")) is not None and is_rec != "":
            qs = qs.filter(is_reconciled=str(is_rec).lower() not in ("false", "0", "no"))
        # Sin grupo de conciliación: un MATCHED sin confirmar ya no está disponible.
        if str(params.get("unmatched", "")).lower() == "true":
            qs = qs.filter(reconciliation_match__isnull=True)

        from django.utils.dateparse import parse_date

        if raw := params.get("date"):
            if d := parse_date(raw):
                qs = qs.filter(date=d)
        if raw := params.get("date_from"):
            if d := parse_date(raw):
                qs = qs.filter(date__gte=d)
        if raw := params.get("date_to"):
            if d := parse_date(raw):
                qs = qs.filter(date__lte=d)
        if amin := params.get("amount_min"):
            qs = qs.filter(amount__gte=amin)
        if amax := params.get("amount_max"):
            qs = qs.filter(amount__lte=amax)

        if provider := params.get("terminal_provider"):
            qs = qs.filter(
                Q(terminal_device__provider_id=provider)
                | Q(payment_method_new__linked_terminal_device__provider_id=provider),
                payment_method_new__method_type=PaymentMethod.Type.CARD_TERMINAL,
            ).distinct()

        if pm := params.get("payment_method_new"):
            qs = qs.filter(payment_method_new_id=pm)

        if mt_raw := params.get("movement_type"):
            mt_values = [v.strip() for v in mt_raw.split(",") if v.strip()]
            if mt_values:
                qs = qs.filter(movement_type__in=mt_values)

        if pm_raw := params.get("payment_method"):
            pm_values = [v.strip() for v in pm_raw.split(",") if v.strip()]
            if pm_values:
                qs = qs.filter(payment_method_new__method_type__in=pm_values)

        if (direction := params.get("direction")) and treasury_account:
            if direction == "IN":
                qs = qs.filter(
                    Q(movement_type="INBOUND")
                    | Q(movement_type="TRANSFER", to_account_id=treasury_account)
                    | Q(movement_type="ADJUSTMENT", amount__gt=0)
                )
            elif direction == "OUT":
                qs = qs.filter(
                    Q(movement_type="OUTBOUND")
                    | Q(movement_type="TRANSFER", from_account_id=treasury_account)
                    | Q(movement_type="ADJUSTMENT", amount__lt=0)
                )

        if display_id := params.get("display_id"):
            if match := re.search(r"(\d+)$", display_id):
                qs = qs.filter(id=match.group(1))

        if search := params.get("search"):
            q = (
                Q(contact__name__icontains=search)
                | Q(contact__tax_id__icontains=search)
                | Q(reference__icontains=search)
                | Q(notes__icontains=search)
            )
            if search.isdigit():
                q |= Q(id=search)
            qs = qs.filter(q)

        return qs


class BankStatementSelector:
    @staticmethod
    def list_statement_lines(qs, params: dict):
        if st := params.get("statement"):
            qs = qs.filter(statement_id=st)
        if rs := (params.get("reconciliation_status") or params.get("reconciliation_state")):
            qs = (
                qs.filter(reconciliation_status__in=rs.split(","))
                if "," in rs
                else qs.filter(reconciliation_status=rs)
            )
        from django.utils.dateparse import parse_date

        if (df := params.get("date_from")) and (d := parse_date(df)):
            qs = qs.filter(transaction_date__gte=d)
        if (dt := params.get("date_to")) and (d := parse_date(dt)):
            qs = qs.filter(transaction_date__lte=d)
        if search := params.get("search"):
            from django.db.models import Q

            qs = qs.filter(Q(description__icontains=search) | Q(reference__icontains=search))
        if d := params.get("direction"):
            qs = (
                qs.filter(credit__gt=0)
                if d == "IN"
                else qs.filter(debit__gt=0)
                if d == "OUT"
                else qs
            )
        from django.db.models import Q

        if amin := params.get("amount_min"):
            qs = qs.filter(Q(credit__gte=amin) | Q(debit__gte=amin))
        if amax := params.get("amount_max"):
            qs = qs.filter(Q(credit__lte=amax) | Q(debit__lte=amax))
        return qs

    @staticmethod
    def list_bank_statements(qs, params: dict):
        qs = qs.select_related("treasury_account", "treasury_account__bank")

        if acc := params.get("treasury_account"):
            qs = qs.filter(treasury_account_id=acc)
        if bank := params.get("bank"):
            qs = qs.filter(treasury_account__bank_id=bank)
        if dt := params.get("statement_date"):
            qs = qs.filter(statement_date=dt)
        if df := params.get("date_from"):
            qs = qs.filter(statement_date__gte=df)
        if d_to := params.get("date_to"):
            qs = qs.filter(statement_date__lte=d_to)
        if s := params.get("status"):
            qs = qs.filter(status=s)

        # "Reconciling" en UI significa UNRECONCILED u OPEN (en el modelo puede estar mapeado a varios)
        if ui_status := params.get("ui_status"):
            from .models import BankStatement

            if ui_status == "reconciling":
                qs = qs.filter(
                    status__in=[
                        BankStatement.Status.DRAFT,
                        BankStatement.Status.OPEN,
                        BankStatement.Status.UNRECONCILED,
                    ]
                )
            elif ui_status == "reconciled":
                qs = qs.filter(status=BankStatement.Status.RECONCILED)

        # Match exact month/year
        if m := params.get("month"):
            qs = qs.filter(statement_date__month=m)
        if y := params.get("year"):
            qs = qs.filter(statement_date__year=y)

        # Líneas ya trabajadas (conciliadas, en match o excluidas): decide si la cartola
        # puede eliminarse. Anotado aquí para no consultar por fila (zero N+1).
        qs = qs.annotate(
            touched_lines_count=Count(
                "lines", filter=~Q(lines__reconciliation_status="UNRECONCILED")
            ),
            reconciled_lines_count=Count(
                "lines", filter=Q(lines__reconciliation_status="RECONCILED")
            ),
            excluded_lines_count=Count("lines", filter=Q(lines__reconciliation_status="EXCLUDED")),
        )

        # Ordering
        if order := params.get("ordering"):
            qs = qs.order_by(order)
        else:
            qs = qs.order_by("-statement_date", "-id")

        return qs

    @staticmethod
    def get_partner_name(obj) -> str:
        if obj.contact:
            return obj.contact.name
        if obj.invoice:
            if obj.invoice.contact:
                return obj.invoice.contact.name
            if obj.invoice.sale_order and obj.invoice.sale_order.customer:
                return obj.invoice.sale_order.customer.name
            if obj.invoice.purchase_order and obj.invoice.purchase_order.supplier:
                return obj.invoice.purchase_order.supplier.name
        if obj.sale_order and obj.sale_order.customer:
            return obj.sale_order.customer.name
        if obj.purchase_order and obj.purchase_order.supplier:
            return obj.purchase_order.supplier.name
        return "Particular"

    @staticmethod
    def get_partner_id(obj):
        if obj.contact:
            return obj.contact.id
        if obj.invoice:
            if obj.invoice.contact:
                return obj.invoice.contact.id
            if obj.invoice.sale_order and obj.invoice.sale_order.customer:
                return obj.invoice.sale_order.customer.id
            if obj.invoice.purchase_order and obj.invoice.purchase_order.supplier:
                return obj.invoice.purchase_order.supplier.id
        if obj.sale_order and obj.sale_order.customer:
            return obj.sale_order.customer.id
        if obj.purchase_order and obj.purchase_order.supplier:
            return obj.purchase_order.supplier.id
        return None

    @staticmethod
    def get_document_info(obj) -> dict | None:
        info = {"type": None, "id": None, "number": None, "label": None, "display_id": None}
        if obj.invoice:
            info.update(
                {
                    "type": "invoice",
                    "id": obj.invoice.id,
                    "number": obj.invoice.number,
                    "display_id": obj.invoice.display_id,
                    "label": obj.invoice.display_id,
                }
            )
        elif obj.purchase_order:
            info.update(
                {
                    "type": "purchase_order",
                    "id": obj.purchase_order.id,
                    "number": obj.purchase_order.number,
                    "display_id": obj.purchase_order.display_id,
                    "label": obj.purchase_order.display_id,
                }
            )
        elif obj.sale_order:
            info.update(
                {
                    "type": "sale_order",
                    "id": obj.sale_order.id,
                    "number": obj.sale_order.number,
                    "display_id": obj.sale_order.display_id,
                    "label": obj.sale_order.display_id,
                }
            )
        elif obj.journal_entry:
            info.update(
                {
                    "type": "journal_entry",
                    "id": obj.journal_entry.id,
                    "number": obj.journal_entry.number,
                    "display_id": obj.journal_entry.display_id,
                    "label": obj.journal_entry.display_id,
                }
            )
        return info if info["type"] else None


class ReconciliationMatchSelector:
    @staticmethod
    def get_group_data(obj) -> dict | None:
        if not obj.reconciliation_match:
            return None
        match = obj.reconciliation_match

        seen = set()
        movements = []
        for m in list(match.movements.all()) + list(obj.matched_movements.all()):
            if m.id not in seen:
                seen.add(m.id)
                movements.append(m)

        from .serializers import TreasuryMovementSerializer

        return {
            "id": match.id,
            "movements": TreasuryMovementSerializer(movements, many=True).data,
            "difference_amount": float(match.difference_amount),
            "difference_type": match.difference_reason,
            "difference_type_display": match.difference_reason,
            "difference_journal_entry": match.difference_journal_entry_id,
        }


# ── Ventas de terminal y sincronización ──────────────────────────────────────


def terminal_sales_queryset(filters: dict) -> QuerySet[TerminalSale]:
    """Ventas filtradas con valores ya validados; ``date_*`` aplican a la fecha local de ``transaction_at``."""
    qs = TerminalSale.objects.select_related("provider", "device", "fiscal_match")
    if filters.get("fiscal_match_status"):
        qs = qs.filter(fiscal_match__status=filters["fiscal_match_status"])
    if filters.get("date_from"):
        qs = qs.filter(transaction_at__date__gte=filters["date_from"])
    if filters.get("date_to"):
        qs = qs.filter(transaction_at__date__lte=filters["date_to"])
    for field in ("provider", "device"):
        if filters.get(field):
            qs = qs.filter(**{f"{field}_id": filters[field]})
    for field in ("payment_type", "document_type", "status"):
        if filters.get(field) is not None:
            qs = qs.filter(**{field: filters[field]})
    if filters.get("settled"):
        qs = qs.filter(settlement_id__isnull=filters["settled"] == "false")
    return qs


def terminal_sales_summary(qs: QuerySet[TerminalSale]) -> dict:
    """Totales de ventas; montos solo de COMPLETED, el resto se informa aparte."""
    completed = qs.filter(status=TerminalSale.Status.COMPLETED)
    totals = completed.aggregate(
        gross=Sum("total_amount"), commission=Sum("commission_amount"), net=Sum("net_amount")
    )
    other = qs.exclude(status=TerminalSale.Status.COMPLETED).aggregate(
        count=Count("id"), total=Sum("total_amount")
    )
    by_type = (
        completed.order_by("payment_type")
        .values("payment_type")
        .annotate(count=Count("id"), gross=Sum("total_amount"))
    )
    return {
        "count": qs.count(),
        "gross": str(totals["gross"] or 0),
        "commission": str(totals["commission"] or 0),
        "net": str(totals["net"] or 0),
        "by_payment_type": [
            {"payment_type": r["payment_type"], "count": r["count"], "gross": str(r["gross"] or 0)}
            for r in by_type
        ],
        "non_completed": {"count": other["count"], "total": str(other["total"] or 0)},
    }


def terminal_sync_runs_queryset(filters: dict) -> QuerySet[TerminalSyncRun]:
    qs = TerminalSyncRun.objects.select_related("provider", "triggered_by")
    if filters.get("provider"):
        qs = qs.filter(provider_id=filters["provider"])
    if filters.get("status"):
        qs = qs.filter(status=filters["status"])
    if filters.get("trigger"):
        qs = qs.filter(trigger=filters["trigger"])
    return qs


def terminal_sync_run_sales_queryset(
    run: TerminalSyncRun, filters: dict
) -> QuerySet[TerminalSyncRunSale]:
    """Ventas que trajo una importación, con su resultado; las más recientes primero."""
    qs = run.run_sales.select_related("sale").order_by("-sale__transaction_at", "-sale_id")
    if filters.get("outcome"):
        qs = qs.filter(outcome=filters["outcome"])
    return qs


def _with_open_adjustments(qs):
    from django.db.models import Count, Q

    return qs.annotate(open_adjustments=Count("adjustments", filter=Q(adjustments__status="OPEN")))


def _ordered(qs, ordering: str | None, allowed: set[str]):
    """Aplica ``?ordering=a,-b`` solo con campos permitidos y desempata por id; sin orden válido
    deja el del modelo (el cliente manda ``<clave>,id``, igual que el catálogo de productos)."""
    keys = [k.strip() for k in (ordering or "").split(",") if k.strip()]
    keys = [k for k in keys if k.lstrip("-") in allowed]
    if not keys:
        return qs
    if not any(k.lstrip("-") == "id" for k in keys):
        keys.append("id")
    return qs.order_by(*keys)


_SETTLEMENT_ORDERING = {
    "id",
    "external_id",
    "settlement_date",
    "provider__name",
    "source",
    "sales_count",
    "gross_amount",
    "commission_amount",
    "net_amount",
    "open_adjustments",
    "status",
}
_ADJUSTMENT_ORDERING = {
    "id",
    "created_at",
    "kind",
    "provider__name",
    "settlement__external_id",
    "payout__sale__transaction_at",
    "amount",
    "applied_settlement__external_id",
    "status",
}


def terminal_settlements_queryset(filters: dict) -> QuerySet[TerminalSettlement]:
    qs = _with_open_adjustments(
        TerminalSettlement.objects.select_related("provider", "supplier_invoice")
    )
    if filters.get("provider"):
        qs = qs.filter(provider_id=filters["provider"])
    if filters.get("status"):
        qs = qs.filter(status=filters["status"])
    if filters.get("source"):
        qs = qs.filter(source=filters["source"])
    if filters.get("date_from"):
        qs = qs.filter(settlement_date__gte=filters["date_from"])
    if filters.get("date_to"):
        qs = qs.filter(settlement_date__lte=filters["date_to"])
    return _ordered(qs, filters.get("ordering"), _SETTLEMENT_ORDERING)


def terminal_settlement_detail_queryset() -> QuerySet[TerminalSettlement]:
    """Detalle del abono: sus pagos con la venta, y los datos de la confirmación."""
    from django.db.models import Prefetch

    from .models import TerminalSalePayout

    return _with_open_adjustments(
        TerminalSettlement.objects.select_related(
            "provider",
            "payment_method",
            "confirmed_by",
            "cancelled_by",
            "movement",
            "supplier_invoice",
        )
    ).prefetch_related(
        Prefetch(
            "payouts",
            queryset=TerminalSalePayout.objects.select_related("sale").order_by(
                "sale__transaction_at", "pk"
            ),
        )
    )


def terminal_settlement_adjustments_queryset(filters: dict):
    """Mesa de ajustes de abonos: incidencias con su abono, venta y resolución."""
    from .models import TerminalSettlementAdjustment

    qs = TerminalSettlementAdjustment.objects.select_related(
        "provider", "settlement", "payout__sale", "applied_settlement", "resolved_by"
    )
    for key in ("provider", "settlement"):
        if filters.get(key):
            qs = qs.filter(**{f"{key}_id": filters[key]})
    for key in ("status", "kind"):
        if filters.get(key):
            qs = qs.filter(**{key: filters[key]})
    return _ordered(qs, filters.get("ordering"), _ADJUSTMENT_ORDERING)


def unsettled_terminal_sales_queryset(provider_id: int, date_from=None, date_to=None):
    """Ventas con tarjeta, completadas, que no están en ningún abono vigente: candidatas a un
    abono manual."""
    from django.db.models import Exists, OuterRef

    from .models import TerminalSalePayout

    active = TerminalSalePayout.objects.filter(
        sale=OuterRef("pk"), settlement__isnull=False
    ).exclude(settlement__status=TerminalSettlement.Status.CANCELLED)
    qs = (
        TerminalSale.objects.filter(provider_id=provider_id, status=TerminalSale.Status.COMPLETED)
        .exclude(payment_type=TerminalSale.PaymentType.CASH)
        .exclude(Exists(active))
        .select_related("provider", "device", "fiscal_match")
    )
    if date_from:
        qs = qs.filter(transaction_at__date__gte=date_from)
    if date_to:
        qs = qs.filter(transaction_at__date__lte=date_to)
    return qs


def last_terminal_sync_run() -> TerminalSyncRun | None:
    return TerminalSyncRun.objects.select_related("provider").order_by("-started_at").first()
