from decimal import ROUND_CEILING, Decimal

from django.core.exceptions import ValidationError

from inventory.product_traits import is_deliverable
from inventory.services import UoMService


class NoteWorkflowSelector:
    @staticmethod
    def get_queryset_from_request(view, request):
        from billing.note_workflow import NoteWorkflow

        qs = NoteWorkflow.objects.select_related(
            "invoice", "corrected_invoice", "sale_order", "purchase_order", "created_by"
        ).all()

        sale_order_id = request.query_params.get("sale_order_id")
        purchase_order_id = request.query_params.get("purchase_order_id")
        stage = request.query_params.get("stage")

        if sale_order_id:
            qs = qs.filter(sale_order_id=sale_order_id)
        if purchase_order_id:
            qs = qs.filter(purchase_order_id=purchase_order_id)
        if stage:
            qs = qs.filter(current_stage=stage)

        return qs


def _base_quantities(lines) -> dict[int, Decimal]:
    """Suma por producto de líneas con `quantity` y `uom`, en la unidad base del producto."""
    totals: dict[int, Decimal] = {}
    for line in lines:
        base_uom = line.product.uom
        quantity = UoMService.convert_quantity(line.quantity, line.uom or base_uom, base_uom)
        totals[line.product_id] = totals.get(line.product_id, Decimal("0")) + quantity
    return totals


class InvoiceSelectorExt:
    @staticmethod
    def get_queryset_from_request(view, request):

        from .models import Invoice

        # groups/ (ADR-0158 §7) must see the same filtered list as `list`.
        is_list = view.action in [
            "list",
            "groups",
            "debit_notes_list",
            "credit_notes_list",
            "unpaid_invoices",
            "dashboard_stats",
        ]

        if is_list:
            qs = Invoice.objects.select_related(
                "contact",
                "sale_order__customer",
                "purchase_order__supplier",
                "journal_entry",
            ).prefetch_related(
                "payments__allocations",
                "payment_allocations__treasury_movement",
                "lines__product",
            )
        else:
            qs = Invoice.objects.select_related(
                "contact",
                "journal_entry",
                "sale_order__customer",
                "purchase_order__supplier",
                "corrected_invoice",
            )
        if is_list:
            d_type = request.query_params.get("document_type")
            inv_type = request.query_params.get("invoice_type")
            is_purch = request.query_params.get("is_purchase")
            stat = request.query_params.get("status")
            part = request.query_params.get("partner")
            df = request.query_params.get("date_from")
            dt = request.query_params.get("date_to")
            is_boleta = request.query_params.get("is_boleta")
            if d_type:
                qs = qs.filter(document_type=d_type)
            if inv_type:
                qs = qs.filter(invoice_type=inv_type)
            if is_purch:
                if is_purch.lower() == "true":
                    qs = qs.filter(purchase_order__isnull=False)
                else:
                    qs = qs.filter(sale_order__isnull=False)
            if stat:
                qs = qs.filter(status=stat)
            if part:
                qs = qs.filter(partner_id=part)
            from django.utils.dateparse import parse_date

            if df and (d := parse_date(df)):
                qs = qs.filter(date__gte=d)
            if dt and (d := parse_date(dt)):
                qs = qs.filter(date__lte=d)
            if is_boleta:
                qs = (
                    qs.filter(document_type__in=["39", "41"])
                    if is_boleta.lower() == "true"
                    else qs.exclude(document_type__in=["39", "41"])
                )
        return qs.order_by("-date", "-id")

    @staticmethod
    def get_serialized_payments(invoice):
        from treasury.serializers import TreasuryMovementSerializer

        payments = invoice.payments.select_related("journal_entry", "account").order_by("date")
        return TreasuryMovementSerializer(payments, many=True).data

    @staticmethod
    def _add_net_amounts(invoice, invoice_lines, data):
        """
        Neto por línea para la ficha documental (ADR-0083/0084). Las facturas de venta son
        gross-first (líneas brutas): se reparte `total_net` (suma exacta, allocate_line_nets).
        Las de compra ya son netas.
        """
        from decimal import Decimal

        from core.strategies.totals import allocate_line_nets

        if invoice.is_sale_document():
            nets = allocate_line_nets(invoice, invoice_lines)
        else:
            nets = {il.pk: Decimal(il.subtotal or 0) for il in invoice_lines}
        for il, item in zip(invoice_lines, data, strict=True):
            net = nets.get(il.pk, Decimal("0"))
            item["subtotal_net"] = str(net)
            item["unit_price_net"] = (
                str((net / il.quantity).quantize(Decimal("0.01"))) if il.quantity else "0"
            )

    @staticmethod
    def get_lines(invoice):
        """
        Líneas de la factura (ADR-0081). Forma compatible con el contrato previo: cada ítem
        es la línea de orden que factura (`id` = id de la línea de OV/OC, lo usa el flujo de
        notas hasta GAP-14) con `quantity`/`subtotal` de la factura y `invoice_line_id`.
        """
        from purchasing.serializers import PurchaseLineSerializer
        from sales.serializers import SaleLineSerializer

        invoice_lines = list(
            invoice.lines.select_related(
                "sale_line__order", "purchase_line__order", "product__uom", "uom"
            )
        )
        if invoice_lines:
            data = []
            for il in invoice_lines:
                order_ref = None
                order_id = None
                order_display = None
                if il.sale_line_id:
                    item = dict(SaleLineSerializer(il.sale_line).data)
                    order = il.sale_line.order
                    if order:
                        order_id = order.id
                        order_display = order.display_id
                        order_ref = {
                            "label": "sales.saleorder",
                            "id": order.id,
                            "display": order.display_id,
                        }
                elif il.purchase_line_id:
                    item = dict(PurchaseLineSerializer(il.purchase_line).data)
                    order = il.purchase_line.order
                    if order:
                        order_id = order.id
                        order_display = order.display_id
                        order_ref = {
                            "label": "purchasing.purchaseorder",
                            "id": order.id,
                            "display": order.display_id,
                        }
                else:
                    prod = il.product
                    item = {
                        "id": il.id,
                        "product": il.product_id,
                        "product_id": il.product_id,
                        "product_name": il.description,
                        "description": il.description,
                        "product_type": prod.product_type if prod else None,
                        "track_inventory": bool(
                            prod and prod.track_inventory and prod.strategy.allows_stock_moves
                        ),
                        "unit_price": il.unit_price,
                        "tax_rate": il.tax_rate,
                    }
                    if invoice.sale_order_id:
                        order_id = invoice.sale_order_id
                        order_display = invoice.sale_order.display_id
                        order_ref = {
                            "label": "sales.saleorder",
                            "id": order_id,
                            "display": order_display,
                        }
                    elif invoice.purchase_order_id:
                        order_id = invoice.purchase_order_id
                        order_display = invoice.purchase_order.display_id
                        order_ref = {
                            "label": "purchasing.purchaseorder",
                            "id": order_id,
                            "display": order_display,
                        }
                item.update(
                    {
                        "id": item.get("id") or il.id,
                        "unit_price": item.get("unit_price")
                        if item.get("unit_price") is not None
                        else (
                            il.unit_price if il.unit_price is not None else item.get("unit_cost")
                        ),
                        "invoice_line_id": il.id,
                        "corrected_line": il.corrected_line_id,
                        "quantity": il.quantity,
                        "subtotal": il.subtotal,
                        "discount_amount": il.discount_amount,
                        "delivery_line": il.delivery_line_id,
                        "receipt_line": il.receipt_line_id,
                        "order": order_ref,
                        "order_id": order_id,
                        "order_display": order_display,
                    }
                )
                data.append(item)
            InvoiceSelectorExt._add_net_amounts(invoice, invoice_lines, data)
            if invoice.dte_type == invoice.DTEType.NOTA_CREDITO:
                InvoiceSelectorExt._apply_returned_quantities(invoice, invoice_lines, data)
            return data

        # Legacy (facturas aún sin backfill): notas → sus propias líneas; resto → orden completa.
        is_note = invoice.dte_type in (invoice.DTEType.NOTA_CREDITO, invoice.DTEType.NOTA_DEBITO)
        if invoice.sale_order_id:
            lines = invoice.sale_order.lines.all()
            lines = (
                lines.filter(related_note=invoice)
                if is_note
                else lines.filter(related_note__isnull=True)
            )
            data = SaleLineSerializer(lines, many=True).data
            order_ref = {
                "label": "sales.saleorder",
                "id": invoice.sale_order_id,
                "display": invoice.sale_order.display_id,
            }
            for row in data:
                row["order"] = order_ref
                row["order_id"] = invoice.sale_order_id
                row["order_display"] = invoice.sale_order.display_id
            return data
        if invoice.purchase_order_id:
            lines = invoice.purchase_order.lines.all()
            lines = (
                lines.filter(related_note=invoice)
                if is_note
                else lines.filter(related_note__isnull=True)
            )
            data = PurchaseLineSerializer(lines, many=True).data
            order_ref = {
                "label": "purchasing.purchaseorder",
                "id": invoice.purchase_order_id,
                "display": invoice.purchase_order.display_id,
            }
            for row in data:
                row["order"] = order_ref
                row["order_id"] = invoice.purchase_order_id
                row["order_display"] = invoice.purchase_order.display_id
                if "unit_price" not in row or row["unit_price"] is None:
                    row["unit_price"] = row.get("unit_cost")
            return data
        return []

    @staticmethod
    def returned_base_quantities(note) -> dict[int, Decimal]:
        """Lo devuelto contra una NC por producto, en la unidad base del producto."""
        if note.sale_order_id:
            from sales.models import SaleReturnLine as ReturnLine
        else:
            from purchasing.models import PurchaseReturnLine as ReturnLine

        return _base_quantities(
            ReturnLine.objects.filter(return_doc__credit_note=note)
            .exclude(return_doc__status="CANCELLED")
            .select_related("uom", "product__uom")
        )

    @staticmethod
    def validate_return_within_note(note, product_ids) -> None:
        """Lo devuelto contra una NC no supera lo acreditado, comparado en unidad base (#972)."""
        credited = _base_quantities(
            note.lines.exclude(product=None).select_related("uom", "product__uom")
        )
        returned = InvoiceSelectorExt.returned_base_quantities(note)
        for product_id in product_ids:
            limit = credited.get(product_id)
            if limit is not None and returned.get(product_id, 0) > limit:
                raise ValidationError(
                    f"La cantidad total a devolver ({returned[product_id]:g}) excede la cantidad "
                    f"autorizada en la Nota de Crédito ({limit:g}) del producto ID {product_id}."
                )

    @staticmethod
    def _apply_returned_quantities(note, invoice_lines, data):
        """En una NC lo procesado de cada línea es lo devuelto por ella, no lo despachado."""
        field = "quantity_delivered" if note.sale_order_id else "quantity_received"
        returned = InvoiceSelectorExt.returned_base_quantities(note)
        # La devolución no guarda qué línea de la nota devuelve: con el producto repetido, lo
        # devuelto llena las líneas en orden y la última se queda con el sobrante (#968).
        products = [line.product_id for line in invoice_lines]
        for index, (item, line) in enumerate(zip(data, invoice_lines, strict=True)):
            left = returned.get(line.product_id, Decimal("0"))
            is_last = line.product_id not in products[index + 1 :]
            uom = line.uom or (line.product.uom if line.product else None)
            factor = uom.ratio / line.product.uom.ratio if line.product else Decimal("1")
            taken = left if is_last else min(left, line.quantity * factor)
            # Hacia arriba: lo pendiente que se muestra nunca supera lo que se puede devolver.
            item[field] = (taken / factor).quantize(Decimal("0.01"), ROUND_CEILING)
            returned[line.product_id] = left - taken

    @staticmethod
    def check_folio_uniqueness(
        *,
        number: str,
        dte_type: str,
        exclude_id: int | None = None,
        contact_id: int | None = None,
        is_purchase: bool = False,
    ) -> dict:
        if not number or number == "Draft" or number.strip() == "":
            return {"is_unique": True, "message": "OK"}

        from .models import Invoice

        query = Invoice.objects.filter(number=number, dte_type=dte_type)

        if exclude_id:
            query = query.exclude(id=exclude_id)

        if is_purchase:
            query = query.filter(purchase_order__isnull=False)
            if contact_id:
                query = query.filter(contact_id=contact_id)
        else:
            query = query.filter(sale_order__isnull=False)

        existing = query.first()

        if existing:
            doc_origin = "compra" if is_purchase else "venta"
            partner_name = (
                existing.contact.name
                if existing.contact
                else (existing.sale_order.customer.name if existing.sale_order else "Unknown")
            )

            return {
                "is_unique": False,
                "message": f"El folio {number} ya ha sido utilizado en otro documento de {doc_origin}.",
                "existing_invoice": {
                    "id": existing.id,
                    "number": existing.number,
                    "date": existing.date.isoformat() if existing.date else None,
                    "partner_name": partner_name,
                    "total": float(existing.total),
                },
            }

        return {"is_unique": True, "message": "Folio disponible"}

    @staticmethod
    def get_cancel_impact(invoice) -> dict:
        from .models import Invoice

        is_purchase_doc = invoice.purchase_order_id is not None or not invoice.is_sale_document()
        return {
            "invoice_status": invoice.status,
            "has_folio": bool(invoice.number and invoice.number != "Draft"),
            "is_sale_document": not is_purchase_doc,
            "journal_entry_status": invoice.journal_entry.status if invoice.journal_entry else None,
            "payments": [
                {"id": p.id, "amount": str(p.amount), "status": p.status}
                for p in invoice.payments.all()
            ],
            "action": "cancel" if invoice.status == Invoice.Status.DRAFT else "annul",
        }


class InvoiceableLinesSelector:
    """
    Líneas pendientes de facturar (ADR-0081, M4b): por cliente/proveedor u órdenes, con las
    entregas confirmadas de cada línea y lo ya facturado contra ellas (D1.1, D1.2).
    """

    @staticmethod
    def list(side: str, partner_id=None, order_ids=None) -> list[dict]:
        from collections import defaultdict

        from django.db.models import Prefetch, Sum

        from .invoicing import PRIMARY_DTE_TYPES
        from .models import Invoice, InvoiceLine

        is_sale = side == "sale"
        if is_sale:
            from sales.models import SaleDeliveryLine as FulfilLine
            from sales.models import SaleLine as Line
            from sales.models import SaleOrder as Order

            partner_field, line_field, fulfil_field, doc_field = (
                "customer",
                "sale_line",
                "delivery_line",
                "delivery",
            )
        else:
            from purchasing.models import PurchaseLine as Line
            from purchasing.models import PurchaseOrder as Order
            from purchasing.models import PurchaseReceiptLine as FulfilLine

            partner_field, line_field, fulfil_field, doc_field = (
                "supplier",
                "purchase_line",
                "receipt_line",
                "receipt",
            )

        orders = Order.objects.exclude(status__in=["DRAFT", "CANCELLED"]).exclude(
            invoicing_status=Order.InvoicingStatus.INVOICED
        )
        if partner_id:
            orders = orders.filter(**{f"{partner_field}_id": partner_id})
        if order_ids:
            orders = orders.filter(pk__in=order_ids)
        if not partner_id and not order_ids:
            return []

        active = InvoiceLine.objects.filter(invoice__dte_type__in=PRIMARY_DTE_TYPES).exclude(
            invoice__status=Invoice.Status.CANCELLED
        )
        orders = list(
            orders.order_by("id").prefetch_related(
                Prefetch(
                    "lines",
                    queryset=Line.objects.filter(related_note__isnull=True)
                    .select_related("product")
                    .order_by("id"),
                    to_attr="invoiceable_lines",
                )
            )
        )
        line_ids = [line.pk for order in orders for line in order.invoiceable_lines]
        invoiced_by_fulfil = dict(
            active.filter(**{f"{fulfil_field}__{line_field}__in": line_ids})
            .values_list(fulfil_field)
            .annotate(t=Sum("quantity"))
        )
        fulfil_by_line = defaultdict(list)
        for fulfil in (
            FulfilLine.objects.filter(
                **{f"{line_field}__in": line_ids, f"{doc_field}__status": "CONFIRMED"}
            )
            .select_related(doc_field, "uom", f"{line_field}__uom")
            .order_by("id")
        ):
            fulfil_by_line[getattr(fulfil, f"{line_field}_id")].append(fulfil)

        result = []
        for order in orders:
            lines = []
            for line in order.invoiceable_lines:
                pending = line.quantity - line.quantity_invoiced
                if pending <= 0:
                    continue
                fulfillments = []
                for fulfil in fulfil_by_line[line.pk]:
                    # En la unidad del pedido, que es la de `pending` y la que se factura.
                    delivered = abs(fulfil.quantity_in_order_unit)
                    invoiced = invoiced_by_fulfil.get(fulfil.pk, 0)
                    fulfillments.append(
                        {
                            "id": fulfil.pk,
                            "document_id": getattr(fulfil, f"{doc_field}_id"),
                            "document_display": getattr(fulfil, doc_field).display_id,
                            "date": getattr(getattr(fulfil, doc_field), f"{doc_field}_date", None),
                            "delivered": delivered,
                            "invoiced": invoiced,
                            "pending": delivered - invoiced,
                        }
                    )
                lines.append(
                    {
                        "id": line.pk,
                        "product_id": line.product_id,
                        "description": getattr(line, "description", "")
                        or (line.product.name if line.product else ""),
                        "quantity": line.quantity,
                        "quantity_invoiced": line.quantity_invoiced,
                        "pending": pending,
                        "deliverable": bool(line.product and is_deliverable(line.product)),
                        "fulfillments": fulfillments,
                    }
                )
            if lines:
                result.append(
                    {
                        "order_id": order.pk,
                        "display_id": order.display_id,
                        "partner_id": getattr(order, f"{partner_field}_id"),
                        "invoicing_status": order.invoicing_status,
                        "lines": lines,
                    }
                )
        return result
