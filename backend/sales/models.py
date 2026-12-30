from decimal import Decimal

from django.contrib.contenttypes.fields import GenericRelation
from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from core.edit_policy import DRAFT_ONLY_DOCUMENT
from core.mixins import TotalsCalculationMixin
from core.models import DocumentNotesMixin, TimeStampedModel, TransactionalDocument, User
from core.services import SequenceService
from core.strategies.totals import GrossFirstTotals
from core.utils import get_current_date


class SaleOrder(TransactionalDocument, DocumentNotesMixin, TotalsCalculationMixin):
    edit_policy = DRAFT_ONLY_DOCUMENT  # ADR-0091

    class Status(models.TextChoices):
        DRAFT = "DRAFT", _("Borrador")
        CONFIRMED = "CONFIRMED", _("Confirmado")
        PAYMENT_PENDING = "PAYMENT_PENDING", _("Cobro en Terminal")
        CANCELLED = "CANCELLED", _("Anulado")
        # ADR-0084: facturación, entrega y pago son ejes propios (invoicing_status,
        # delivery_status, payment_status); ya no son estados de la OV.

    class DeliveryStatus(models.TextChoices):
        PENDING = "PENDING", _("Pendiente")
        PARTIAL = "PARTIAL", _("Parcial")
        DELIVERED = "DELIVERED", _("Entregado")

    class InvoicingStatus(models.TextChoices):
        PENDING = "PENDING", _("Pendiente")
        PARTIAL = "PARTIAL", _("Parcial")
        INVOICED = "INVOICED", _("Facturado")

    class Channel(models.TextChoices):
        SYSTEM = "SYSTEM", _("Sistema")
        POS = "POS", _("Punto de Venta (POS)")

    class PaymentMethod(models.TextChoices):
        CASH = "CASH", _("Efectivo")
        CARD = "CARD", _("Tarjeta")
        TRANSFER = "TRANSFER", _("Transferencia")
        CHECK = "CHECK", _("Cheque")
        CREDIT = "CREDIT", _("Crédito")
        CREDIT_BALANCE = "CREDIT_BALANCE", _("Saldo a Favor")

    # T-17 — Strategy Pattern (P-02.A): reemplaza el antipatrón __class__.__name__
    totals_strategy = GrossFirstTotals

    # status: redeclarado con choices y default concretos
    status = models.CharField(
        _("Estado"), max_length=20, choices=Status.choices, default=Status.DRAFT
    )
    # journal_entry: redeclarado para exponer reverso 'sale_order' (el abstracto usa '+')
    journal_entry = models.OneToOneField(
        "accounting.JournalEntry",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="sale_order",
    )

    customer = models.ForeignKey(
        "contacts.Contact", on_delete=models.PROTECT, related_name="sale_orders"
    )
    date = models.DateField(_("Fecha"), default=get_current_date)
    payment_method = models.CharField(
        _("Método de Pago"),
        max_length=20,
        choices=PaymentMethod.choices,
        default=PaymentMethod.CREDIT,
    )
    payment_method_ref = models.ForeignKey(
        "treasury.PaymentMethod",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="sale_orders",
        verbose_name=_("Método de Pago (Ref)"),
        help_text=_("FK a treasury.PaymentMethod. Reemplaza el campo legacy payment_method."),
    )
    channel = models.CharField(
        _("Canal"), max_length=20, choices=Channel.choices, default=Channel.SYSTEM
    )
    pos_session = models.ForeignKey(
        "treasury.POSSession",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sale_orders",
        verbose_name=_("Sesión de Caja"),
    )

    # Delivery fields
    delivery_status = models.CharField(
        _("Estado de Despacho"),
        max_length=20,
        choices=DeliveryStatus.choices,
        default=DeliveryStatus.PENDING,
    )
    # ADR-0081 / D1.4: facturación por cantidad (Pendiente / Parcial / Facturado)
    invoicing_status = models.CharField(
        _("Estado de Facturación"),
        max_length=20,
        choices=InvoicingStatus.choices,
        default=InvoicingStatus.PENDING,
    )
    delivery_date = models.DateField(_("Fecha de Entrega Planificada"), null=True, blank=True)
    immediate_dispatch = models.BooleanField(_("Despacho Inmediato"), default=False)

    salesperson = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    terms_snapshot = models.TextField(
        _("Texto fijo al confirmar"),
        blank=True,
        default="",
        editable=False,
        help_text=_("Copia del texto fijo vigente al confirmar; el PDF la imprime (ADR-0169 §6)."),
    )
    total_discount_amount = models.DecimalField(
        _("Descuento Total"), max_digits=12, decimal_places=0, default=0
    )

    # Credit Tracking
    class CreditOrigin(models.TextChoices):
        MANUAL = "MANUAL", _("Manual (Aprobación)")
        FALLBACK = "FALLBACK", _("Pre-Aprobado (% Venta)")
        CREDIT_PORTFOLIO = "CREDIT_PORTFOLIO", _("Cartera de Crédito")

    credit_assignment_origin = models.CharField(
        _("Origen de Asignación de Crédito"),
        max_length=20,
        choices=CreditOrigin.choices,
        null=True,
        blank=True,
    )
    credit_approval_task = models.ForeignKey(
        "workflow.Task",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="credit_sale_orders",
        verbose_name=_("Tarea de Aprobación de Crédito"),
    )

    attachments = GenericRelation("core.Attachment")

    class FormMeta:
        ui_layout = {
            "tabs": [
                {
                    "id": "header",
                    "label": "Encabezado",
                    "fields": [
                        "customer",
                        "date",
                        "payment_method_ref",
                        "delivery_date",
                        "immediate_dispatch",
                        "salesperson",
                    ],
                },
                {
                    "id": "lines",
                    "label": "Líneas",
                    "child_collection": {
                        "related_name": "lines",
                        "model": "sales.saleline",
                        "label": "Líneas de Venta",
                        "columns": [
                            "product",
                            "description",
                            "quantity",
                            "uom",
                            "unit_price_gross",
                            "discount_percentage",
                            "subtotal",
                        ],
                    },
                },
            ]
        }
        exclude_fields = [
            "status",
            "channel",
            "number",
            "subtotal",
            "total",
            "tax",
            "net",
            "journal_entry",
            "pos_session",
            "credit_assignment_origin",
            "credit_approval_task",
            "total_discount_amount",
            "delivery_status",
        ]
        actions = [
            {
                "id": "confirm",
                "label": "Confirmar",
                "icon": "CheckCircle",
                "variant": "default",
                "condition": {"status": ["DRAFT"]},
            },
            {
                "id": "cancel",
                "label": "Anular",
                "icon": "XCircle",
                "variant": "destructive",
                "condition": {"status": ["DRAFT", "CONFIRMED"]},
            },
        ]
        transitions = {
            "DRAFT": ["CONFIRMED", "CANCELLED"],
            "CONFIRMED": ["CANCELLED"],
        }

    class Meta:
        verbose_name = _("Orden de Venta")
        verbose_name_plural = _("Ordenes de Venta")

    def __str__(self):
        return f"{self.display_id} {self.customer.name}"

    @property
    def effective_total(self):
        """
        Calculates the real total of the order considering associated documents.
        This is used for financial status (PAID check) and dashboards.

        Convention: both POSTED (published) and PAID (settled) invoices count as
        active documents. DRAFT and CANCELLED invoices are excluded.
        """
        from billing.models import Invoice

        # Facturas vigentes: emitidas y borradores (folio pendiente); se excluyen las anuladas.
        # Mismo criterio que InvoicingService para la cantidad facturada (ADR-0081, ADR-0084).
        ACTIVE_STATUSES = [Invoice.Status.DRAFT, Invoice.Status.POSTED]
        # Use python-level filtering to respect prefetch_related and avoid N+1
        active_invoices = [inv for inv in self.invoices.all() if inv.status in ACTIVE_STATUSES]
        if not active_invoices:
            return self.total

        # We define which DTE types are considered "primary" documents (not corrections)
        primary_types = [
            Invoice.DTEType.FACTURA,
            Invoice.DTEType.FACTURA_EXENTA,
            Invoice.DTEType.BOLETA,
            Invoice.DTEType.BOLETA_EXENTA,
        ]

        # If we have primary documents, we sum them (plus debit notes, minus credit notes)
        # Otherwise we use the original order total as base.
        has_primary = any(inv.dte_type in primary_types for inv in active_invoices)

        if not has_primary:
            base: Decimal = self.total
        else:
            base: Decimal = Decimal("0")

        for inv in active_invoices:
            if inv.dte_type in primary_types or inv.dte_type == Invoice.DTEType.NOTA_DEBITO:
                base += Decimal(str(inv.total))
            elif inv.dte_type == Invoice.DTEType.NOTA_CREDITO:
                base -= Decimal(str(inv.total))

        return base

    @property
    def total_paid(self):
        """Calculates the total amount paid for this order"""
        from treasury.selectors import PaymentSelector

        return PaymentSelector.paid_amount(
            self.payments.all(),
            sale_side=True,
            allocations=self.payment_allocations.all(),
            fk_field="sale_order",
            document=self,
        )

    @property
    def pending_amount(self):
        """Calculates the remaining amount to be paid"""
        return self.effective_total - self.total_paid

    @property
    def payment_status(self):
        """Eje de pago (ADR-0084): UNPAID · PARTIAL · PAID, derivado del saldo."""
        from core.payment_status import payment_status_for

        return payment_status_for(self.effective_total, self.total_paid)

    @property
    def display_id(self):
        from core.prefix_registry import EntityPrefix, fmt_seq_num

        return f"{EntityPrefix.SALE_ORDER}-{fmt_seq_num(self.number)}"

    def save(self, *args, **kwargs):
        from core.services import SequenceService

        with SequenceService.numbering(self, SaleOrder):
            super().save(*args, **kwargs)

    # --- T-57: Polymorphic invoice hooks ---
    # Estos métodos eliminan los isinstance(invoice.source_order, SaleOrder/PurchaseOrder)
    # de billing/services.py. Cada modelo sabe cómo comportarse en contexto de facturación.

    def revert_after_invoice_cancellation(self) -> None:
        """
        Gancho al anular la última factura principal de la orden (BillingService.annul_invoice).
        ADR-0084: facturar ya no cambia el estado de la OV, así que no hay nada que revertir;
        `invoicing_status` lo recalcula InvoicingService.
        """

    def describe_for_invoice_journal(self, number: str, dte_display: str) -> str:
        """
        Genera la descripción del asiento contable al confirmar la factura.
        Para SaleOrder: '<DTE_display> <folio> - Pedido <NV_number>'.
        Invocado por BillingService.confirm_invoice().
        """
        return f"{dte_display} {number} - Pedido {self.number}"

    def get_invoice_supplier_id(self):
        """
        Retorna el supplier_id relevante para validar unicidad de folio.
        Para SaleOrder: None (las facturas de venta no tienen proveedor).
        Para PurchaseOrder: self.supplier_id.
        Invocado por BillingService.confirm_invoice().
        """
        return None

    # --- T-57 ampliado: Polymorphic treasury hooks ---
    # Eliminan isinstance(allocated, SaleOrder/PurchaseOrder/Invoice) de treasury/services.py.

    def is_sale_document(self) -> bool:
        """Indica si el documento corresponde a una venta (no una compra). SaleOrder → True."""
        return True

    def get_customer_for_payment(self):
        """Retorna el contacto cliente relevante para resolver la cuenta contable en el pago."""
        return self.customer

    def delete(self, *args, **kwargs):
        super().delete(*args, **kwargs)


class SaleLine(models.Model):
    order = models.ForeignKey(SaleOrder, on_delete=models.CASCADE, related_name="lines")
    first_name = models.CharField(
        _("Nombre"), max_length=100, blank=True
    )  # Not relevant for context but matching context lines
    product = models.ForeignKey(
        "inventory.Product",
        on_delete=models.PROTECT,
        related_name="sale_lines",
        null=True,
        blank=True,
    )
    description = models.CharField(_("Descripción"), max_length=255)
    quantity = models.DecimalField(
        _("Cantidad"), max_digits=10, decimal_places=2, default=1, validators=[MinValueValidator(0)]
    )
    uom = models.ForeignKey(
        "inventory.UoM",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="sale_lines",
        verbose_name=_("Unidad"),
    )
    unit_price = models.DecimalField(
        _("Precio Unitario"), max_digits=12, decimal_places=0, validators=[MinValueValidator(0)]
    )
    unit_price_gross = models.DecimalField(
        _("Precio Unitario Bruto"),
        max_digits=12,
        decimal_places=0,
        null=True,
        blank=True,
        validators=[MinValueValidator(0)],
    )
    tax_rate = models.DecimalField(
        _("Tasa Impuesto %"),
        max_digits=5,
        decimal_places=2,
        default=19.00,
        validators=[MinValueValidator(0)],
    )  # Chile default

    discount_percentage = models.DecimalField(
        _("Descuento %"),
        max_digits=5,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
    )
    discount_amount = models.DecimalField(
        _("Monto Descuento"),
        max_digits=12,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
    )

    subtotal = models.DecimalField(_("Subtotal"), max_digits=12, decimal_places=0, editable=False)

    # Price provenance, stamped by SalesService.create_sale_order (never client-writable).
    # Null on lines created before it existed and on debit-note / supplemental lines.
    class PriceSource(models.TextChoices):
        BASE = "BASE", _("Precio base")
        RULE = "RULE", _("Regla de precio")
        MANUAL = "MANUAL", _("Precio manual")
        OPEN = "OPEN", _("Precio abierto")

    pricing_rule = models.ForeignKey(
        "inventory.PricingRule",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        editable=False,
        related_name="sale_lines",
        verbose_name=_("Regla de precio aplicada"),
    )
    list_unit_price_gross = models.DecimalField(
        _("Precio de lista bruto (antes de reglas)"),
        max_digits=12,
        decimal_places=0,
        null=True,
        blank=True,
        editable=False,
    )
    price_source = models.CharField(
        _("Origen del precio"),
        max_length=12,
        choices=PriceSource.choices,
        null=True,
        blank=True,
        editable=False,
    )

    # Track delivered quantity
    quantity_delivered = models.DecimalField(
        _("Cantidad Despachada"),
        max_digits=10,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
        help_text="Cantidad total despachada de esta línea",
    )
    # ADR-0081: Σ líneas de facturas principales no anuladas (InvoicingService)
    quantity_invoiced = models.DecimalField(
        _("Cantidad Facturada"), max_digits=10, decimal_places=2, default=0
    )

    manufacturing_data = models.JSONField(
        _("Datos de Fabricación"),
        null=True,
        blank=True,
        help_text=_(
            "Metadatos capturados para fabricación avanzada (diseño, fechas, contactos, etc.)"
        ),
    )

    class FulfillmentMode(models.TextChoices):
        """How a manufacturable line is fulfilled (ADR-0204)."""

        QUICK = "QUICK", _("Entrega inmediata")
        WORKSHOP = "WORKSHOP", _("Taller")
        STOCK = "STOCK", _("Desde stock")

    # ADR-0204: resolved and frozen when the order is confirmed (sales/fulfillment.py), so
    # changing the product afterwards never strands the line. Null on non-manufacturable
    # lines and on draft orders.
    fulfillment_mode = models.CharField(
        _("Modo de cumplimiento"),
        max_length=10,
        choices=FulfillmentMode.choices,
        null=True,
        blank=True,
        editable=False,
    )

    attachments = GenericRelation("core.Attachment")

    class FormMeta:
        ui_layout = {
            "tabs": [
                {
                    "id": "main",
                    "label": "Línea",
                    "fields": [
                        "product",
                        "description",
                        "quantity",
                        "uom",
                        "unit_price_gross",
                        "discount_percentage",
                    ],
                }
            ]
        }
        exclude_fields = [
            "subtotal",
            "quantity_delivered",
            "manufacturing_data",
            "related_note",
            "order",
        ]

    related_note = models.ForeignKey(
        "billing.Invoice",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="note_sale_lines",
        help_text="Nota que originó esta línea adicional",
    )

    def calculate_subtotal(self):
        if self.unit_price_gross:
            base_gross = self.quantity * self.unit_price_gross
            self.subtotal = max(Decimal("0"), base_gross - self.discount_amount)
        else:
            self.subtotal = self.quantity * self.unit_price

    def save(self, *args, **kwargs):
        self.calculate_subtotal()
        # Auto-fill description from product if not provided
        if self.product and not self.description:
            self.description = self.product.name

        # Validation: UoM Category must match product category
        if self.product and self.uom and self.product.uom:
            if self.product.uom.category_id != self.uom.category_id:
                from django.core.exceptions import ValidationError

                raise ValidationError(
                    f"La unidad {self.uom.name} no pertenece a la categoría {self.product.uom.category.name}"
                )

        super().save(*args, **kwargs)
        # Trigger total update on parent would be good here

    @property
    def quantity_pending(self):
        """Returns the quantity still pending delivery"""
        return self.quantity - self.quantity_delivered


class SalesSettings(TimeStampedModel):
    # NOTE: created_at / updated_at heredados de TimeStampedModel (T-14).
    restrict_stock_sales = models.BooleanField(
        _("Restringir Ventas Sin Stock"),
        default=False,
        help_text=_(
            "Si está activo, impide vender productos almacenables si no hay stock suficiente."
        ),
    )
    pos_enable_line_discounts = models.BooleanField(
        _("POS: Habilitar Descuentos por Línea"), default=True
    )
    pos_enable_total_discounts = models.BooleanField(
        _("POS: Habilitar Descuento Total"), default=True
    )

    # Permission fields for discounts
    pos_line_discount_user = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
        verbose_name=_("Usuario con permiso para Descuento por Línea"),
    )
    pos_line_discount_group = models.CharField(
        _("Grupo con permiso para Descuento por Línea"), max_length=100, blank=True
    )
    pos_global_discount_user = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
        verbose_name=_("Usuario con permiso para Descuento Global"),
    )
    pos_global_discount_group = models.CharField(
        _("Grupo con permiso para Descuento Global"), max_length=100, blank=True
    )

    class Meta:
        verbose_name = _("Configuración de Ventas")
        verbose_name_plural = _("Configuración de Ventas")

    class FormMeta:
        exclude_fields = []  # Sin campos sensibles — booleanos de configuración POS y FKs de usuario.

    def __str__(self):
        return "Configuración de Ventas"

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        # Invalidate Redis cache
        from core.cache import CACHE_KEY_SALES_SETTINGS, invalidate_singleton

        invalidate_singleton(CACHE_KEY_SALES_SETTINGS)

    @classmethod
    def get_solo(cls):
        from core.cache import CACHE_KEY_SALES_SETTINGS, cached_singleton

        return cached_singleton(cls, CACHE_KEY_SALES_SETTINGS)


# Append to sales/models.py - SaleDelivery and SaleDeliveryLine models


class SaleDelivery(TransactionalDocument, DocumentNotesMixin, TotalsCalculationMixin):
    """
    Represents a delivery/dispatch of a sale order.
    Can be partial or complete.
    """

    edit_policy = DRAFT_ONLY_DOCUMENT  # ADR-0091

    class Status(models.TextChoices):
        DRAFT = "DRAFT", _("Borrador")
        CONFIRMED = "CONFIRMED", _("Confirmado")
        CANCELLED = "CANCELLED", _("Anulado")

    # T-17 — Strategy Pattern (P-02.A)
    totals_strategy = GrossFirstTotals

    # status: redeclarado con choices y default concretos
    status = models.CharField(
        _("Estado"), max_length=20, choices=Status.choices, default=Status.DRAFT
    )
    # journal_entry: redeclarado para exponer reverso 'sale_delivery' (el abstracto usa '+')
    journal_entry = models.OneToOneField(
        "accounting.JournalEntry",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="sale_delivery",
    )

    sale_order = models.ForeignKey(SaleOrder, on_delete=models.PROTECT, related_name="deliveries")
    warehouse = models.ForeignKey(
        "inventory.Warehouse",
        on_delete=models.PROTECT,
        related_name="sale_deliveries",
        help_text="Bodega desde donde se despacha",
    )
    delivery_date = models.DateField(_("Fecha de Despacho"))
    total_cost = models.DecimalField(
        _("Costo Total (COGS)"), max_digits=12, decimal_places=0, default=0
    )

    # Optional link to the Credit/Debit Note if issued
    related_note = models.ForeignKey(
        "billing.Invoice",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sale_deliveries",
    )

    class Meta:
        verbose_name = _("Despacho de Venta")
        verbose_name_plural = _("Despachos de Venta")

    def __str__(self):
        return f"{self.display_id} ({self.sale_order.display_id})"

    @property
    def display_id(self):
        from core.prefix_registry import EntityPrefix, fmt_seq_num

        return f"{EntityPrefix.SALE_DELIVERY}-{fmt_seq_num(self.number)}"

    def save(self, *args, **kwargs):
        with SequenceService.numbering(self, SaleDelivery):
            super().save(*args, **kwargs)


class SaleDeliveryLine(models.Model):
    """
    Individual line of a delivery.
    Links to the original sale line and tracks quantity delivered.
    """

    delivery = models.ForeignKey(SaleDelivery, on_delete=models.CASCADE, related_name="lines")
    sale_line = models.ForeignKey(SaleLine, on_delete=models.PROTECT, related_name="delivery_lines")
    product = models.ForeignKey(
        "inventory.Product", on_delete=models.PROTECT, related_name="delivery_lines"
    )
    uom = models.ForeignKey(
        "inventory.UoM",
        on_delete=models.PROTECT,
        related_name="delivery_lines",
        null=True,
        blank=True,
    )

    quantity = models.DecimalField(
        _("Cantidad"),
        max_digits=10,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
        help_text="Cantidad despachada en este despacho",
    )
    unit_price = models.DecimalField(
        _("Precio Unitario"),
        max_digits=12,
        decimal_places=0,
        default=0,
        validators=[MinValueValidator(0)],
    )
    unit_price_gross = models.DecimalField(
        _("Precio Unitario Bruto"),
        max_digits=12,
        decimal_places=0,
        null=True,
        blank=True,
        validators=[MinValueValidator(0)],
    )
    unit_cost = models.DecimalField(
        _("Costo Unitario"),
        max_digits=12,
        decimal_places=0,
        default=0,
        validators=[MinValueValidator(0)],
    )
    subtotal = models.DecimalField(
        _("Subtotal"), max_digits=12, decimal_places=0, editable=False, default=0
    )
    total_cost = models.DecimalField(
        _("Costo Total"), max_digits=12, decimal_places=0, editable=False, default=0
    )

    # Link to Stock Move
    stock_move = models.OneToOneField(
        "inventory.StockMove",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sale_delivery_line",
    )

    # Link to Work Order (for express manufacturable products)
    work_order = models.ForeignKey(
        "production.WorkOrder",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="delivery_lines",
        help_text="OT generada para este despacho (productos fabricables express)",
    )

    class Meta:
        verbose_name = _("Línea de Despacho")
        verbose_name_plural = _("Líneas de Despacho")

    def __str__(self):
        return f"{self.product.code} x {self.quantity}"

    def calculate_subtotal(self):
        if self.unit_price_gross:
            self.subtotal = self.quantity * self.unit_price_gross
        else:
            self.subtotal = self.quantity * self.unit_price
        # `unit_cost` is per product base unit, like the stock move's (#974).
        self.total_cost = self.base_quantity * self.unit_cost

    @property
    def base_quantity(self):
        """Dispatched quantity in the product's base unit, the one its stock move uses."""
        from inventory.services import UoMService

        uom = self.uom or self.sale_line.uom or self.product.uom
        return UoMService.convert_quantity(
            Decimal(str(self.quantity)), uom, self.product.uom or uom
        )

    @property
    def quantity_in_order_unit(self):
        """Dispatched quantity in the unit of the order line, the one its counter uses."""
        from inventory.services import UoMService

        factor = UoMService.unit_factor(self.uom, self.sale_line.uom)
        return (self.quantity * factor).quantize(Decimal("0.01"))

    def save(self, *args, **kwargs):
        self.calculate_subtotal()
        super().save(*args, **kwargs)


class SaleReturn(TransactionalDocument, DocumentNotesMixin, TotalsCalculationMixin):
    """
    Represents a return of goods from a customer (linked to a Sale Order).
    Used to process logistics before or after a Credit Note.
    """

    edit_policy = DRAFT_ONLY_DOCUMENT  # ADR-0091

    class Status(models.TextChoices):
        DRAFT = "DRAFT", _("Borrador")
        CONFIRMED = "CONFIRMED", _("Confirmado")
        CANCELLED = "CANCELLED", _("Anulado")

    # T-17 — Strategy Pattern (P-02.A)
    totals_strategy = GrossFirstTotals

    # status: redeclarado con choices y default concretos
    status = models.CharField(
        _("Estado"), max_length=20, choices=Status.choices, default=Status.DRAFT
    )
    # journal_entry: redeclarado para exponer reverso 'sale_return' (el abstracto usa '+')
    journal_entry = models.OneToOneField(
        "accounting.JournalEntry",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="sale_return",
    )

    sale_order = models.ForeignKey(SaleOrder, on_delete=models.PROTECT, related_name="returns")
    warehouse = models.ForeignKey(
        "inventory.Warehouse",
        on_delete=models.PROTECT,
        related_name="sale_returns",
        help_text="Bodega de recepción",
    )
    date = models.DateField(_("Fecha de Devolución"))

    # Financial totals specific to this model
    total_cost = models.DecimalField(
        _("Costo Total (COGS Reverso)"), max_digits=12, decimal_places=0, default=0
    )

    # Optional link to the Credit Note if issued
    credit_note = models.ForeignKey(
        "billing.Invoice",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sale_returns",
    )

    class Meta:
        verbose_name = _("Devolución de Venta")
        verbose_name_plural = _("Devoluciones de Venta")

    def __str__(self):
        return f"{self.display_id} ({self.sale_order.display_id})"

    @property
    def display_id(self):
        from core.prefix_registry import EntityPrefix, fmt_seq_num

        return f"{EntityPrefix.SALE_RETURN}-{fmt_seq_num(self.number)}"

    def save(self, *args, **kwargs):
        with SequenceService.numbering(self, SaleReturn):
            super().save(*args, **kwargs)


class SaleReturnLine(models.Model):
    return_doc = models.ForeignKey(SaleReturn, on_delete=models.CASCADE, related_name="lines")
    product = models.ForeignKey(
        "inventory.Product", on_delete=models.PROTECT, related_name="return_lines"
    )
    uom = models.ForeignKey(
        "inventory.UoM",
        on_delete=models.PROTECT,
        related_name="return_lines",
        null=True,
        blank=True,
    )

    quantity = models.DecimalField(
        _("Cantidad"), max_digits=10, decimal_places=2, default=0, validators=[MinValueValidator(0)]
    )

    # Value reference
    unit_price = models.DecimalField(
        _("Precio Unitario"), max_digits=12, decimal_places=0, default=0
    )
    unit_price_gross = models.DecimalField(
        _("Precio Unitario Bruto"),
        max_digits=12,
        decimal_places=0,
        null=True,
        blank=True,
        validators=[MinValueValidator(0)],
    )
    subtotal = models.DecimalField(
        _("Subtotal"), max_digits=12, decimal_places=0, editable=False, default=0
    )

    # Cost reference for COGS reversal
    unit_cost = models.DecimalField(_("Costo Unitario"), max_digits=12, decimal_places=0, default=0)
    total_cost = models.DecimalField(
        _("Costo Total"), max_digits=12, decimal_places=0, editable=False, default=0
    )

    # Link to Stock Move
    stock_move = models.OneToOneField(
        "inventory.StockMove",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sale_return_line",
    )

    class Meta:
        verbose_name = _("Línea de Devolución")
        verbose_name_plural = _("Líneas de Devolución")

    def calculate_subtotal(self):
        if self.unit_price_gross:
            self.subtotal = self.quantity * self.unit_price_gross
        else:
            self.subtotal = self.quantity * self.unit_price
        # `unit_cost` is per product base unit, like the stock move's (#974).
        from inventory.services import UoMService

        uom = self.uom or self.product.uom
        self.total_cost = self.unit_cost * UoMService.convert_quantity(
            Decimal(str(self.quantity)), uom, self.product.uom or uom
        )

    def save(self, *args, **kwargs):
        self.calculate_subtotal()
        super().save(*args, **kwargs)


class DraftCart(models.Model):
    """
    Almacena borradores de carrito del POS por SESIÓN (multi-usuario).
    Los borradores son visibles para todos los usuarios de la sesión.
    Se eliminan al cerrar la sesión o después de 1 día.
    """

    # SESIÓN REQUERIDA - Borradores atados a sesiones, no a usuarios
    pos_session = models.ForeignKey(
        "treasury.POSSession",
        on_delete=models.CASCADE,  # Si sesión se elimina, borradores también
        related_name="draft_carts",
        verbose_name=_("Sesión POS"),
    )

    # Auditoría de quién creó/modificó (para trazabilidad)
    created_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        related_name="created_draft_carts",
        verbose_name=_("Creado Por"),
    )

    last_modified_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        related_name="modified_draft_carts",
        verbose_name=_("Última Modificación Por"),
    )

    # Datos del carrito
    customer = models.ForeignKey(
        "contacts.Contact",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="draft_carts",
        verbose_name=_("Cliente"),
    )

    name = models.CharField(
        _("Nombre"), max_length=255, blank=True, help_text=_("Nombre descriptivo del borrador")
    )

    notes = models.TextField(_("Notas"), blank=True)

    items = models.JSONField(
        _("Items del Carrito"), help_text=_("Estructura JSON con los items del carrito")
    )

    wizard_state = models.JSONField(
        _("Estado del Wizard"),
        null=True,
        blank=True,
        help_text=_("Estado actual del wizard de ventas (paso, datos de DTE, pago, etc.)"),
    )

    total_net = models.DecimalField(_("Total Neto"), max_digits=12, decimal_places=2, default=0)

    total_gross = models.DecimalField(_("Total Bruto"), max_digits=12, decimal_places=2, default=0)

    total_discount_amount = models.DecimalField(
        _("Descuento Total"), max_digits=12, decimal_places=2, default=0
    )

    # Locking — Bloqueo optimista con heartbeat
    locked_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="locked_draft_carts",
        verbose_name=_("Bloqueado Por"),
    )
    locked_at = models.DateTimeField(
        _("Bloqueado Desde"),
        null=True,
        blank=True,
        help_text=_("Última renovación del heartbeat del lock"),
    )
    lock_session_key = models.CharField(
        _("Clave de Sesión del Lock"),
        max_length=64,
        blank=True,
        default="",
        help_text=_("UUID único de la pestaña del navegador que tiene el lock"),
    )

    # ID secuencial dentro de la sesión POS (1, 2, 3…)
    session_local_id = models.IntegerField(
        _("N° Borrador"),
        null=False,
        default=0,
        help_text=_("Número secuencial del borrador dentro de la sesión POS"),
    )

    # Aprobación de crédito POS
    has_pending_approval = models.BooleanField(
        _("Tiene Aprobación Pendiente"),
        default=False,
        help_text=_(
            "Protege el borrador de ser eliminado mientras una aprobación "
            "de crédito POS esté en curso. Se limpia automáticamente al "
            "completar o rechazar la aprobación."
        ),
    )

    # Auditoría temporal
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = _("Borrador de Carrito")
        verbose_name_plural = _("Borradores de Carrito")
        ordering = ["-updated_at"]
        indexes = [
            models.Index(fields=["pos_session", "-updated_at"]),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["pos_session", "session_local_id"],
                name="unique_draft_per_session",
            ),
        ]

    def __str__(self):
        updated = timezone.localtime(self.updated_at).strftime("%d/%m/%Y %H:%M")
        return f"Borrador #{self.session_local_id} - Sesión {self.pos_session_id} ({updated})"


class SaleTrackingEvent(models.Model):
    """
    Seguimiento de quién tocó cada paso de una venta POS (spec 2026-11-10 §5.6).

    Etapa borrador: una fila por (borrador, paso) que se actualiza con el último
    operador. Al cobrar, las filas pasan a la orden (``sale_order``) y se agrega
    CHECKOUT. Después de la venta cada edición desde los drawers agrega una fila.
    ``draft_ref`` no es FK: el borrador se borra con la sesión y la traza no.
    """

    class Step(models.TextChoices):
        CART = "CART", _("Carrito")
        CUSTOMER = "CUSTOMER", _("Cliente")
        DTE = "DTE", _("Documento tributario")
        MANUFACTURING = "MANUFACTURING", _("Detalles de fabricación")
        PAYMENT = "PAYMENT", _("Pago")
        DELIVERY = "DELIVERY", _("Entrega")
        CHECKOUT = "CHECKOUT", _("Cobro")
        DOCUMENT_EDIT = "DOCUMENT_EDIT", _("Edición de documento")
        PARTNER_WITHDRAWAL = "PARTNER_WITHDRAWAL", _("Retiro de socio")

    draft_ref = models.PositiveIntegerField(
        _("Borrador (id)"), null=True, blank=True, db_index=True
    )
    sale_order = models.ForeignKey(
        SaleOrder, on_delete=models.CASCADE, null=True, blank=True, related_name="tracking_events"
    )
    pos_session = models.ForeignKey(
        "treasury.POSSession", on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    step = models.CharField(_("Paso"), max_length=20, choices=Step.choices)
    operator = models.ForeignKey(User, on_delete=models.PROTECT, related_name="+")
    device_user = models.ForeignKey(User, on_delete=models.PROTECT, related_name="+")
    operator_pass = models.ForeignKey(
        "treasury.POSOperatorPass",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    entity_type = models.CharField(max_length=100, blank=True, default="")
    entity_id = models.PositiveIntegerField(null=True, blank=True)
    detail = models.CharField(max_length=255, blank=True, default="")
    occurred_at = models.DateTimeField(_("Fecha"), default=timezone.now)

    class Meta:
        verbose_name = _("Evento de seguimiento de venta")
        verbose_name_plural = _("Eventos de seguimiento de venta")
        ordering = ["occurred_at", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["draft_ref", "step"],
                condition=models.Q(sale_order__isnull=True, draft_ref__isnull=False),
                name="uniq_sale_tracking_open_draft_step",
            )
        ]

    def __str__(self):
        return f"{self.step} · {self.operator_id} · {self.occurred_at:%d/%m/%Y %H:%M}"
