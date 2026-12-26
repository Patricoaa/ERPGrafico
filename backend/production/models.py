from decimal import Decimal

from django.contrib.contenttypes.fields import GenericRelation
from django.core.validators import MinValueValidator
from django.db import models
from django.utils.translation import gettext_lazy as _
from simple_history.models import HistoricalRecords

from core.models.abstracts import TimeStampedModel
from core.utils import get_current_date
from inventory.models import Product, UoM, Warehouse
from sales.models import SaleOrder


class ProductionSettings(models.Model):
    number_format = models.CharField(_("Formato de Numeración"), max_length=50, default="{seq:06d}")
    use_year_prefix = models.BooleanField(_("Usar prefijo de año"), default=False)

    class Meta:
        verbose_name = _("Configuración de Producción")
        verbose_name_plural = _("Configuraciones de Producción")

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def load(cls):
        obj, created = cls.objects.get_or_create(pk=1)
        return obj


def default_stage_data():
    return {"_version": 1}


class WorkOrder(models.Model):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", _("Borrador")
        IN_PROGRESS = "IN_PROGRESS", _("En Proceso")
        FINISHED = "FINISHED", _("Finalizada")
        CANCELLED = "CANCELLED", _("Anulada")

    class Stage(models.TextChoices):
        MATERIAL_ASSIGNMENT = "MATERIAL_ASSIGNMENT", _("Asignación de Materiales")
        MATERIAL_APPROVAL = "MATERIAL_APPROVAL", _("Aprobación de Stock")
        OUTSOURCING_ASSIGNMENT = "OUTSOURCING_ASSIGNMENT", _("Asignación de Tercerizados")
        PREPRESS = "PREPRESS", _("Pre-Impresión")
        PRESS = "PRESS", _("Impresión")
        POSTPRESS = "POSTPRESS", _("Post-Impresión")
        OUTSOURCING_VERIFICATION = "OUTSOURCING_VERIFICATION", _("Verificación de Tercerizados")
        RECTIFICATION = "RECTIFICATION", _("Rectificación")
        FINISHED = "FINISHED", _("Finalizada")
        CANCELLED = "CANCELLED", _("Cancelada")

    number = models.CharField(_("Número OT"), max_length=20, unique=True, editable=False)
    description = models.CharField(_("Descripción"), max_length=255)

    sale_order = models.ForeignKey(
        SaleOrder,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="work_orders",
        help_text="Orden de Venta asociada",
    )

    sale_line = models.ForeignKey(
        "sales.SaleLine",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="work_orders",
        help_text="Línea de venta asociada",
    )

    related_note = models.ForeignKey(
        "billing.Invoice",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="work_orders",
        help_text="Nota de Débito/Crédito que originó esta OT",
    )

    related_contact = models.ForeignKey(
        "contacts.Contact",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="related_work_orders",
        verbose_name=_("Contacto Relacionado"),
        help_text="Contacto relacionado con esta OT (ej: cliente del cliente, dato de facturación)",
    )

    # New fields for manual OT
    is_manual = models.BooleanField(_("Es Manual"), default=False)
    product = models.ForeignKey(
        Product,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="manual_work_orders",
        help_text="Producto fabricable (para OTs manuales)",
    )

    status = models.CharField(
        _("Estado"), max_length=20, choices=Status.choices, default=Status.DRAFT
    )

    current_stage = models.CharField(
        _("Etapa Actual"), max_length=30, choices=Stage.choices, default=Stage.MATERIAL_ASSIGNMENT
    )

    # Store dynamic data for each stage
    stage_data = models.JSONField(
        _("Datos de Etapas"),
        default=default_stage_data,
        blank=True,
        help_text="Datos de diseño, folios, confirmaciones de impresión, etc.",
    )

    warehouse = models.ForeignKey(
        Warehouse,
        on_delete=models.PROTECT,
        related_name="work_orders",
        null=True,
        blank=True,
        help_text="Bodega de donde se obtendrán los materiales",
    )

    estimated_completion_date = models.DateField(
        _("Fecha Estimada de Finalización"), null=True, blank=True
    )
    start_date = models.DateField(_("Fecha de Inicio"), null=True, blank=True)

    # Rectification fields
    actual_quantity_produced = models.DecimalField(
        _("Cantidad Real Producida"),
        max_digits=12,
        decimal_places=4,
        null=True,
        blank=True,
        help_text="Cantidad real fabricada declarada en la rectificación (OTs manuales)",
    )
    is_rectified = models.BooleanField(
        _("Rectificada"),
        default=False,
        help_text="Indica si la OT pasó por el paso de rectificación antes de finalizar",
    )

    attachments = GenericRelation("core.Attachment")
    tasks = GenericRelation("workflow.Task")
    history = HistoricalRecords()

    no_materials_required = models.BooleanField(
        _("Sin materiales de stock"),
        default=False,
        help_text="Si se marca, se omite el paso de aprobación de materiales",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = _("Orden de Trabajo")
        verbose_name_plural = _("Ordenes de Trabajo")
        ordering = ["-id"]
        constraints = [
            # TASK-201: Prevent duplicate active WorkOrders for the same sale_line.
            # Allows re-creation only after cancellation.
            models.UniqueConstraint(
                fields=["sale_line"],
                condition=models.Q(status__in=["DRAFT", "IN_PROGRESS"]),
                name="unique_active_workorder_per_saleline",
            ),
        ]

    def __str__(self):
        return f"{self.display_id} {self.description}"

    @property
    def display_id(self):
        from core.prefix_registry import EntityPrefix, fmt_seq_num

        return f"{EntityPrefix.WORK_ORDER}-{fmt_seq_num(self.number)}"

    @property
    def canonical_stage_data(self) -> dict:
        """
        Returns the stage_data with the latest schema.
        Applies on-the-fly migrations for data lacking versioning.
        """
        data = self.stage_data or {}
        if "_version" not in data:
            # v1 migration
            data["_version"] = 1
        return data

    def approval_requirements(self, task_type: str) -> dict:
        """What completing one of this OT's approval tasks demands, as {key: message}.

        ``comment`` asks for a note, ``evidence`` for at least one attachment; any other key is
        a confirmation the approver must tick. Read by WorkflowService.complete_task (and exposed
        to the wizard).
        """
        if task_type == "OT_PREPRESS_APPROVAL" and self.canonical_stage_data.get("design_needed"):
            return {
                "comment": "Escriba un comentario sobre la aprobación del diseño.",
                "evidence": "Adjunte la evidencia de la aprobación del diseño.",
            }
        return {}

    @property
    def product_info(self):
        """
        Returns product information if associated with a sale line or manual product.
        """
        if self.sale_line and self.sale_line.product:
            product = self.sale_line.product
            return {
                "id": product.id,
                "code": product.internal_code or product.code,
                "name": product.name,
                "quantity": float(self.sale_line.quantity),
                "unit_price": float(self.sale_line.unit_price),
            }
        elif self.is_manual and self.product:
            return {
                "id": self.product.id,
                "code": self.product.internal_code or self.product.code,
                "name": self.product.name,
                "quantity": float(self.stage_data.get("quantity", 0)),
                "unit_price": 0,
            }
        return None

    def _requires_phase(self, phase):
        # 1. The OT's own configuration (stage_data.phases)
        if isinstance(self.stage_data, dict) and "phases" in self.stage_data:
            return bool((self.stage_data["phases"] or {}).get(phase, False))
        # 2. Fallback to the product default (the product's own field, #402)
        product = self.product or (self.sale_line.product if self.sale_line else None)
        if not product:
            return False
        return bool(getattr(product, f"mfg_enable_{phase}"))

    @property
    def requires_prepress(self):
        return self._requires_phase("prepress")

    @property
    def requires_press(self):
        return self._requires_phase("press")

    @property
    def requires_postpress(self):
        return self._requires_phase("postpress")

    @property
    def has_outsourced_materials(self) -> bool:
        """True when the OT has at least one outsourced material line."""
        if (
            hasattr(self, "_prefetched_objects_cache")
            and "materials" in self._prefetched_objects_cache
        ):
            return any(m.is_outsourced for m in self.materials.all())
        return self.materials.filter(is_outsourced=True).exists()

    @property
    def cancellation_limit_stage(self):
        """
        Determines the limit stage for cancellation.
        - PRESS when the OT requires a press phase (production has started)
        - PREPRESS when the OT only requires prepress
        - OUTSOURCING_ASSIGNMENT when the OT is outsourcing-only (no press/prepress)
        - MATERIAL_APPROVAL otherwise
        """
        if self.requires_press:
            return self.Stage.PRESS
        if self.requires_prepress:
            return self.Stage.PREPRESS
        if self.has_outsourced_materials:
            return self.Stage.OUTSOURCING_ASSIGNMENT
        return self.Stage.MATERIAL_APPROVAL

    @property
    def is_cancellable(self):
        """
        Returns True if the Work Order can be cancelled based on its current stage.
        """
        STAGES_SEQUENCE = [
            self.Stage.MATERIAL_ASSIGNMENT,
            self.Stage.MATERIAL_APPROVAL,
            self.Stage.OUTSOURCING_ASSIGNMENT,
            self.Stage.PREPRESS,
            self.Stage.PRESS,
            self.Stage.POSTPRESS,
            self.Stage.OUTSOURCING_VERIFICATION,
            self.Stage.RECTIFICATION,
            self.Stage.FINISHED,
        ]

        limit_stage = self.cancellation_limit_stage
        try:
            current_idx = STAGES_SEQUENCE.index(self.current_stage)
            limit_idx = STAGES_SEQUENCE.index(limit_stage)
            return current_idx <= limit_idx
        except ValueError:
            return False

    def save(self, *args, **kwargs):
        from core.services import SequenceService

        # Sync related_contact from stage_data['contact_id'] if present
        # This ensures OTs created via the checkout flow or manual wizard are correctly linked
        if self.stage_data and isinstance(self.stage_data, dict):
            contact_id = self.stage_data.get("contact_id")
            if contact_id:
                from contacts.models import Contact

                try:
                    # Only update if different to avoid unnecessary work
                    if not self.related_contact_id or self.related_contact_id != int(contact_id):
                        self.related_contact_id = int(contact_id)
                except (Contact.DoesNotExist, ValueError, TypeError):
                    pass

        year_prefix = not self.number and ProductionSettings.load().use_year_prefix
        with SequenceService.numbering(self, WorkOrder, year_prefix=year_prefix):
            super().save(*args, **kwargs)


class ProductionConsumption(models.Model):
    """
    Records material consumption for a Work Order.
    Triggers Stock OUT.
    """

    work_order = models.ForeignKey(WorkOrder, on_delete=models.CASCADE, related_name="consumptions")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="production_usages")
    warehouse = models.ForeignKey(
        Warehouse, on_delete=models.PROTECT, related_name="production_usages"
    )
    quantity = models.DecimalField(
        _("Cantidad"), max_digits=12, decimal_places=4, validators=[MinValueValidator(0)]
    )

    date = models.DateField(_("Fecha"), default=get_current_date)

    # Link to Stock Move
    stock_move = models.OneToOneField(
        "inventory.StockMove",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="production_consumption",
    )

    class Meta:
        verbose_name = _("Consumo Material")
        verbose_name_plural = _("Consumos Materiales")
        ordering = ["-id"]

    def __str__(self):
        from core.prefix_registry import EntityPrefix

        return f"{self.product.name} x {self.quantity} ({EntityPrefix.WORK_ORDER}-{self.work_order.number})"


class WorkOrderMaterial(models.Model):
    """
    Materiales asignados a una OT específica.
    Permite asignar materiales directamente a la OT sin necesidad de un BOM maestro.
    """

    work_order = models.ForeignKey(WorkOrder, on_delete=models.CASCADE, related_name="materials")
    component = models.ForeignKey(
        Product, on_delete=models.PROTECT, related_name="ot_material_usages"
    )
    quantity_planned = models.DecimalField(
        _("Cantidad Planificada"),
        max_digits=12,
        decimal_places=4,
        validators=[MinValueValidator(0)],
    )
    quantity_actual = models.DecimalField(
        _("Cantidad Real"),
        max_digits=12,
        decimal_places=4,
        null=True,
        blank=True,
        validators=[MinValueValidator(0)],
        help_text=_("Declarada en la rectificación; la planificada no se modifica."),
    )
    unit_price_actual = models.DecimalField(
        _("Precio Unitario Real"),
        max_digits=12,
        decimal_places=0,
        null=True,
        blank=True,
        validators=[MinValueValidator(0)],
        help_text=_("Declarado en la rectificación (servicios tercerizados)."),
    )
    quantity_consumed = models.DecimalField(
        _("Cantidad Consumida"),
        max_digits=12,
        decimal_places=4,
        default=0,
        validators=[MinValueValidator(0)],
    )
    uom = models.ForeignKey(UoM, on_delete=models.PROTECT, related_name="ot_materials")

    # Field to track if this came from a BOM or was added manually
    source = models.CharField(
        _("Origen"),
        max_length=20,
        choices=[("BOM", "Lista de Materiales"), ("MANUAL", "Manual")],
    )

    # Outsourcing fields
    is_outsourced = models.BooleanField(_("Es Tercerizado"), default=False)
    supplier = models.ForeignKey(
        "contacts.Contact",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="work_order_materials",
        verbose_name=_("Proveedor"),
    )
    unit_price = models.DecimalField(
        _("Precio Unitario OC"),
        max_digits=12,
        decimal_places=0,
        default=0,
        validators=[MinValueValidator(0)],
    )
    purchase_line = models.ForeignKey(
        "purchasing.PurchaseLine",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="work_order_materials",
        verbose_name=_("Línea de Compra"),
    )

    document_type = models.CharField(
        _("Tipo de Documento"),
        max_length=20,
        choices=[("FACTURA", "Factura"), ("BOLETA", "Boleta")],
        default="FACTURA",
    )

    unit_cost_snapshot = models.DecimalField(
        _("Costo Unitario (Snapshot)"),
        max_digits=12,
        decimal_places=4,
        default=0,
        help_text=_("Costo planificado del material en el momento de crear la OT"),
    )

    # Equivalent materials (ADR-0237). A BOM line is recreated on every edit, so the OT keeps its
    # own stable group key instead of a FK to the line. All null on OTs that predate this: each
    # of their rows is its own group.
    bom_line_group = models.PositiveIntegerField(
        _("Grupo de línea de LdM"),
        null=True,
        blank=True,
        help_text=_("Filas de la misma línea de LdM (primario y equivalentes) comparten grupo"),
    )
    primary_component = models.ForeignKey(
        Product,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
        verbose_name=_("Componente primario"),
    )
    equivalence_factor = models.DecimalField(
        _("Factor de equivalencia"),
        max_digits=12,
        decimal_places=4,
        null=True,
        blank=True,
        help_text=_(
            "Cuánto de este material equivale a una unidad del primario en su línea de LdM "
            "(1 para el primario); permite sumar las cantidades de una línea (ADR-0237)"
        ),
    )
    standard_unit_cost = models.DecimalField(
        _("Costo estándar unitario"),
        max_digits=12,
        decimal_places=4,
        null=True,
        blank=True,
        help_text=_(
            "Costo del primario expresado por unidad de este material (misma base que el "
            "snapshot); el análisis compara lo planificado contra lo real con este costo"
        ),
    )

    created_at = models.DateTimeField(auto_now_add=True)

    @property
    def effective_quantity(self):
        """What was really used: the rectified quantity, else the planned one."""
        return self.quantity_planned if self.quantity_actual is None else self.quantity_actual

    @property
    def effective_unit_price(self):
        return self.unit_price if self.unit_price_actual is None else self.unit_price_actual

    class Meta:
        verbose_name = _("Material de OT")
        verbose_name_plural = _("Materiales de OT")
        # TASK-207: Replace strict unique_together with a flexible constraint
        # that allows the same component with different supplier/UoM (outsourcing).
        constraints = [
            # TASK-207: Flexible constraint allowing same component with different
            # supplier/UoM (outsourcing). nulls_distinct=False treats NULL == NULL
            # so two stock rows (supplier=None) of the same component+uom are blocked.
            models.UniqueConstraint(
                fields=["work_order", "component", "is_outsourced", "supplier", "uom"],
                name="unique_workorder_material_variant",
                nulls_distinct=False,  # NULL == NULL: two stock rows with same component+uom are blocked
            ),
        ]

    def save(self, *args, **kwargs):
        if not self.pk and not self.unit_cost_snapshot:
            if self.component and hasattr(self.component, "cost_price"):
                self.unit_cost_snapshot = self.component.cost_price or 0
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.component.name} ({self.work_order.number})"


class WorkOrderHistory(models.Model):
    """
    Track history of stage changes and important actions.
    """

    class Event(models.TextChoices):
        ENTERED = "ENTERED", _("Etapa iniciada")
        REOPENED = "REOPENED", _("Etapa reabierta")
        EDITED = "EDITED", _("Etapa editada")
        NOTE = "NOTE", _("Registro")

    work_order = models.ForeignKey(
        WorkOrder, on_delete=models.CASCADE, related_name="stage_history"
    )
    stage = models.CharField(max_length=30)
    # What happened to `stage`: entered by a transition, reopened (backward move) or
    # edited while closed. The wizard's step panel lists these per stage.
    event = models.CharField(max_length=20, choices=Event.choices, default=Event.ENTERED)
    status = models.CharField(max_length=20)
    notes = models.TextField(blank=True)
    user = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = _("Historial de OT")
        verbose_name_plural = _("Historiales de OT")


class BillOfMaterials(models.Model):
    """
    Lista de materiales para productos fabricables.
    Define qué materiales se necesitan para producir 1 unidad del producto.
    """

    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="boms",
        limit_choices_to={"product_type": "MANUFACTURABLE"},
        help_text="Producto fabricable",
    )
    name = models.CharField(_("Nombre"), max_length=255, help_text="Ej: BOM Camiseta Roja v1")
    active = models.BooleanField(
        _("Activo"), default=True, help_text="Solo puede haber un BOM activo por producto"
    )

    yield_quantity = models.DecimalField(
        _("Rendimiento"),
        max_digits=12,
        decimal_places=4,
        default=1,
        validators=[MinValueValidator(Decimal("0.0001"))],
        help_text="Cantidad producida por esta receta",
    )
    yield_uom = models.ForeignKey(
        UoM,
        on_delete=models.SET_NULL,
        related_name="bom_yields",
        verbose_name=_("Unidad de Rendimiento"),
        null=True,
        blank=True,
        help_text="Unidad en la que se expresa el rendimiento (se usa la unidad base del producto si se omite)",
    )

    # TASK-314: Estimated minutes per production stage — used to suggest due_date on OT creation
    estimated_prepress_min = models.PositiveIntegerField(_("Minutos Pre-Impresión"), default=0)
    estimated_press_min = models.PositiveIntegerField(_("Minutos Impresión"), default=0)
    estimated_postpress_min = models.PositiveIntegerField(_("Minutos Post-Impresión"), default=0)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def total_estimated_minutes(self):
        return self.estimated_prepress_min + self.estimated_press_min + self.estimated_postpress_min

    class Meta:
        verbose_name = _("Lista de Materiales (BOM)")
        verbose_name_plural = _("Listas de Materiales (BOMs)")
        ordering = ["-id"]

    def __str__(self):
        status = "✓" if self.active else "✗"
        yield_str = (
            f" ({self.yield_quantity} {self.yield_uom.name if self.yield_uom else ''})".strip()
            if self.yield_quantity != 1
            else ""
        )
        return f"{status} {self.name}{yield_str} - {self.product.name}"

    def save(self, *args, **kwargs):
        # If this BOM is being set as active, deactivate other BOMs for the same product
        if self.active:
            BillOfMaterials.objects.filter(product=self.product, active=True).exclude(
                pk=self.pk
            ).update(active=False)

            # Sync product has_bom flag
            if not self.product.has_bom:
                self.product.has_bom = True
                self.product.save(update_fields=["has_bom"])

        super().save(*args, **kwargs)

    @classmethod
    def get_active_bom_for_product(cls, product):
        """Get the active BOM for a product (including variants)."""
        return cls.objects.filter(product=product, active=True).first()


class BillOfMaterialsLine(models.Model):
    """
    Línea individual de la lista de materiales.
    Especifica un componente necesario para fabricar el producto.
    """

    bom = models.ForeignKey(BillOfMaterials, on_delete=models.CASCADE, related_name="lines")
    component = models.ForeignKey(
        Product,
        on_delete=models.PROTECT,
        related_name="used_in_boms",
        help_text="Producto componente/material",
    )
    quantity = models.DecimalField(
        _("Cantidad"),
        max_digits=12,
        decimal_places=4,
        validators=[MinValueValidator(0)],
        help_text="Cantidad necesaria por unidad producida",
    )
    uom = models.ForeignKey(
        UoM,
        on_delete=models.PROTECT,
        related_name="bom_lines",
        verbose_name=_("Unidad de Medida"),
        null=True,
        blank=True,
    )

    # Outsourcing fields (for outsourced service lines)
    is_outsourced = models.BooleanField(_("Es Tercerizado"), default=False)
    supplier = models.ForeignKey(
        "contacts.Contact",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="bom_lines",
        verbose_name=_("Proveedor"),
    )
    unit_price = models.DecimalField(
        _("Precio Unitario Neto"),
        max_digits=12,
        decimal_places=0,
        default=0,
        validators=[MinValueValidator(0)],
        help_text="Precio neto por unidad (sin IVA)",
    )
    document_type = models.CharField(
        _("Tipo de Documento"),
        max_length=20,
        choices=[("FACTURA", "Factura"), ("BOLETA", "Boleta")],
        default="FACTURA",
    )

    sequence = models.IntegerField(_("Secuencia"), default=10, help_text="Orden de visualización")

    class Meta:
        verbose_name = _("Línea de BOM")
        verbose_name_plural = _("Líneas de BOM")
        ordering = ["sequence", "id"]
        unique_together = [["bom", "component"]]

    def __str__(self):
        return f"{self.component.code} x {self.quantity} {self.uom.name if self.uom else ''}"


class BillOfMaterialsLineSubstitute(TimeStampedModel):
    """Material equivalente de una línea de LdM (ADR-0237).

    El `component` de la línea es el primario; los sustitutos se ordenan por `priority`
    (1 en adelante). La cantidad de un sustituto es `cantidad de la línea × quantity_factor`,
    en la unidad de la línea. Las líneas se recrean en cada edición: nada debe apuntarlas por FK.
    """

    line = models.ForeignKey(
        BillOfMaterialsLine, on_delete=models.CASCADE, related_name="substitutes"
    )
    component = models.ForeignKey(
        Product,
        on_delete=models.PROTECT,
        related_name="substitute_in_boms",
        help_text="Producto equivalente al componente de la línea",
    )
    priority = models.PositiveSmallIntegerField(
        _("Prioridad"), default=1, help_text="1 es el primer respaldo; menor se usa antes"
    )
    quantity_factor = models.DecimalField(
        _("Factor de cantidad"),
        max_digits=8,
        decimal_places=4,
        default=Decimal("1"),
        validators=[MinValueValidator(Decimal("0.0001"))],
        help_text="Multiplica la cantidad de la línea cuando se usa este sustituto",
    )

    class Meta:
        verbose_name = _("Sustituto de línea de BOM")
        verbose_name_plural = _("Sustitutos de línea de BOM")
        ordering = ["priority", "id"]
        unique_together = [["line", "component"]]

    def __str__(self):
        return f"{self.component.code} (x{self.quantity_factor})"
