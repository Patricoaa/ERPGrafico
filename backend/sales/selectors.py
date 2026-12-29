from django.db.models import Prefetch
from django.utils import timezone

from inventory.product_traits import is_stocked_goods
from tax.services import AccountingPeriodService, TaxPeriodService

from .models import SaleOrder


class SaleOrderSelector:
    @staticmethod
    def get_tracking_events(order):
        return order.tracking_events.select_related("operator", "device_user").order_by(
            "occurred_at", "id"
        )

    @staticmethod
    def get_base_queryset():
        from .models import SaleLine, SaleOrder

        return (
            SaleOrder.objects.select_related("customer", "credit_approval_task", "pos_session")
            .prefetch_related(
                Prefetch("lines", queryset=SaleLine.objects.order_by("id")),
                "lines__product",
                "lines__work_orders",
                "invoices",
                "deliveries",
                "payments",
                "payment_allocations__treasury_movement",
                "work_orders",
            )
            .order_by("-date", "-id")
        )

    @staticmethod
    def get_read_queryset():
        """
        Orders for list/retrieve responses: everything `SaleOrderSerializer` reads, preloaded.
        Line products carry a stock snapshot, so write actions must keep `get_base_queryset`.
        Pair it with `preload_reserved_stock`, which needs the fetched orders.
        """
        from billing.invoicing import InvoicingService
        from inventory.selectors import products_with_availability_data
        from production.models import WorkOrder

        from .models import SaleLine, SaleOrder

        lines = (
            SaleLine.objects.select_related("uom")
            .annotate(issued_quantity=InvoicingService.issued_quantity("sale_line"))
            .prefetch_related(
                Prefetch("product", queryset=products_with_availability_data()),
                Prefetch(
                    "work_orders", queryset=WorkOrder.objects.select_related("related_contact")
                ),
            )
            .order_by("id")
        )
        work_orders = WorkOrder.objects.select_related(
            "sale_line__product",
            "sale_line__uom",
            "product",
            "related_contact",
        ).prefetch_related("consumptions", "materials")
        return (
            SaleOrder.objects.select_related(
                "customer", "credit_approval_task__completed_by", "pos_session__user"
            )
            .prefetch_related(
                Prefetch("lines", queryset=lines),
                Prefetch("work_orders", queryset=work_orders),
                "invoices",
                "deliveries",
                "payments",
                "payment_allocations__treasury_movement",
            )
            .order_by("-date", "-id")
        )

    @staticmethod
    def preload_reserved_stock(orders) -> None:
        """Bulk-computes the reserved stock that `SaleLineSerializer.available_stock` reads."""
        from inventory.services import ProductService

        ProductService.bulk_annotate_reserved_qty(
            [
                line.product
                for order in orders
                for line in order.lines.all()
                # Manufacturables too: their quantity subtracts their components' reservations.
                if line.product
                and (is_stocked_goods(line.product) or line.product.strategy.can_have_bom)
            ]
        )

    @staticmethod
    def preload_invoices(orders) -> None:
        """
        Resuelve en 2 consultas fijas las facturas de cada orden (FK principal ∪ facturas
        multi-orden por líneas, D1), igual que `InvoicingService.invoices_of` pero para toda
        la página. `get_document_summary` lee el resultado en lugar de consultar por orden.
        """
        from billing.models import Invoice, InvoiceLine

        orders = list(orders)
        if not orders:
            return
        by_order: dict[int, dict[int, Invoice]] = {
            order.pk: {inv.pk: inv for inv in order.invoices.all()} for order in orders
        }
        links = set(
            InvoiceLine.objects.filter(sale_line__order__in=orders).values_list(
                "invoice_id", "sale_line__order_id"
            )
        )
        known = {pk for invoices in by_order.values() for pk in invoices}
        missing = {invoice_id for invoice_id, _ in links} - known
        fetched = {inv.pk: inv for inv in Invoice.objects.filter(pk__in=missing)} if missing else {}
        for invoice_id, order_id in links:
            inv = fetched.get(invoice_id) or next(
                (invoices[invoice_id] for invoices in by_order.values() if invoice_id in invoices),
                None,
            )
            if inv is not None:
                by_order[order_id][invoice_id] = inv
        for order in orders:
            order._preloaded_invoices = sorted(by_order[order.pk].values(), key=lambda inv: inv.pk)

    @staticmethod
    def get_analytics_queryset():
        """
        Orders for `SaleOrderAnalyticsService`: only what its loop reads (customer, lines → product,
        and what `effective_total` / `total_paid` use: invoices, payments, allocations). No ordering,
        since the figures are re-bucketed anyway.
        """
        from .models import SaleOrder

        return (
            SaleOrder.objects.select_related("customer")
            .prefetch_related(
                "lines__product",
                "invoices",
                "payments",
                "payment_allocations__treasury_movement",
            )
            .order_by()
        )

    @staticmethod
    def get_customer_name_suggestions(q):
        from .models import SaleOrder

        names = (
            SaleOrder.objects.filter(customer__name__icontains=q)
            .values_list("customer__name", flat=True)
            .distinct()
            .order_by("customer__name")[:10]
        )
        return list(names)

    @staticmethod
    def get_credit_history_queryset():
        from .models import SaleOrder

        return SaleOrder.objects.filter(credit_assignment_origin__isnull=False).order_by(
            "-date", "-created_at"
        )

    @staticmethod
    def get_cancel_impact(order: SaleOrder) -> dict:
        action_kind = "soft_cancel" if order.status == "DRAFT" else "full_annul"
        impact = {
            "order_status": order.status,
            "invoices": [
                {"id": inv.id, "display_id": inv.display_id, "status": inv.status}
                for inv in order.invoices.all()
            ],
            "deliveries": [{"id": d.id, "status": d.status} for d in order.deliveries.all()],
            "payments": [
                {
                    "id": p.id,
                    "amount": str(p.amount),
                    "status": p.status if hasattr(p, "status") else "POSTED",
                }
                for p in order.payments.all()
            ],
            "work_orders": [
                {"id": w.id, "number": w.number, "status": w.status, "stage": w.current_stage}
                for w in order.work_orders.exclude(status="CANCELLED")
            ],
            "has_confirmed_deliveries": order.deliveries.filter(status="CONFIRMED").exists(),
            "has_posted_payments": order.payments.filter(journal_entry__status="POSTED").exists(),
            "has_folio_invoices": order.invoices.exclude(number="")
            .exclude(number="Draft")
            .exclude(number__isnull=True)
            .exists(),
            "requires_reason": action_kind == "full_annul",
            "action": action_kind,
        }

        today = timezone.localdate()
        impact["period_open"] = not (
            TaxPeriodService.is_period_closed(today)
            or AccountingPeriodService.is_period_closed(today)
        )
        return impact

    @staticmethod
    def get_document_summary(order: SaleOrder) -> dict:
        """
        Resumen tipado de los documentos de la OV que necesitan la ficha y sus acciones
        (ADR-0083 U6; reemplaza los buckets `related_documents`): facturas, notas y despachos.
        Los pagos van en `serialized_payments`; las relaciones completas, en el endpoint de
        relaciones (ADR-0080).

        Usa InvoicingService.invoices_of() en lugar de order.invoices.all() para incluir
        facturas multi-orden donde la FK principal apunta a otra OV pero las líneas sí
        cubren esta orden (escenario D1 de ADR-0081).
        """
        from billing.invoicing import InvoicingService
        from billing.models import Invoice

        note_types = (Invoice.DTEType.NOTA_CREDITO, Invoice.DTEType.NOTA_DEBITO)
        summary: dict = {"invoices": [], "notes": [], "deliveries": []}
        invoices = getattr(order, "_preloaded_invoices", None)
        if invoices is None:
            invoices = InvoicingService.invoices_of(order)
        for inv in invoices:
            summary["notes" if inv.dte_type in note_types else "invoices"].append(
                invoice_summary(inv)
            )
        for deliv in order.deliveries.all():
            if getattr(deliv, "related_note_id", None) is not None:
                continue
            summary["deliveries"].append(
                {
                    "id": deliv.id,
                    "display_id": deliv.display_id,
                    "status": deliv.status,
                    "date": deliv.delivery_date,
                }
            )
        return summary


class DraftCartSelector:
    @staticmethod
    def get_draft_by_id(draft_id: int):
        from .models import DraftCart

        return DraftCart.objects.select_related(
            "customer", "created_by", "last_modified_by", "pos_session", "locked_by"
        ).get(id=draft_id)

    @staticmethod
    def get_queryset_for_session(pos_session_id: int | None):
        from .models import DraftCart

        if not pos_session_id:
            return DraftCart.objects.none()

        return DraftCart.objects.filter(pos_session_id=pos_session_id).select_related(
            "customer", "created_by", "last_modified_by", "pos_session", "locked_by"
        )


class SaleDeliverySelector:
    @staticmethod
    def get_base_queryset():
        from .models import SaleDelivery

        return (
            SaleDelivery.objects.select_related("sale_order__customer", "warehouse", "related_note")
            .prefetch_related(
                "lines__product", "lines__uom", "lines__sale_line", "lines__stock_move"
            )
            .all()
        )


def invoice_summary(inv) -> dict:
    """Forma única de una factura/nota dentro del resumen de una orden (ADR-0083 U6)."""
    return {
        "id": inv.id,
        "display_id": inv.display_id,
        "number": inv.number or "",
        "dte_type": inv.dte_type,
        "dte_type_display": inv.get_dte_type_display(),
        "status": inv.status,
        "total": inv.total,
    }
