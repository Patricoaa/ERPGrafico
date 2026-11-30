from decimal import Decimal

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from core.serializers import AttachmentSerializer

from .models import Invoice


class InvoiceListSerializer(serializers.ModelSerializer):
    """Lightweight serializer for Invoice list views.
    Omits heavy nested serialization (sale_order_detail, work_orders, adjustments)
    that trigger N+1 queries. Lines are prefetched in InvoiceSelectorExt."""

    dte_type_display = serializers.CharField(source="get_dte_type_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    payment_method_display = serializers.CharField(
        source="get_payment_method_display", read_only=True
    )
    sale_order_number = serializers.CharField(
        source="sale_order.number", read_only=True, allow_null=True
    )
    purchase_order_number = serializers.CharField(
        source="purchase_order.number", read_only=True, allow_null=True
    )
    partner_name = serializers.SerializerMethodField()
    partner_tax_id = serializers.CharField(source="partner_display_tax_id", read_only=True)
    partner_id = serializers.SerializerMethodField()
    # ADR-0084: eje de pago separado del estado del documento (UNPAID · PARTIAL · PAID)
    payment_status = serializers.CharField(read_only=True)
    pending_amount = serializers.SerializerMethodField()
    is_tax_exempt = serializers.ReadOnlyField()
    is_sale_document = serializers.ReadOnlyField()
    # Canonical identifier with DTE-aware prefix (e.g. "FACV-42", "BOL-5")
    display_id = serializers.ReadOnlyField()
    # Card detail lines — prefetched in InvoiceSelectorExt (zero N+1)
    lines = serializers.SerializerMethodField()

    class Meta:
        model = Invoice
        fields = [
            "id",
            "display_id",
            "dte_type",
            "dte_type_display",
            "sii_document_code",
            "number",
            "date",
            "sale_order",
            "purchase_order",
            "contact",
            "status",
            "status_display",
            "payment_method",
            "payment_method_display",
            "total_net",
            "total_tax",
            "total_discount_amount",
            "total",
            "sale_order_number",
            "purchase_order_number",
            "partner_name",
            "partner_tax_id",
            "partner_id",
            "pending_amount",
            "payment_status",
            "is_tax_exempt",
            "is_sale_document",
            "lines",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id", "number", "status", "total_net", "total_tax", "total",
        ]

    def get_partner_name(self, obj):
        return obj.partner_display_name

    def get_partner_id(self, obj):
        if obj.sale_order and obj.sale_order.customer:
            return obj.sale_order.customer.id
        if obj.purchase_order and obj.purchase_order.supplier:
            return obj.purchase_order.supplier.id
        if obj.contact:
            return obj.contact.id
        return None

    def get_pending_amount(self, obj):
        return obj.pending_amount

    def get_lines(self, obj):
        """Returns lightweight line items for card detail display (prefetched, zero N+1)."""
        return [
            {
                "quantity": float(line.quantity),
                "product_name": (
                    line.product.name if line.product_id else line.description
                ) or line.description,
            }
            for line in obj.lines.all()
        ]

class InvoiceSummarySerializer(InvoiceListSerializer):
    """Flat invoice row for document listings that never show line detail (F29
    documents, P1-4): without ``lines``, so it needs no line prefetch."""

    lines = None

    class Meta(InvoiceListSerializer.Meta):
        fields = [f for f in InvoiceListSerializer.Meta.fields if f != "lines"]


class InvoiceWriteSerializer(serializers.ModelSerializer):
    """Optimized serializer for create and update views.
    Omits all computed and related read-only fields."""

    class Meta:
        model = Invoice
        fields = [
            "id",
            "dte_type",
            "sii_document_code",
            "number",
            "document_attachment",
            "date",
            "sale_order",
            "purchase_order",
            "corrected_invoice",
            "contact",
            "status",
            "payment_method",
            "total_net",
            "total_tax",
            "total_discount_amount",
            "total",
            "journal_entry",
            "tax_period_closed",
        ]
        read_only_fields = [
            "id",
            "number",
            "status",
            "total_net",
            "total_tax",
            "total",
            "journal_entry",
            "tax_period_closed",
        ]

    def validate(self, attrs):
        if self.instance and not any(
            field in attrs for field in ("dte_type", "sale_order", "purchase_order")
        ):
            return attrs

        dte_type = attrs.get("dte_type", getattr(self.instance, "dte_type", None))
        sale_order = attrs.get("sale_order", getattr(self.instance, "sale_order_id", None))
        purchase_order = attrs.get(
            "purchase_order", getattr(self.instance, "purchase_order_id", None)
        )
        if not dte_type:
            return attrs

        if sale_order and purchase_order:
            raise serializers.ValidationError(
                "Una DTE no puede pertenecer simultáneamente a una orden de venta y compra."
            )

        from billing.dte_policy import validate_configured_dte_type

        # Invoice.is_sale_document classifies standalone DTEs as sales documents.
        side = "emit" if sale_order or not purchase_order else "receive"
        try:
            validate_configured_dte_type(side=side, dte_type=dte_type)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"dte_type": exc.messages}) from exc
        return attrs

class InvoiceSerializer(serializers.ModelSerializer):
    attachments = AttachmentSerializer(many=True, read_only=True)
    dte_type_display = serializers.CharField(source="get_dte_type_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    payment_method_display = serializers.CharField(
        source="get_payment_method_display", read_only=True
    )

    sale_order_number = serializers.CharField(
        source="sale_order.number", read_only=True, allow_null=True
    )
    purchase_order_number = serializers.CharField(
        source="purchase_order.number", read_only=True, allow_null=True
    )
    po_receiving_status = serializers.CharField(
        source="purchase_order.receiving_status", read_only=True, allow_null=True
    )
    partner_name = serializers.SerializerMethodField()
    partner_tax_id = serializers.CharField(source="partner_display_tax_id", read_only=True)
    partner_id = serializers.SerializerMethodField()
    lines = serializers.SerializerMethodField()
    # ADR-0084: eje de pago separado del estado del documento (UNPAID · PARTIAL · PAID)
    payment_status = serializers.CharField(read_only=True)
    pending_amount = serializers.SerializerMethodField()
    serialized_payments = serializers.SerializerMethodField()
    adjustments = serializers.SerializerMethodField()
    corrected_invoice = serializers.SerializerMethodField()
    order_delivery_status = serializers.SerializerMethodField()
    work_orders = serializers.SerializerMethodField()
    # Documento de origen como DocumentRef (ADR-0086): el frontend abre su ficha (`open`, ADR-0168).
    origin_document = serializers.SerializerMethodField()
    is_tax_exempt = serializers.ReadOnlyField()
    pos_session = serializers.IntegerField(
        source="sale_order.pos_session_id", read_only=True, allow_null=True
    )
    sale_order_detail = serializers.SerializerMethodField()
    is_sale_document = serializers.ReadOnlyField()
    # Canonical identifier with DTE-aware prefix (e.g. "FACV-42", "BOL-5")
    display_id = serializers.ReadOnlyField()

    class Meta:
        model = Invoice
        fields = [
            "id",
            "display_id",
            "dte_type",
            "dte_type_display",
            "sii_document_code",
            "number",
            "document_attachment",
            "date",
            "sale_order",
            "purchase_order",
            "corrected_invoice",
            "contact",
            "status",
            "status_display",
            "payment_method",
            "payment_method_display",
            "total_net",
            "total_tax",
            "total_discount_amount",
            "total",
            "journal_entry",
            "tax_period_closed",
            "created_at",
            "updated_at",
            "attachments",
            "sale_order_number",
            "purchase_order_number",
            "po_receiving_status",
            "partner_name",
            "partner_tax_id",
            "partner_id",
            "lines",
            "pending_amount",
            "payment_status",
            "serialized_payments",
            "adjustments",
            "order_delivery_status",
            "work_orders",
            "is_tax_exempt",
            "pos_session",
            "sale_order_detail",
            "is_sale_document",
            "origin_document",
        ]
        read_only_fields = [
            "id",
            "number",
            "status",
            "total_net",
            "total_tax",
            "total",
            "journal_entry",
            "tax_period_closed",
        ]

    def get_sale_order_detail(self, obj):
        if not obj.sale_order:
            return None
        from sales.serializers import SaleOrderSerializer
        return SaleOrderSerializer(obj.sale_order).data

    def get_serialized_payments(self, obj):
        from .selectors import InvoiceSelectorExt
        return InvoiceSelectorExt.get_serialized_payments(obj)

    def get_pending_amount(self, obj):
        return obj.pending_amount

    def get_lines(self, obj):
        from .selectors import InvoiceSelectorExt
        return InvoiceSelectorExt.get_lines(obj)

    def get_partner_name(self, obj):
        return obj.partner_display_name

    def get_partner_id(self, obj):
        if obj.sale_order and obj.sale_order.customer:
            return obj.sale_order.customer.id
        if obj.purchase_order and obj.purchase_order.supplier:
            return obj.purchase_order.supplier.id
        if obj.contact:
            return obj.contact.id
        return None

    def get_adjustments(self, obj):
        # Only Facturas/Boletas usually have adjustments (Notes correcting them)
        adjustments = obj.adjustments.all()
        return [
            {
                "id": a.id,
                "number": a.number,
                "dte_type": a.dte_type,
                "dte_type_display": a.get_dte_type_display(),
                "status": a.status,
                "total": float(a.total),
                "display_id": a.display_id,
            }
            for a in adjustments
        ]

    def get_corrected_invoice(self, obj):
        if not obj.corrected_invoice:
            return None
        return {
            "id": obj.corrected_invoice.id,
            "number": obj.corrected_invoice.number,
            "display_id": obj.corrected_invoice.display_id,
            "dte_type": obj.corrected_invoice.dte_type,
            "dte_type_display": obj.corrected_invoice.get_dte_type_display(),
        }

    def get_origin_document(self, obj):
        from core.documents import build_ref

        user = getattr(self.context.get("request"), "user", None)
        if obj.corrected_invoice_id:
            return build_ref(obj.corrected_invoice, user, "billing.invoice")
        if obj.sale_order_id:
            return build_ref(obj.sale_order, user, "sales.saleorder")
        if obj.purchase_order_id:
            return build_ref(obj.purchase_order, user, "purchasing.purchaseorder")
        return None

    def get_order_delivery_status(self, obj):
        if obj.sale_order:
            return obj.sale_order.delivery_status
        if obj.purchase_order:
            return obj.purchase_order.receiving_status
        return None

    def get_work_orders(self, obj):
        # Only include Work Orders for Debit Notes
        if obj.dte_type == Invoice.DTEType.NOTA_DEBITO:
            from production.serializers import WorkOrderSerializer

            ots = obj.work_orders.all()
            return WorkOrderSerializer(ots, many=True).data
        return []


class CreateInvoiceSerializer(serializers.Serializer):
    order_id = serializers.IntegerField()
    order_type = serializers.ChoiceField(choices=["sale", "purchase"])
    dte_type = serializers.ChoiceField(choices=Invoice.DTEType.choices)
    payment_method = serializers.ChoiceField(
        choices=Invoice.PaymentMethod.choices, default="CREDIT"
    )
    supplier_invoice_number = serializers.CharField(required=False, allow_blank=True)
    document_attachment = serializers.FileField(required=False, allow_null=True)
    issue_date = serializers.DateField(required=False, allow_null=True)
    status = serializers.ChoiceField(choices=Invoice.Status.choices, default=Invoice.Status.POSTED)


class InvoiceFromLinesItemSerializer(serializers.Serializer):
    order_line_id = serializers.IntegerField()
    quantity = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0.01"))
    # Línea de despacho (venta) o de recepción (compra) que se factura (D1.2)
    fulfillment_line_id = serializers.IntegerField(required=False, allow_null=True)


class InvoiceFromLinesSerializer(serializers.Serializer):
    """Factura parcial / multi-orden por cantidad (ADR-0081)."""

    side = serializers.ChoiceField(choices=["sale", "purchase"])
    dte_type = serializers.ChoiceField(choices=Invoice.DTEType.choices)
    items = InvoiceFromLinesItemSerializer(many=True, allow_empty=False)
    status = serializers.ChoiceField(choices=[Invoice.Status.DRAFT, Invoice.Status.POSTED], default=Invoice.Status.DRAFT)
    number = serializers.CharField(required=False, allow_blank=True, default="")
    date = serializers.DateField(required=False, allow_null=True)
    payment_method = serializers.ChoiceField(choices=Invoice.PaymentMethod.choices, default="CREDIT")
