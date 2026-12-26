"""
card_analytics.py — Analytics & aggregated KPIs for credit-card management.

Provides decision-oriented metrics across all dimensions:
  - Financial costs (interest + fees per period across statements).
  - Payment performance (history, lateness, punitory interest).
  - Credit utilization (current + projected).
  - Consolidated hub data (single response for the front-end hub).

All methods are read-only; no transactions or mutations.
"""

from __future__ import annotations

from decimal import Decimal

from django.db.models import Prefetch, Sum

from .models import (
    CardPurchaseGroup,
    CardPurchaseInstallment,
    CreditCardStatement,
    TreasuryAccount,
)


class CardAnalyticsService:
    """Read-only analytics for credit-card management decisions."""

    # ── Statement filters ───────────────────────────────────────

    @staticmethod
    def _statements(months: int | None, filters: dict | None = None):
        """
        The statements the list shows for ``filters``: ``bank``, ``card_account``, ``status``,
        ``cutoff_from``/``cutoff_to`` and ``search`` (folio or amount). The cut-off dates take
        precedence over the rolling ``months`` window (``None`` = no window).
        """
        from datetime import timedelta

        from django.db.models import CharField, Q, Value
        from django.db.models.functions import Cast, Concat
        from django.utils.dateparse import parse_date
        from django.utils.timezone import now

        from core.prefix_registry import EntityPrefix

        filters = filters or {}
        cutoff_from = parse_date(filters.get("cutoff_from") or "")
        cutoff_to = parse_date(filters.get("cutoff_to") or "")
        qs = CreditCardStatement.objects.all()
        if bank := filters.get("bank"):
            qs = qs.filter(card_account__bank_id=bank)
        if card_account := filters.get("card_account"):
            qs = qs.filter(card_account_id=card_account)
        if status := filters.get("status"):
            qs = qs.filter(status=status)
        if cutoff_from:
            qs = qs.filter(cut_off_date__gte=cutoff_from)
        if cutoff_to:
            qs = qs.filter(cut_off_date__lte=cutoff_to)
        if search := filters.get("search"):
            qs = qs.annotate(
                folio=Concat(
                    Value(f"{EntityPrefix.CREDIT_CARD_STMT}-"),
                    Cast("id", CharField()),
                    output_field=CharField(),
                ),
                billed_text=Cast("billed_amount", CharField()),
            ).filter(Q(folio__icontains=search) | Q(billed_text__icontains=search))
        if months and not cutoff_from and not cutoff_to:
            qs = qs.filter(cut_off_date__gte=(now() - timedelta(days=months * 31)).date())
        return qs

    # ── Financial costs ─────────────────────────────────────────

    @staticmethod
    def get_financial_costs_by_month(
        filters: dict | None = None,
        months: int = 12,
    ) -> list[dict]:
        """
        Returns aggregated interest + fees by calendar month for the
        last N months.  Each entry::

            {
                'period': 'YYYY-MM',
                'interest': str,
                'fees': str,
                'total': str,
            }
        """
        qs = CardAnalyticsService._statements(months, filters)
        qs = qs.exclude(status=CreditCardStatement.Status.CANCELED)

        aggregated: dict[str, dict] = {}
        for stmt in qs:
            period = f"{stmt.period_year}-{stmt.period_month:02d}"
            bucket = aggregated.setdefault(
                period,
                {
                    "interest": Decimal("0"),
                    "fees": Decimal("0"),
                    "total": Decimal("0"),
                },
            )
            interest = stmt.interest_charged or Decimal("0")
            fees = stmt.fees_charged or Decimal("0")
            bucket["interest"] += interest
            bucket["fees"] += fees
            bucket["total"] += interest + fees

        result = [
            {
                "period": k,
                "interest": str(v["interest"]),
                "fees": str(v["fees"]),
                "total": str(v["total"]),
            }
            for k, v in sorted(aggregated.items())
        ]
        by_dates = filters and (filters.get("cutoff_from") or filters.get("cutoff_to"))
        return result if by_dates or not months else result[-months:]

    # ── Payment performance ─────────────────────────────────────

    @staticmethod
    def get_payment_performance(
        filters: dict | None = None,
        months: int = 12,
        granularity: str = "month",
    ) -> list[dict]:
        """
        Payment history across statements: how much was due, how much
        was paid, how late (days), and punitory interest accrued.

        When `granularity` is 'month' or 'year', rows are aggregated
        by period summing total_to_pay, amount_paid, outstanding.

        Returns list ordered by period ascending::

            {
                'statement_id': int | None,
                'display_id': str | None,
                'due_date': str,
                'total_to_pay': str,
                'amount_paid': str,
                'outstanding': str,
                'paid_at': str | None,
                'days_late': int | None,
                'status': str | None,
                'punitory_interest': str | None,
            }
        """
        qs = CardAnalyticsService._statements(months, filters)
        qs = qs.select_related("card_account").order_by("-due_date")

        result = []
        for stmt in qs:
            due = stmt.due_date
            paid = stmt.paid_at.date() if stmt.paid_at else None
            days_late = (paid - due).days if paid and paid > due else None

            if granularity == "month":
                period_key = f"{due.year}-{due.month:02d}"
            elif granularity == "year":
                period_key = str(due.year)
            else:
                period_key = due.isoformat()

            result.append(
                {
                    "period_key": period_key,
                    "statement_id": stmt.id,
                    "display_id": stmt.display_id,
                    "due_date": due.isoformat(),
                    "total_to_pay": stmt.total_to_pay,
                    "amount_paid": stmt.amount_paid,
                    "outstanding": stmt.outstanding_balance,
                    "paid_at": paid.isoformat() if paid else None,
                    "days_late": days_late,
                    "status": stmt.status,
                }
            )

        # Aggregate by period_key if granularity is month or year
        if granularity in ("month", "year"):
            from collections import OrderedDict

            buckets: dict[str, dict] = OrderedDict()
            for r in result:
                pk = r["period_key"]
                if pk not in buckets:
                    buckets[pk] = {
                        "due_date": pk,
                        "total_to_pay": Decimal("0"),
                        "amount_paid": Decimal("0"),
                        "outstanding": Decimal("0"),
                    }
                buckets[pk]["total_to_pay"] += r["total_to_pay"]
                buckets[pk]["amount_paid"] += r["amount_paid"]
                buckets[pk]["outstanding"] += r["outstanding"]
            result = [
                {
                    "statement_id": None,
                    "display_id": None,
                    "due_date": v["due_date"],
                    "total_to_pay": str(v["total_to_pay"]),
                    "amount_paid": str(v["amount_paid"]),
                    "outstanding": str(v["outstanding"]),
                    "paid_at": None,
                    "days_late": None,
                    "status": None,
                    "punitory_interest": None,
                }
                for v in buckets.values()
            ]

        return result

    # ── Credit utilization ──────────────────────────────────────

    @staticmethod
    def get_credit_utilization(
        filters: dict | None = None,
    ) -> list[dict]:
        """
        Current utilization per card: limit, current debt, unbilled,
        available, utilization %. It is the present state of the card, so only
        the ``bank`` and ``card_account`` filters apply; without them, every card.

        Returns::

            {
                'card_account_id': int,
                'card_name': str,
                'credit_limit': str | None,
                'current_debt': str,
                'total_unbilled': str,
                'available_credit': str | None,
                'utilization_pct': float,
            }
        """
        qs = TreasuryAccount.objects.filter(
            account_type=TreasuryAccount.Type.CREDIT_CARD,
        )
        filters = filters or {}
        if bank := filters.get("bank"):
            qs = qs.filter(bank_id=bank)
        if card_account := filters.get("card_account"):
            qs = qs.filter(pk=card_account)

        result = []
        for acct in qs:
            limit = acct.credit_limit or Decimal("0")
            current_debt = abs(acct.current_balance) if acct.current_balance else Decimal("0")
            available = acct.available_credit or Decimal("0")

            # unbilled = pending charges + upcoming installments
            from .card_service import CardService

            summary = CardService.get_unbilled_summary(acct)
            total_unbilled = Decimal(str(summary["total"]))

            total_used = current_debt + total_unbilled
            utilization_pct = (
                float((total_used / limit * 100).quantize(Decimal("0.1"))) if limit > 0 else 0.0
            )

            result.append(
                {
                    "card_account_id": acct.id,
                    "card_name": acct.name,
                    "credit_limit": str(limit) if limit else None,
                    "current_debt": str(current_debt),
                    "total_unbilled": str(total_unbilled),
                    "available_credit": str(available) if available else None,
                    "utilization_pct": utilization_pct,
                }
            )

        return result

    # ── Purchase-group cost analysis ────────────────────────────

    @staticmethod
    def get_purchase_group_analysis(
        filters: dict | None = None,
        months: int = 12,
        limit: int = 20,
    ) -> list[dict]:
        """
        Recent purchase groups with cost breakdown limited to billed
        installments only.  `total_amount` reflects only installments
        where `is_billed=True`; interest is prorated proportionally. With a
        statement filter, only the installments billed in those statements count.

        Returns::

            {
                'group_id': int,
                'display_id': str,
                'partner_name': str | None,
                'total_amount': str,
                'installments': int,
                'monthly_rate': str,
                'total_interest': str,
                'total_payable': str,
                'effective_cost_pct': float | None,
            }
        """
        from datetime import timedelta

        from django.utils.timezone import now

        filters = filters or {}
        billed = CardPurchaseInstallment.objects.filter(is_billed=True)
        by_statement = any(
            filters.get(key) for key in ("status", "cutoff_from", "cutoff_to", "search")
        )
        if by_statement:
            billed = billed.filter(
                billed_in_statement__in=CardAnalyticsService._statements(months, filters)
            )
        qs = CardPurchaseGroup.objects.select_related("partner").prefetch_related(
            Prefetch("schedule", queryset=billed),
        )
        if bank := filters.get("bank"):
            qs = qs.filter(card_account__bank_id=bank)
        if card_account := filters.get("card_account"):
            qs = qs.filter(card_account_id=card_account)
        if not by_statement:
            qs = qs.filter(created_at__date__gte=(now() - timedelta(days=months * 31)).date())
        qs = qs.filter(schedule__in=billed)
        qs = qs.order_by("-created_at").distinct()[:limit]

        result = []
        for g in qs:
            billed_inst = list(g.schedule.all())
            billed_principal = sum((inst.principal_amount for inst in billed_inst), Decimal("0"))
            billed_count = len(billed_inst)
            if billed_principal == 0:
                continue

            ratio = billed_principal / g.total_amount if g.total_amount > 0 else Decimal("0")
            prorated_interest = (g.total_interest * ratio).quantize(Decimal("0.01"))
            prorated_payable = billed_principal + prorated_interest
            effective_cost_pct = float(
                (prorated_interest / billed_principal * 100).quantize(Decimal("0.01"))
            )

            result.append(
                {
                    "group_id": g.id,
                    "display_id": g.display_id,
                    "partner_name": g.partner.name if g.partner else None,
                    "total_amount": str(billed_principal),
                    "installments": billed_count,
                    "monthly_rate": str(g.monthly_rate),
                    "total_interest": str(prorated_interest),
                    "total_payable": str(prorated_payable),
                    "effective_cost_pct": effective_cost_pct,
                }
            )

        return result

    # ── Consolidated hub data ───────────────────────────────────

    @staticmethod
    def get_consolidated_hub_data(
        months: int = 12,
        granularity: str = "month",
        filters: dict | None = None,
    ) -> dict:
        """
        Single response aggregating all analytics dimensions for the
        front-end TC Hub.  Keys match the 4 decision-oriented tabs:

            - financial_costs:  list by month
            - payment_performance: list of past statements
            - credit_utilization: per-card metrics
            - purchase_group_analysis: recent groups with costs
            - summary: top-level KPIs (total debt, open count, etc.)
        """
        filters = filters or {}
        financial_costs = CardAnalyticsService.get_financial_costs_by_month(
            filters=filters,
            months=months,
        )
        payment_performance = CardAnalyticsService.get_payment_performance(
            filters=filters,
            months=months,
            granularity=granularity,
        )
        credit_utilization = CardAnalyticsService.get_credit_utilization(
            filters=filters,
        )
        purchase_group_analysis = CardAnalyticsService.get_purchase_group_analysis(
            filters=filters,
            months=months,
        )

        # Summary KPIs
        total_debt = Decimal("0")
        open_count = 0
        overdue_count = 0
        total_unbilled = Decimal("0")

        qs = CardAnalyticsService._statements(None, filters).exclude(
            status=CreditCardStatement.Status.CANCELED,
        )

        for stmt in qs:
            total_debt += stmt.outstanding_balance
            if stmt.status == CreditCardStatement.Status.OPEN:
                open_count += 1
            elif stmt.status == CreditCardStatement.Status.OVERDUE:
                overdue_count += 1

        card_account = TreasuryAccount.objects.filter(
            pk=filters.get("card_account") or None
        ).first()
        if card_account is not None:
            from .card_service import CardService

            summary = CardService.get_unbilled_summary(card_account)
            total_unbilled = Decimal(str(summary["total"]))

        # Total billed amount within the same time window (for composition breakdown).
        billed_qs = CardAnalyticsService._statements(months, filters).exclude(
            status=CreditCardStatement.Status.CANCELED
        )
        total_billed = billed_qs.aggregate(
            total=Sum("billed_amount"),
        )["total"] or Decimal("0")

        return {
            "financial_costs": financial_costs,
            "payment_performance": payment_performance,
            "credit_utilization": credit_utilization,
            "purchase_group_analysis": purchase_group_analysis,
            "summary": {
                "total_debt": str(total_debt),
                "total_unbilled": str(total_unbilled),
                "open_statements": open_count,
                "overdue_statements": overdue_count,
                "total_past_due": str(
                    sum(
                        Decimal(p["outstanding"])
                        for p in payment_performance
                        if p.get("days_late") and p["days_late"] > 0
                    )
                ),
                "total_billed": str(total_billed),
            },
        }
