import logging
import re
from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models
from django.utils.translation import gettext_lazy as _

from core.edit_policy import DRAFT_ONLY_DOCUMENT
from core.mixins import TotalsCalculationMixin
from core.models import DocumentNotesMixin, TransactionalDocument
from core.services import SequenceService
from core.strategies.totals import NetFirstTotals
from core.utils import get_current_date
from inventory.models import Product, Warehouse

logger = logging.getLogger(__name__)


class PurchaseOrder(TransactionalDocument, DocumentNotesMixin, TotalsCalculationMixin):
    edit_policy = DRAFT_ONLY_DOCUMENT  # ADR-0091

    class Status(models.TextChoices):
        DRAFT = "DRAFT", _("Borrador")
        CONFIRMED = "CONFIRMED", _("Confirmado")
        CANCELLED = "CANCELLED", _("Anulado")
        # ADR-0084: recepción, facturación y pago son ejes propios (receiving_status,
        # invoicing_status, payment_status); ya no son estados de la OC.

    class ReceivingStatus(models.TextChoices):
        PENDING = "PENDING", _("Pendiente")
        PARTIAL = "PARTIAL", _("Parcial")
        RECEIVED = "RECEIVED", _("Recibido")

    class InvoicingStatus(models.TextChoices):
        PENDING = "PENDING", _("Pendiente")
        PARTIAL = "PARTIAL", _("Parcial")
        INVOICED = "INVOICED", _("Facturado")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._initial_status = self.status

    class PaymentMethod(models.TextChoices):
        CASH = "CASH", _("Efectivo")
        CARD = "CARD", _("Tarjeta")
        TRANSFER = "TRANSFER", _("Transferencia")
        CHECK = "CHECK", _("Cheque")
        CREDIT = "CREDIT", _("Crédito")

    # T-17 — Strategy Pattern (P-02.A): reemplaza el antipatrón __class__.__name__
    totals_strategy = NetFirstTotals

    # status: redeclarado con choices y default concretos
    status = models.CharField(
        _("Estado"), max_length=20, choices=Status.choices, default=Status.DRAFT
    )
    # journal_entry: redeclarado para exponer reverso 'purchase_order' (el abstracto usa '+')
    journal_entry = models.OneToOneField(
        "accounting.JournalEntry",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="purchase_order",
    )

    terms_snapshot = models.TextField(
        _("Texto fijo al confirmar"),
        blank=True,
        default="",
        editable=False,
        help_text=_("Copia del texto fijo vigente al confirmar; el PDF la imprime (ADR-0169 §6)."),
    )
    supplier_reference = models.CharField(
        _("Referencia Proveedor"), max_length=50, blank=True, help_text="Ej: Nro Factura Proveedor"
    )
    supplier = models.ForeignKey(
        "contacts.Contact", on_delete=models.PROTECT, related_name="purchase_orders"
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
        related_name="purchase_orders",
        verbose_name=_("Método de Pago (Ref)"),
        help_text=_("FK a treasury.PaymentMethod. Reemplaza el campo legacy payment_method."),
    )
    warehouse = models.ForeignKey(
        Warehouse,
        on_delete=models.PROTECT,
        related_name="purchases",
        help_text="Bodega de recepción",
        null=True,
        blank=True,
    )

    # Receiving fields
    receiving_status = models.CharField(
        _("Estado de Recepción"),
        max_length=20,
        choices=ReceivingStatus.choices,
        default=ReceivingStatus.PENDING,
    )
    # ADR-0081 / D1.4: facturación por cantidad (Pendiente / Parcial / Facturado)
    invoicing_status = models.CharField(
        _("Estado de Facturación"),
        max_length=20,
        choices=InvoicingStatus.choices,
        default=InvoicingStatus.PENDING,
    )
    receipt_date = models.DateField(_("Fecha de Recepción Planificada"), null=True, blank=True)

    # Links
    work_order = models.ForeignKey(
        "production.WorkOrder",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="purchase_orders",
        verbose_name=_("Orden de Trabajo"),
    )

    class Meta:
        verbose_name = _("Orden de compras y servicios")
        verbose_name_plural = _("Ordenes de compras y servicios")

    def __str__(self):
        return f"{self.display_id} {self.supplier.name}"

    @property
    def display_id(self):
        from core.prefix_registry import EntityPrefix, fmt_seq_num

        return f"{EntityPrefix.PURCHASE_ORDER}-{fmt_seq_num(self.number)}"

    @property
    def effective_total(self):
        """Returns the net value of the order considering all posted notes (ND increase, NC decrease).

        Facturas vigentes: emitidas y borradores (folio pendiente); se excluyen las anuladas
        (ADR-0081, ADR-0084).
        """
        from billing.models import Invoice

        ACTIVE_STATUSES = [Invoice.Status.DRAFT, Invoice.Status.POSTED]
        invoices = self.invoices.filter(status__in=ACTIVE_STATUSES)
        if not invoices.exists():
            return self.total

        # If we have a finalized invoice flow, use the sum of documents.
        # Otherwise, use original total as base if no primary invoice exists.
        primary_types = [
            Invoice.DTEType.FACTURA,
            Invoice.DTEType.FACTURA_EXENTA,
            Invoice.DTEType.BOLETA,
            Invoice.DTEType.BOLETA_EXENTA,
            Invoice.DTEType.PURCHASE_INV,
        ]
        has_primary = invoices.filter(dte_type__in=primary_types).exists()

        if not has_primary:
            base: Decimal = self.total
        else:
            base: Decimal = Decimal("0")

        for inv in invoices:
            if inv.dte_type in primary_types or inv.dte_type == Invoice.DTEType.NOTA_DEBITO:
                base += Decimal(str(inv.total))
            elif inv.dte_type == Invoice.DTEType.NOTA_CREDITO:
                base -= Decimal(str(inv.total))
        return base

    @property
    def total_paid(self):
        """Calculates the total amount paid for this order (excluding Note-specific payments)"""
        # Exclude payments specific to Notes (NC/ND) to keep PO Hub status pure
        from treasury.selectors import PaymentSelector

        return PaymentSelector.paid_amount(
            self.payments.all(),
            sale_side=False,
            exclude_note_payments=True,
            allocations=self.payment_allocations.all(),
            fk_field="purchase_order",
            document=self,
        )

    @property
    def pending_amount(self):
        """Calculates the remaining amount to be paid based on Primary Invoices or Total"""
        # Iteración en Python: respeta prefetch_related (listas sin N+1)
        primary_invoices = [
            inv
            for inv in self.invoices.all()
            if inv.dte_type in ("FACTURA", "BOLETA", "PURCHASE_INV") and inv.status != "CANCELLED"
        ]

        if primary_invoices:
            base_total = sum(inv.total for inv in primary_invoices)
        else:
            base_total = self.total

        return base_total - self.total_paid

    def save(self, *args, **kwargs):
        # Una OC nueva siempre toma el siguiente número, aunque venga con uno.
        if not self.pk:
            self.number = ""

        with SequenceService.numbering(self, PurchaseOrder):
            super().save(*args, **kwargs)
        self._initial_status = self.status

    @property
    def payment_status(self):
        """Eje de pago (ADR-0084): UNPAID · PARTIAL · PAID, derivado del saldo."""
        from core.payment_status import PaymentStatus

        pending = self.pending_amount
        if pending <= 0:
            return PaymentStatus.PAID
        return PaymentStatus.PARTIAL if self.total_paid > 0 else PaymentStatus.UNPAID

    def on_fully_paid(self) -> None:
        """
        La OC acaba de quedar pagada (TreasuryService, ADR-0084): avanza la suscripción
        asociada. Antes lo disparaba la transición de estado a PAID en save().
        """
        self._handle_subscription_advancement()

    def _handle_subscription_advancement(self):
        """
        Check if this PO is associated with a subscription and advance its payment date.
        """
        if not self.notes:
            return

        # Look for subscription_id and period_date in notes
        # Format: [METADATA] subscription_id=X, period_date=YYYY-MM-DD
        sub_id_match = re.search(r"subscription_id=(\d+)", self.notes)
        period_match = re.search(r"period_date=(\d{4}-\d{2}-\d{2})", self.notes)
        if not sub_id_match or not period_match:
            return
        from inventory.models import Subscription
        from inventory.subscription_service import SubscriptionService

        sub = Subscription.objects.filter(id=int(sub_id_match.group(1))).first()
        if not sub:
            return
        # Solo avanza el período que esta OC paga: pagar dos veces la misma OC, o una OC
        # de un período ya superado, no adelanta la suscripción otra vez.
        if sub.next_payment_date is None or sub.next_payment_date.isoformat() != period_match.group(
            1
        ):
            logger.info(
                "OC %s paga el período %s; la suscripción %s está en %s: no avanza.",
                self.number,
                period_match.group(1),
                sub.id,
                sub.next_payment_date,
            )
            return
        old_date = sub.next_payment_date
        sub.next_payment_date = SubscriptionService.calculate_next_payment_date(sub)
        sub.save(update_fields=["next_payment_date", "updated_at"])
        logger.info(
            "Suscripción %s avanza de %s a %s por el pago de la OC %s.",
            sub.id,
            old_date,
            sub.next_payment_date,
            self.number,
        )

    # --- T-57: Polymorphic invoice hooks ---
    # Estos métodos eliminan los isinstance(invoice.source_order, SaleOrder/PurchaseOrder)
    # de billing/services.py. Cada modelo sabe cómo comportarse en contexto de facturación.

    def revert_after_invoice_cancellation(self) -> None:
        """
        Gancho al anular la última factura principal de la orden (BillingService.annul_invoice).
        ADR-0084: facturar ya no cambia el estado de la OC; `invoicing_status` lo recalcula
        InvoicingService.
        """

    def describe_for_invoice_journal(self, number: str, dte_display: str) -> str:
        """
        Genera la descripción del asiento contable al confirmar la factura.
        Para PurchaseOrder: '<DTE_display> Compra <folio> - OC <OCS_number>'.
        Invocado por BillingService.confirm_invoice().
        """
        return f"{dte_display} Compra {number} - OC {self.number}"

    def get_invoice_supplier_id(self):
        """
        Retorna el supplier_id relevante para validar unicidad de folio.
        Para PurchaseOrder: self.supplier_id (los folios de compra son únicos por proveedor).
        Para SaleOrder: None.
        Invocado por BillingService.confirm_invoice().
        """
        return self.supplier_id

    # --- T-57 ampliado: Polymorphic treasury hooks ---

    def is_sale_document(self) -> bool:
        """Indica si el documento corresponde a una venta. PurchaseOrder → False."""
        return False

    def get_customer_for_payment(self):
        """Retorna el contacto cliente relevante para la cuenta contable. PurchaseOrder → None (es proveedor)."""
        return None


class PurchaseLine(models.Model):
    order = models.ForeignKey(PurchaseOrder, on_delete=models.CASCADE, related_name="lines")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="purchase_lines")
    quantity = models.DecimalField(
        _("Cantidad"), max_digits=10, decimal_places=2, validators=[MinValueValidator(0)]
    )
    uom = models.ForeignKey(
        "inventory.UoM",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="purchase_lines",
        verbose_name=_("Unidad"),
    )
    unit_cost = models.DecimalField(
        _("Costo Unitario"), max_digits=12, decimal_places=0, validators=[MinValueValidator(0)]
    )
    tax_rate = models.DecimalField(
        _("Tasa Impuesto %"),
        max_digits=5,
        decimal_places=2,
        default=19.00,
        validators=[MinValueValidator(0)],
    )

    subtotal = models.DecimalField(_("Subtotal"), max_digits=12, decimal_places=0, editable=False)

    # Track received quantity
    quantity_received = models.DecimalField(
        _("Cantidad Recibida"),
        max_digits=10,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
        help_text="Cantidad total recibida de esta línea",
    )
    # ADR-0081: Σ líneas de facturas principales no anuladas (InvoicingService)
    quantity_invoiced = models.DecimalField(
        _("Cantidad Facturada"), max_digits=10, decimal_places=2, default=0
    )

    related_note = models.ForeignKey(
        "billing.Invoice",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="note_purchase_lines",
        help_text="Nota que originó esta línea adicional",
    )

    def calculate_subtotal(self):
        self.subtotal = self.quantity * self.unit_cost

    def save(self, *args, **kwargs):
        self.calculate_subtotal()

        # Validation: UoM Category must match product category
        if self.product and self.uom and self.product.uom:
            if self.product.uom.category_id != self.uom.category_id:
                from django.core.exceptions import ValidationError

                raise ValidationError(
                    f"La unidad {self.uom.name} no pertenece a la categoría {self.product.uom.category.name}"
                )

        super().save(*args, **kwargs)

    @property
    def quantity_pending(self):
        """Returns the quantity still pending receipt"""
        return self.quantity - self.quantity_received


class PurchaseReceipt(TransactionalDocument, DocumentNotesMixin, TotalsCalculationMixin):
    """
    Represents a receipt of a purchase order.
    Can be partial or complete.
    """

    edit_policy = DRAFT_ONLY_DOCUMENT  # ADR-0091

    class Status(models.TextChoices):
        DRAFT = "DRAFT", _("Borrador")
        CONFIRMED = "CONFIRMED", _("Confirmado")
        CANCELLED = "CANCELLED", _("Anulado")

    totals_strategy = NetFirstTotals

    status = models.CharField(
        _("Estado"), max_length=20, choices=Status.choices, default=Status.DRAFT
    )
    journal_entry = models.OneToOneField(
        "accounting.JournalEntry",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="purchase_receipt",
    )

    purchase_order = models.ForeignKey(
        PurchaseOrder, on_delete=models.PROTECT, related_name="receipts"
    )
    warehouse = models.ForeignKey(
        Warehouse,
        on_delete=models.PROTECT,
        related_name="purchase_receipts",
        help_text="Bodega de recepción",
    )

    receipt_date = models.DateField(_("Fecha de Recepción"))
    delivery_reference = models.CharField(
        _("Referencia de Despacho/Guía"), max_length=100, blank=True
    )

    # Optional link to the Credit/Debit Note if issued
    related_note = models.ForeignKey(
        "billing.Invoice",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="purchase_receipts",
    )

    class Meta:
        verbose_name = _("Recepción de Compra")
        verbose_name_plural = _("Recepciones de Compra")
        ordering = ["-id"]

    def __str__(self):
        return f"{self.display_id} ({self.purchase_order.display_id})"

    @property
    def display_id(self):
        from core.prefix_registry import EntityPrefix, fmt_seq_num

        return f"{EntityPrefix.PURCHASE_RECEIPT}-{fmt_seq_num(self.number)}"

    def save(self, *args, **kwargs):
        with SequenceService.numbering(self, PurchaseReceipt):
            super().save(*args, **kwargs)


class PurchaseReceiptLine(models.Model):
    """
    Individual line of a receipt.
    Links to the original purchase line and tracks quantity received and cost.
    """

    receipt = models.ForeignKey(PurchaseReceipt, on_delete=models.CASCADE, related_name="lines")
    purchase_line = models.ForeignKey(
        PurchaseLine, on_delete=models.PROTECT, related_name="receipt_lines"
    )
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="receipt_lines")

    quantity_received = models.DecimalField(
        _("Cantidad Recibida"),
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(0)],
        help_text="Cantidad recibida en esta recepción",
    )

    uom = models.ForeignKey(
        "inventory.UoM",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="receipt_lines",
        verbose_name=_("Unidad"),
    )

    # Link to Stock Move
    stock_move = models.OneToOneField(
        "inventory.StockMove",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="purchase_receipt_line",
    )

    # Cost tracking (allows updating cost price upon receipt)
    unit_cost = models.DecimalField(
        _("Costo Unitario Real"),
        max_digits=12,
        decimal_places=0,
        validators=[MinValueValidator(0)],
        help_text="Costo unitario real al momento de la recepción",
    )
    total_cost = models.DecimalField(
        _("Costo Total"), max_digits=12, decimal_places=0, editable=False
    )

    class Meta:
        verbose_name = _("Línea de Recepción")
        verbose_name_plural = _("Líneas de Recepción")

    def __str__(self):
        return f"{self.product.code} x {self.quantity_received}"

    def calculate_total_cost(self):
        self.total_cost = self.quantity_received * self.unit_cost

    def save(self, *args, **kwargs):
        self.calculate_total_cost()
        super().save(*args, **kwargs)


class PurchaseReturn(TransactionalDocument, DocumentNotesMixin, TotalsCalculationMixin):
    """
    Represents a return of goods to a supplier (linked to a Purchase Order).
    Used to process logistics before or after a Credit Note.
    """

    edit_policy = DRAFT_ONLY_DOCUMENT  # ADR-0091

    class Status(models.TextChoices):
        DRAFT = "DRAFT", _("Borrador")
        CONFIRMED = "CONFIRMED", _("Confirmado")  # Stock moves created
        CANCELLED = "CANCELLED", _("Anulado")

    totals_strategy = NetFirstTotals

    status = models.CharField(
        _("Estado"), max_length=20, choices=Status.choices, default=Status.DRAFT
    )
    journal_entry = models.OneToOneField(
        "accounting.JournalEntry",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="purchase_return",
    )

    purchase_order = models.ForeignKey(
        PurchaseOrder, on_delete=models.PROTECT, related_name="returns"
    )
    warehouse = models.ForeignKey(
        Warehouse,
        on_delete=models.PROTECT,
        related_name="purchase_returns",
        help_text="Bodega de origen",
    )

    date = models.DateField(_("Fecha de Devolución"))

    # Financial Totals (Reference value of returned goods)
    total_cost = models.DecimalField(
        _("Costo Total (COGS Reverso)"), max_digits=12, decimal_places=0, default=0
    )

    # Optional link to the Credit Note if issued
    credit_note = models.ForeignKey(
        "billing.Invoice",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="purchase_returns",
    )

    class Meta:
        verbose_name = _("Devolución de Compra")
        verbose_name_plural = _("Devoluciones de Compra")
        ordering = ["-id"]

    def __str__(self):
        return f"{self.display_id} ({self.purchase_order.display_id})"

    @property
    def display_id(self):
        from core.prefix_registry import EntityPrefix, fmt_seq_num

        return f"{EntityPrefix.PURCHASE_RETURN}-{fmt_seq_num(self.number)}"

    def save(self, *args, **kwargs):
        with SequenceService.numbering(self, PurchaseReturn):
            super().save(*args, **kwargs)


class PurchaseReturnLine(models.Model):
    return_doc = models.ForeignKey(PurchaseReturn, on_delete=models.CASCADE, related_name="lines")
    product = models.ForeignKey(
        Product, on_delete=models.PROTECT, related_name="purchase_return_lines"
    )
    uom = models.ForeignKey(
        "inventory.UoM",
        on_delete=models.PROTECT,
        related_name="purchase_return_lines",
        null=True,
        blank=True,
    )

    quantity = models.DecimalField(
        _("Cantidad"), max_digits=10, decimal_places=2, default=0, validators=[MinValueValidator(0)]
    )

    # Value reference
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
        related_name="purchase_return_line",
    )

    class Meta:
        verbose_name = _("Línea de Devolución de Compra")
        verbose_name_plural = _("Líneas de Devolución de Compra")

    def calculate_total_cost(self):
        self.total_cost = self.quantity * self.unit_cost

    def save(self, *args, **kwargs):
        self.calculate_total_cost()
        super().save(*args, **kwargs)
