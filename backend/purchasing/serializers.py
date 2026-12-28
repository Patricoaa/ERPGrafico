from functools import cached_property

from rest_framework import serializers

from inventory.sellable import template_reason
from purchasing.selectors import PurchaseOrderSelector
from purchasing.services import PurchasingService

from .models import (
    PurchaseLine,
    PurchaseOrder,
    PurchaseReceipt,
    PurchaseReceiptLine,
    PurchaseReturn,
    PurchaseReturnLine,
)


class PurchaseLineSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_type = serializers.CharField(source="product.product_type", read_only=True)
    category_name = serializers.CharField(source="product.category.name", read_only=True)
    product_id = serializers.ReadOnlyField(source="product.id")
    quantity_pending = serializers.ReadOnlyField()
    uom_name = serializers.CharField(source="uom.name", read_only=True, allow_null=True)

    track_inventory = serializers.SerializerMethodField()
    has_bom = serializers.SerializerMethodField()

    # ADR-0253: lo anota el selector de lectura; `null` = esta respuesta no lo cargó.
    quantity_issued = serializers.DecimalField(
        source="issued_quantity", max_digits=10, decimal_places=2, read_only=True, default=None
    )

    class Meta:
        model = PurchaseLine
        fields = [
            "id",
            "product",
            "product_id",
            "product_name",
            "product_type",
            "category_name",
            "quantity",
            "uom",
            "uom_name",
            "unit_cost",
            "tax_rate",
            "subtotal",
            "quantity_received",
            "quantity_invoiced",
            "quantity_issued",
            "quantity_pending",
            "track_inventory",
            "has_bom",
        ]
        read_only_fields = [
            "subtotal",
            "quantity_received",
            "quantity_invoiced",
            "quantity_pending",
        ]

    def get_track_inventory(self, obj):
        return obj.product.track_inventory if obj.product else False

    def get_has_bom(self, obj):
        return obj.product.has_bom if obj.product else False

    def validate(self, data):
        product, uom = data.get("product"), data.get("uom")
        if product and (reason := template_reason(product)):
            raise serializers.ValidationError({"product": reason})
        if product and uom:
            from inventory.services import UoMService

            if not product.uom:
                raise serializers.ValidationError(
                    {"product": f"El producto '{product.name}' debe tener UoM base."}
                )
            if not UoMService.validate_uom_compatibility(product.uom, uom):
                raise serializers.ValidationError(
                    {
                        "uom": (
                            f"La unidad '{uom.name}' no es compatible "
                            f"con '{product.uom.category.name}'."
                        )
                    }
                )
        return data


class PurchaseOrderSerializer(serializers.ModelSerializer):
    lines = serializers.SerializerMethodField()
    supplier_name = serializers.CharField(source="supplier.name", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    total_paid = serializers.SerializerMethodField()
    # ADR-0084: eje de pago separado del estado del documento (UNPAID · PARTIAL · PAID)
    payment_status = serializers.CharField(read_only=True)
    pending_amount = serializers.SerializerMethodField()
    is_invoiced = serializers.SerializerMethodField()
    invoice_details = serializers.SerializerMethodField()
    serialized_payments = serializers.SerializerMethodField()
    payment_method_ref_name = serializers.CharField(
        source="payment_method_ref.name", read_only=True, allow_null=True
    )
    payment_method_ref_method_type = serializers.CharField(
        source="payment_method_ref.method_type", read_only=True, allow_null=True
    )
    work_order_number = serializers.CharField(
        source="work_order.number", read_only=True, allow_null=True
    )
    # ADR-0257: el asistente completa el borrador con los datos del contrato
    subscription_invoice_type = serializers.CharField(
        source="subscription.default_invoice_type", read_only=True, default=None
    )
    # ADR-0083 U6: resumen tipado (reemplaza `related_documents`)
    invoices = serializers.SerializerMethodField()
    notes = serializers.SerializerMethodField()
    receipts = serializers.SerializerMethodField()
    actual_receipt_date = serializers.SerializerMethodField()

    display_id = serializers.CharField(read_only=True)

    class Meta:
        model = PurchaseOrder
        fields = [
            "id",
            "number",
            "display_id",
            "supplier",
            "supplier_name",
            "warehouse",
            "warehouse_name",
            "date",
            "status",
            "status_display",
            "receiving_status",
            "invoicing_status",
            "receipt_date",
            "notes",
            "total_net",
            "total_tax",
            "total",
            "total_paid",
            "pending_amount",
            "payment_status",
            "is_invoiced",
            "invoice_details",
            "serialized_payments",
            "payment_method",
            "payment_method_ref_name",
            "payment_method_ref_method_type",
            "work_order",
            "work_order_number",
            "subscription",
            "subscription_period",
            "subscription_invoice_type",
            "invoices",
            "notes",
            "receipts",
            "lines",
            "created_at",
            "updated_at",
            "actual_receipt_date",
        ]
        read_only_fields = [
            "id",
            "number",
            "status",
            "receiving_status",
            "invoicing_status",
            "total_net",
            "total_tax",
            "total",
            "subscription",
            "subscription_period",
        ]

    def get_total_paid(self, obj):
        return obj.total_paid

    def get_pending_amount(self, obj):
        # Calculate base total from Primary Invoices (Factura/Boleta) OR PO Total
        # We exclude Notes (NC/ND) to keep the PO Hub status pure.
        # Use python iteration over prefetched obj.invoices.all()
        primary_invoices = [
            inv
            for inv in obj.invoices.all()
            if inv.dte_type in ["FACTURA", "BOLETA", "PURCHASE_INV"] and inv.status != "CANCELLED"
        ]

        if primary_invoices:
            base_total = sum(inv.total for inv in primary_invoices)
        else:
            base_total = obj.total

        return base_total - self.get_total_paid(obj)

    # One instance per response: DRF rebuilds a ModelSerializer's fields for every new instance,
    # which per order costs far more than serializing the rows themselves.
    @cached_property
    def _payment_serializer(self):
        from treasury.serializers import TreasuryMovementSerializer

        return TreasuryMovementSerializer()

    @cached_property
    def _line_serializer(self):
        return PurchaseLineSerializer()

    def get_serialized_payments(self, obj):
        return [
            self._payment_serializer.to_representation(payment) for payment in obj.payments.all()
        ]

    def get_is_invoiced(self, obj):
        from billing.models import Invoice

        return any(
            inv.dte_type
            in [
                Invoice.DTEType.FACTURA,
                Invoice.DTEType.BOLETA,
                Invoice.DTEType.PURCHASE_INV,
            ]
            for inv in obj.invoices.all()
        )

    def get_invoice_details(self, obj):
        return PurchaseOrderSelector.get_invoice_details(obj)

    def _summary(self, obj) -> dict:
        cache = self.context.setdefault("_document_summary", {})
        if obj.pk not in cache:
            cache[obj.pk] = PurchaseOrderSelector.get_document_summary(obj)
        return cache[obj.pk]

    def get_invoices(self, obj):
        return self._summary(obj)["invoices"]

    def get_notes(self, obj):
        return self._summary(obj)["notes"]

    def get_receipts(self, obj):
        return self._summary(obj)["receipts"]

    def get_actual_receipt_date(self, obj):
        confirmed_receipts = [
            r for r in obj.receipts.all() if r.status == PurchaseReceipt.Status.CONFIRMED
        ]
        if not confirmed_receipts:
            return None
        confirmed_receipts.sort(key=lambda r: r.receipt_date)
        return confirmed_receipts[0].receipt_date.isoformat()

    def get_lines(self, obj):
        # Only include original lines (not those from notes)
        lines = [line for line in obj.lines.all() if getattr(line, "related_note_id", None) is None]
        return [self._line_serializer.to_representation(line) for line in lines]


class WritePurchaseOrderSerializer(serializers.ModelSerializer):
    lines = PurchaseLineSerializer(many=True)
    payment_method_id = serializers.IntegerField(required=False, allow_null=True, write_only=True)

    class Meta:
        model = PurchaseOrder
        fields = [
            "id",
            "supplier",
            "warehouse",
            "work_order",
            "notes",
            "lines",
            "supplier_reference",
            "payment_method",
            "payment_method_id",
        ]
        read_only_fields = ["id", "number", "status"]

    def create(self, validated_data):
        return PurchasingService.create_purchase_order(validated_data)

    def update(self, instance, validated_data):
        return PurchasingService.update_purchase_order(instance, validated_data)


class PurchaseReceiptLineSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_code = serializers.CharField(source="product.code", read_only=True)
    uom_name = serializers.CharField(source="uom.name", read_only=True)
    # Movimiento de stock como DocumentRef (ADR-0086): el frontend abre su ficha (`open`, ADR-0168).
    stock_move_document = serializers.SerializerMethodField()

    class Meta:
        model = PurchaseReceiptLine
        fields = "__all__"

    def get_stock_move_document(self, obj):
        if not obj.stock_move_id:
            return None
        from core.documents import build_ref

        user = getattr(self.context.get("request"), "user", None)
        return build_ref(obj.stock_move, user, "inventory.stockmove", navigational=True)


class PurchaseReceiptSerializer(serializers.ModelSerializer):
    display_id = serializers.CharField(read_only=True)
    lines = PurchaseReceiptLineSerializer(many=True, read_only=True)
    purchase_order_number = serializers.CharField(source="purchase_order.number", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    supplier_name = serializers.CharField(source="purchase_order.supplier.name", read_only=True)
    supplier_id = serializers.IntegerField(source="purchase_order.supplier_id", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    receipt_type = serializers.SerializerMethodField()
    related_note_display = serializers.SerializerMethodField()
    # Suma de las líneas, anotada por el selector (la recepción no guarda costo propio).
    total_cost = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    # Orden de compra como DocumentRef (ADR-0086): el frontend abre su ficha (`open`, ADR-0168).
    purchase_order_document = serializers.SerializerMethodField()

    class Meta:
        model = PurchaseReceipt
        fields = "__all__"
        read_only_fields = ["id", "number", "status"]

    def get_receipt_type(self, obj):
        return "debit_note" if obj.related_note_id else "normal"

    def get_related_note_display(self, obj):
        if obj.related_note_id and obj.related_note:
            return obj.related_note.display_id
        return None

    def get_purchase_order_document(self, obj):
        if not obj.purchase_order_id:
            return None
        from core.documents import build_ref

        user = getattr(self.context.get("request"), "user", None)
        return build_ref(obj.purchase_order, user, "purchasing.purchaseorder", navigational=True)


class PurchaseReturnLineSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_code = serializers.CharField(source="product.code", read_only=True)
    uom_name = serializers.CharField(source="uom.name", read_only=True)
    # Movimiento de stock como DocumentRef (ADR-0086): el frontend abre su ficha (`open`, ADR-0168).
    stock_move_document = serializers.SerializerMethodField()

    class Meta:
        model = PurchaseReturnLine
        fields = "__all__"

    def get_stock_move_document(self, obj):
        if not obj.stock_move_id:
            return None
        from core.documents import build_ref

        user = getattr(self.context.get("request"), "user", None)
        return build_ref(obj.stock_move, user, "inventory.stockmove", navigational=True)


class PurchaseReturnSerializer(serializers.ModelSerializer):
    display_id = serializers.CharField(read_only=True)
    lines = PurchaseReturnLineSerializer(many=True, read_only=True)
    purchase_order_number = serializers.CharField(source="purchase_order.number", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    supplier_name = serializers.CharField(source="purchase_order.supplier.name", read_only=True)
    supplier_id = serializers.IntegerField(source="purchase_order.supplier_id", read_only=True)
    # Orden de compra como DocumentRef (ADR-0086): el frontend abre su ficha (`open`, ADR-0168).
    purchase_order_document = serializers.SerializerMethodField()

    class Meta:
        model = PurchaseReturn
        fields = "__all__"
        read_only_fields = ["id", "number", "status"]

    def get_purchase_order_document(self, obj):
        if not obj.purchase_order_id:
            return None
        from core.documents import build_ref

        user = getattr(self.context.get("request"), "user", None)
        return build_ref(obj.purchase_order, user, "purchasing.purchaseorder", navigational=True)


class NoteCreationSerializer(serializers.Serializer):
    note_type = serializers.ChoiceField(
        choices=[("NOTA_CREDITO", "Nota de Crédito"), ("NOTA_DEBITO", "Nota de Débito")]
    )
    amount_net = serializers.DecimalField(max_digits=14, decimal_places=2)
    amount_tax = serializers.DecimalField(max_digits=14, decimal_places=2)
    document_number = serializers.CharField(max_length=50)
    document_date = serializers.DateField(required=False, allow_null=True)
    original_invoice_id = serializers.IntegerField(required=False, allow_null=True)
    return_items = serializers.ListField(
        child=serializers.DictField(), required=False, allow_empty=True
    )

    def validate(self, data):
        if data["amount_net"] < 0 or data["amount_tax"] < 0:
            raise serializers.ValidationError("Los montos no pueden ser negativos.")
        return data
