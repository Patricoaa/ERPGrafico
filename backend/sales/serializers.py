from decimal import Decimal
from functools import cached_property

from rest_framework import serializers

from inventory.product_traits import is_stocked_goods
from inventory.sellable import unsellable_reason
from sales.fulfillment import fulfillment_mode_of
from sales.selectors import SaleOrderSelector
from sales.services import SalesService

from .models import (
    SaleDelivery,
    SaleDeliveryLine,
    SaleLine,
    SaleOrder,
    SaleReturn,
    SaleReturnLine,
    SalesSettings,
)


class SalesSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = SalesSettings
        fields = "__all__"


class SaleLineSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True, allow_null=True)
    product_type = serializers.SerializerMethodField()
    track_inventory = serializers.SerializerMethodField()
    manufacturable_quantity = serializers.SerializerMethodField()
    fulfillment_mode = serializers.SerializerMethodField()
    # The product's permission and default stages, so a draft's line can be re-resolved
    # on the client after its manufacturing data changes (ADR-0204).
    allows_immediate_delivery = serializers.BooleanField(
        source="product.allows_immediate_delivery", read_only=True, default=False
    )
    mfg_enable_prepress = serializers.BooleanField(
        source="product.mfg_enable_prepress", read_only=True, default=False
    )
    mfg_enable_press = serializers.BooleanField(
        source="product.mfg_enable_press", read_only=True, default=False
    )
    mfg_enable_postpress = serializers.BooleanField(
        source="product.mfg_enable_postpress", read_only=True, default=False
    )
    has_bom = serializers.SerializerMethodField()

    product_code = serializers.CharField(source="product.code", read_only=True, allow_null=True)
    product_id = serializers.ReadOnlyField(source="product.id")

    quantity_pending = serializers.ReadOnlyField()
    uom_name = serializers.CharField(source="uom.name", read_only=True, allow_null=True)
    description = serializers.CharField(required=False, allow_blank=True)

    # Explicitly define tax_rate to ensure it is writable and passed to validated_data
    tax_rate = serializers.DecimalField(
        max_digits=5, decimal_places=2, required=False, default=19.00
    )

    # ADR-0253: lo anota el selector de lectura; `null` = esta respuesta no lo cargó.
    quantity_issued = serializers.DecimalField(
        source="issued_quantity", max_digits=10, decimal_places=2, read_only=True, default=None
    )

    class Meta:
        model = SaleLine
        fields = [
            "id",
            "product",
            "product_id",
            "product_name",
            "product_code",
            "product_type",
            "track_inventory",
            "manufacturable_quantity",
            "description",
            "quantity",
            "uom",
            "uom_name",
            "unit_price",
            "unit_price_gross",
            "tax_rate",
            "discount_percentage",
            "discount_amount",
            "subtotal",
            "quantity_delivered",
            "quantity_invoiced",
            "quantity_issued",
            "quantity_pending",
            "manufacturing_data",
            "is_production_finished",
            "work_order_summary",
            "fulfillment_mode",
            "allows_immediate_delivery",
            "mfg_enable_prepress",
            "mfg_enable_press",
            "mfg_enable_postpress",
            "has_bom",
            "related_note",
            "available_stock",
            "delivery_status",
            "delivery_date",
        ]
        read_only_fields = ["quantity_invoiced"]

    def get_product_type(self, obj):
        return obj.product.product_type if obj.product else None

    def get_track_inventory(self, obj):
        return obj.product.track_inventory if obj.product else False

    def get_manufacturable_quantity(self, obj):
        if obj.product and obj.product.strategy.can_have_bom:
            qty = obj.product.get_manufacturable_quantity()
            return float(qty) if qty is not None else None
        return None

    # ADR-0204: the line's own mode (frozen at confirmation), not the product's current one.
    def get_fulfillment_mode(self, obj):
        return fulfillment_mode_of(obj)

    def get_has_bom(self, obj):
        return obj.product.has_bom if obj.product else False

    available_stock = serializers.SerializerMethodField()

    def get_available_stock(self, obj):
        if obj.product and is_stocked_goods(obj.product):
            qty = obj.product.qty_available
            return float(qty) if qty is not None else 0.0
        return None

    is_production_finished = serializers.SerializerMethodField()
    work_order_summary = serializers.SerializerMethodField()

    def get_is_production_finished(self, obj):
        # If not manufacturable, we consider "production" as N/A (True for dispatch purposes)
        if not obj.product or not obj.product.strategy.requires_manufacturing_profile:
            return True
        # A STOCK line ships from the warehouse (ADR-0204 phase 3): stock, not an OT, gates it.
        if fulfillment_mode_of(obj) == SaleLine.FulfillmentMode.STOCK:
            return True

        # Use prefetched work_orders
        ots = [ot for ot in obj.work_orders.all() if ot.status != "CANCELLED"]
        if not ots:
            # If no OT yet (or all cancelled), but it's manufacturable, it's not finished
            return False

        # Check if all OTs have reached the FINISHED stage (not just status)
        return all(ot.current_stage == "FINISHED" for ot in ots)

    def get_work_order_summary(self, obj):
        ots = [ot for ot in obj.work_orders.all() if ot.status != "CANCELLED"]
        if not ots:
            return None

        # Return summary of first active OT for simple UI display
        ot = ots[0]
        return {
            # id y display_id: la ficha de la OV enlaza la OT desde la tabla de productos (ADR-0083)
            "id": ot.id,
            "display_id": ot.display_id,
            "number": ot.number,
            "status": ot.status,
            "status_display": ot.get_status_display(),
            "current_stage": ot.current_stage,
            "current_stage_display": ot.get_current_stage_display(),
            "related_contact_id": ot.related_contact_id,
            "related_contact_name": ot.related_contact.name if ot.related_contact_id else None,
        }

    delivery_status = serializers.SerializerMethodField()
    delivery_date = serializers.SerializerMethodField()

    def get_delivery_status(self, obj):
        if obj.quantity_delivered >= obj.quantity:
            return "ENTREGADO"
        if obj.quantity_delivered > 0:
            return "PARCIAL"
        return "PENDIENTE"

    def get_delivery_date(self, obj):
        return obj.order.delivery_date if obj.order else None

    def validate(self, data):
        product = data.get("product")
        uom = data.get("uom")

        # The base unit is always allowed: no need to read the others.
        if product and uom and not (uom.id == product.uom_id and uom.is_active):
            from inventory.services import UoMService

            allowed_uoms = UoMService.get_allowed_uoms_for_context(product, "sale")

            if uom.id not in allowed_uoms.values_list("id", flat=True):
                allowed_names = ", ".join(allowed_uoms.values_list("name", flat=True))
                raise serializers.ValidationError(
                    {
                        "uom": f"La unidad '{uom.name}' no está permitida para este producto. "
                        f"Unidades permitidas: {allowed_names}"
                    }
                )

        return data


class SaleOrderSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="customer.name", read_only=True, allow_null=True)
    channel_display = serializers.CharField(source="get_channel_display", read_only=True)
    total_paid = serializers.SerializerMethodField()
    # ADR-0084: eje de pago separado del estado del documento (UNPAID · PARTIAL · PAID)
    payment_status = serializers.CharField(read_only=True)
    pending_amount = serializers.SerializerMethodField()
    serialized_payments = serializers.SerializerMethodField()
    # ADR-0083 U6: resumen tipado (reemplaza `related_documents`)
    invoices = serializers.SerializerMethodField()
    notes = serializers.SerializerMethodField()
    deliveries = serializers.SerializerMethodField()
    work_orders = serializers.SerializerMethodField()
    production_progress = serializers.SerializerMethodField()
    has_pending_work_orders = serializers.SerializerMethodField()
    pos_session_display = serializers.SerializerMethodField()
    lines = serializers.SerializerMethodField()

    def get_pos_session_display(self, obj):
        return str(obj.pos_session) if obj.pos_session else None

    credit_assignment_origin_display = serializers.CharField(
        source="get_credit_assignment_origin_display", read_only=True
    )
    credit_approval_task_details = serializers.SerializerMethodField()

    def get_credit_approval_task_details(self, obj):
        if obj.credit_approval_task:
            return {
                "id": obj.credit_approval_task.id,
                "status": obj.credit_approval_task.status,
                "status_display": obj.credit_approval_task.get_status_display(),
                "completed_at": obj.credit_approval_task.completed_at,
                "completed_by_name": obj.credit_approval_task.completed_by.get_full_name()
                or obj.credit_approval_task.completed_by.username
                if obj.credit_approval_task.completed_by
                else None,
            }
        return None

    display_id = serializers.CharField(read_only=True)
    # DocumentRef de la propia OV (identidad de fila, ADR-0086): permite a las tablas
    # que listan órdenes enlazar a su ruta canónica sin derivar la URL en el frontend.
    document = serializers.SerializerMethodField()

    def get_document(self, obj):
        from core.documents import build_ref

        return build_ref(
            obj,
            getattr(self.context.get("request"), "user", None),
            "sales.saleorder",
            navigational=True,
        )

    class Meta:
        model = SaleOrder
        fields = [
            "id",
            "number",
            "display_id",
            "customer",
            "customer_name",
            "date",
            "status",
            "channel",
            "channel_display",
            "notes",
            "payment_method",
            "delivery_status",
            "invoicing_status",
            "delivery_date",
            "salesperson",
            "total_net",
            "total_tax",
            "total_discount_amount",
            "total",
            "effective_total",
            "total_paid",
            "pending_amount",
            "payment_status",
            "lines",
            "serialized_payments",
            "invoices",
            "notes",
            "deliveries",
            "work_orders",
            "production_progress",
            "has_pending_work_orders",
            "pos_session",
            "pos_session_display",
            "credit_assignment_origin",
            "credit_assignment_origin_display",
            "credit_approval_task_details",
            "document",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "number",
            "status",
            "invoicing_status",
            "total_net",
            "total_tax",
            "total",
            "journal_entry",
        ]

    def get_serialized_payments(self, obj):
        return [
            {
                "id": p.id,
                "display_id": getattr(p, "display_id", str(p.id)),
                "amount": str(p.amount),
                "date": str(p.date) if p.date else None,
                "payment_method": p.payment_method,
                "payment_method_display": p.get_payment_method_display(),
                "transaction_number": p.transaction_number,
                "reference": p.reference,
                "is_pending_registration": p.is_pending_registration,
                "invoice_id": p.invoice_id,
                "status": p.status,
            }
            for p in obj.payments.all()
        ]

    def _summary(self, obj) -> dict:
        cache = self.context.setdefault("_document_summary", {})
        if obj.pk not in cache:
            cache[obj.pk] = SaleOrderSelector.get_document_summary(obj)
        return cache[obj.pk]

    def get_invoices(self, obj):
        return self._summary(obj)["invoices"]

    def get_notes(self, obj):
        return self._summary(obj)["notes"]

    def get_deliveries(self, obj):
        return self._summary(obj)["deliveries"]

    # One instance per response: DRF rebuilds a ModelSerializer's fields for every new instance,
    # which per order costs far more than serializing the rows themselves.
    @cached_property
    def _line_serializer(self):
        return SaleLineSerializer()

    @cached_property
    def _work_order_serializer(self):
        from production.serializers import WorkOrderListSerializer

        return WorkOrderListSerializer()

    def get_lines(self, obj):
        from core.strategies.totals import allocate_line_nets

        all_lines = list(obj.lines.all())
        # Neto por línea (las líneas de OV son brutas; ADR-0083): suma exacta = total_net
        nets = allocate_line_nets(obj, all_lines)
        # Only include original lines (not those from notes)
        lines = [line for line in all_lines if getattr(line, "related_note_id", None) is None]
        data = [self._line_serializer.to_representation(line) for line in lines]
        for line, row in zip(lines, data, strict=True):
            net = nets.get(line.pk, Decimal("0"))
            row["subtotal_net"] = str(net)
            row["unit_price_net"] = (
                str((net / line.quantity).quantize(Decimal("0.01"))) if line.quantity else "0"
            )
        return data

    def get_work_orders(self, obj):
        ots = [ot for ot in obj.work_orders.all() if getattr(ot, "related_note_id", None) is None]
        return [self._work_order_serializer.to_representation(ot) for ot in ots]

    def get_has_pending_work_orders(self, obj):
        ots = [
            ot
            for ot in obj.work_orders.all()
            if getattr(ot, "related_note_id", None) is None and ot.status != "FINISHED"
        ]
        return len(ots) > 0

    def get_total_paid(self, obj):
        return obj.total_paid

    def get_pending_amount(self, obj):
        return obj.effective_total - self.get_total_paid(obj)

    def get_production_progress(self, obj):
        from production.models import WorkOrder

        _WEIGHTS = {
            WorkOrder.Stage.MATERIAL_ASSIGNMENT.value: 0,
            WorkOrder.Stage.MATERIAL_APPROVAL.value: 15,
            WorkOrder.Stage.OUTSOURCING_ASSIGNMENT.value: 30,
            WorkOrder.Stage.PREPRESS.value: 45,
            WorkOrder.Stage.PRESS.value: 60,
            WorkOrder.Stage.POSTPRESS.value: 75,
            WorkOrder.Stage.OUTSOURCING_VERIFICATION.value: 88,
            WorkOrder.Stage.RECTIFICATION.value: 95,
            WorkOrder.Stage.FINISHED.value: 100,
            WorkOrder.Stage.CANCELLED.value: 0,
        }
        wos = [
            ot
            for ot in obj.work_orders.all()
            if getattr(ot, "related_note_id", None) is None and ot.status != "CANCELLED"
        ]
        if not wos:
            return 0
        total = sum(_WEIGHTS.get(ot.current_stage, 0) for ot in wos)
        return total / len(wos)


class CreateSaleOrderSerializer(serializers.ModelSerializer):
    """
    Serializer to handle nested creation of lines.

    payment_method_id (opcional): ID de treasury.PaymentMethod.
        Si se provee, se guarda en payment_method_ref (FK nuevo).
        El campo legacy payment_method se normaliza desde el tipo del método si no viene explícito.
    """

    lines = SaleLineSerializer(many=True)
    payment_method_id = serializers.IntegerField(required=False, allow_null=True, write_only=True)

    class Meta:
        model = SaleOrder
        fields = [
            "id",
            "number",
            "customer",
            "payment_method",
            "payment_method_id",
            "total_discount_amount",
            "notes",
            "lines",
        ]
        read_only_fields = ["id", "number", "status", "journal_entry"]

    def validate(self, attrs):
        # Solo al crear: una orden existente conserva líneas de productos retirados después.
        if self.instance is None:
            for line in attrs.get("lines", []):
                product = line.get("product")
                reason = unsellable_reason(product) if product else None
                if reason:
                    raise serializers.ValidationError(reason)
        settings = SalesSettings.get_solo()
        if settings and settings.restrict_stock_sales:
            for line in attrs.get("lines", []):
                product = line.get("product")
                quantity = line.get("quantity")
                if product and is_stocked_goods(product):
                    current_stock = float(product.qty_on_hand or 0)
                    if current_stock < quantity:
                        raise serializers.ValidationError(
                            f"Stock insuficiente para {product.name}. Disponible: {current_stock}, Solicitado: {quantity}"
                        )
        return attrs

    def create(self, validated_data):
        return SalesService.create_sale_order(validated_data)


class SaleDeliveryLineSerializer(serializers.ModelSerializer):
    product_code = serializers.CharField(source="product.code", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    uom_name = serializers.CharField(source="uom.name", read_only=True)
    order_quantity = serializers.DecimalField(
        source="sale_line.quantity", max_digits=12, decimal_places=2, read_only=True
    )
    # Movimiento de stock como DocumentRef (ADR-0086): el frontend abre su ficha (`open`, ADR-0168).
    stock_move_document = serializers.SerializerMethodField()

    class Meta:
        model = SaleDeliveryLine
        fields = "__all__"

    def get_stock_move_document(self, obj):
        if not obj.stock_move_id:
            return None
        from core.documents import build_ref

        user = getattr(self.context.get("request"), "user", None)
        return build_ref(obj.stock_move, user, "inventory.stockmove", navigational=True)


class SaleDeliverySerializer(serializers.ModelSerializer):
    display_id = serializers.CharField(read_only=True)
    lines = SaleDeliveryLineSerializer(many=True, read_only=True)
    sale_order_number = serializers.CharField(source="sale_order.number", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    customer_name = serializers.CharField(source="sale_order.customer.name", read_only=True)
    customer_id = serializers.IntegerField(source="sale_order.customer_id", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    delivery_type = serializers.SerializerMethodField()
    related_note_display = serializers.SerializerMethodField()
    # Orden de venta como DocumentRef (ADR-0086): el frontend abre su ficha (`open`, ADR-0168).
    sale_order_document = serializers.SerializerMethodField()

    class Meta:
        model = SaleDelivery
        fields = "__all__"
        read_only_fields = ["id", "number", "status"]

    def get_delivery_type(self, obj):
        return "debit_note" if obj.related_note_id else "normal"

    def get_related_note_display(self, obj):
        if obj.related_note_id and obj.related_note:
            return obj.related_note.display_id
        return None

    def get_sale_order_document(self, obj):
        if not obj.sale_order_id:
            return None
        from core.documents import build_ref

        user = getattr(self.context.get("request"), "user", None)
        return build_ref(obj.sale_order, user, "sales.saleorder", navigational=True)


class SaleReturnLineSerializer(serializers.ModelSerializer):
    product_code = serializers.CharField(source="product.code", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    uom_name = serializers.CharField(source="uom.name", read_only=True)

    class Meta:
        model = SaleReturnLine
        fields = "__all__"


class SaleReturnSerializer(serializers.ModelSerializer):
    display_id = serializers.CharField(read_only=True)
    lines = SaleReturnLineSerializer(many=True, read_only=True)
    sale_order_number = serializers.CharField(source="sale_order.number", read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    customer_name = serializers.CharField(source="sale_order.customer.name", read_only=True)
    customer_id = serializers.IntegerField(source="sale_order.customer_id", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    # Orden de venta como DocumentRef (ADR-0086): el frontend abre su ficha (`open`, ADR-0168).
    sale_order_document = serializers.SerializerMethodField()

    class Meta:
        model = SaleReturn
        fields = "__all__"
        read_only_fields = ["id", "number", "status"]

    def get_sale_order_document(self, obj):
        if not obj.sale_order_id:
            return None
        from core.documents import build_ref

        user = getattr(self.context.get("request"), "user", None)
        return build_ref(obj.sale_order, user, "sales.saleorder", navigational=True)


class SaleTrackingEventSerializer(serializers.ModelSerializer):
    """Fila del seguimiento de una venta (operador y cuenta del dispositivo)."""

    step_display = serializers.CharField(source="get_step_display", read_only=True)
    operator_name = serializers.SerializerMethodField()
    device_user_name = serializers.SerializerMethodField()

    class Meta:
        from .models import SaleTrackingEvent

        model = SaleTrackingEvent
        fields = [
            "step",
            "step_display",
            "operator_name",
            "device_user_name",
            "entity_type",
            "entity_id",
            "detail",
            "occurred_at",
        ]

    def get_operator_name(self, obj):
        return obj.operator.get_full_name() or obj.operator.username

    def get_device_user_name(self, obj):
        return obj.device_user.get_full_name() or obj.device_user.username
