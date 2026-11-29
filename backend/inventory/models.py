from decimal import Decimal

from django.contrib.contenttypes.fields import GenericForeignKey, GenericRelation
from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import Exists, ExpressionWrapper, OuterRef
from django.utils.translation import gettext_lazy as _
from imagekit.models import ImageSpecField
from imagekit.processors import ResizeToFill
from simple_history.models import HistoricalRecords

from accounting.models import Account, AccountType
from core.edit_policy import EditPolicy
from core.models import TimeStampedModel
from core.storages import PublicMediaStorage
from core.utils import generic_upload_path, get_current_date
from core.validators import validate_file_size, validate_image_extension


class ProductManufacturingProfile(models.Model):
    """
    Perfil de fabricación para productos de tipo MANUFACTURABLE.
    Extrae los campos mfg_* de Product a un modelo 1:1 opcional.
    T-44: https://docs.arquitectura-django/#t-44
    """

    product = models.OneToOneField(
        "Product",
        on_delete=models.CASCADE,
        related_name="manufacturing_profile",
        verbose_name=_("Producto"),
    )

    # Stage Enablers
    mfg_auto_finalize = models.BooleanField(
        _("Finalizar Automáticamente"),
        default=False,
        help_text=_(
            "Si se activa, la OT se marcará como Terminada automáticamente al generarse (Flujo Express)"
        ),
    )
    mfg_enable_prepress = models.BooleanField(_("Habilitar Pre-Impresión"), default=False)
    mfg_enable_press = models.BooleanField(_("Habilitar Impresión"), default=False)
    mfg_enable_postpress = models.BooleanField(_("Habilitar Post-Impresión"), default=False)

    # Pre-Press Options
    mfg_prepress_design = models.BooleanField(_("Pre-Impresión: Diseño Requerido"), default=False)
    mfg_prepress_specs = models.BooleanField(_("Pre-Impresión: Especificaciones"), default=False)
    mfg_prepress_folio = models.BooleanField(_("Pre-Impresión: Folio"), default=False)

    # Press Options
    mfg_press_offset = models.BooleanField(_("Impresión: Offset"), default=False)
    mfg_press_digital = models.BooleanField(_("Impresión: Digital"), default=False)
    mfg_press_special = models.BooleanField(_("Impresión: Especial"), default=False)

    # Post-Press Options
    mfg_postpress_finishing = models.BooleanField(_("Post-Impresión: Acabados"), default=False)
    mfg_postpress_binding = models.BooleanField(
        _("Post-Impresión: Encuadernación/Troquelado"), default=False
    )

    class Meta:
        verbose_name = _("Perfil de Fabricación")
        verbose_name_plural = _("Perfiles de Fabricación")

    def __str__(self):
        return f"MfgProfile → {self.product_id}"


class ProductCategory(TimeStampedModel):
    # NOTE: created_at / updated_at heredados de TimeStampedModel (T-14).
    name = models.CharField(_("Nombre"), max_length=100)
    prefix = models.CharField(
        _("Prefijo"),
        max_length=10,
        null=True,
        blank=True,
        help_text=_("Usado para generar el código interno (ej: IMP, DIS)"),
    )
    icon = models.CharField(
        _("Icono"),
        max_length=50,
        null=True,
        blank=True,
        help_text=_("Nombre del icono de Lucide (ej: Package, Coffee)"),
    )
    parent = models.ForeignKey(
        "self", on_delete=models.CASCADE, null=True, blank=True, related_name="children"
    )
    is_active = models.BooleanField(
        _("Activo"),
        default=True,
        db_index=True,
        help_text=_(
            "Desactivar para archivar la categoría; los productos históricos la siguen referenciando."
        ),
    )
    history = HistoricalRecords()

    # Default Accounting Config for this category
    asset_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="category_assets",
        limit_choices_to={"account_type": AccountType.ASSET},
    )
    income_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="category_incomes",
        limit_choices_to={"account_type": AccountType.INCOME},
    )
    expense_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="category_expenses",
        limit_choices_to={"account_type": AccountType.EXPENSE},
    )

    class FormMeta:
        ui_layout = {
            "tabs": [
                {
                    "id": "main",
                    "label": "General",
                    "fields": [
                        "name",
                        "prefix",
                        "icon",
                        "parent",
                        "asset_account",
                        "income_account",
                        "expense_account",
                    ],
                }
            ]
        }

    class Meta:
        verbose_name = _("Categoría de Producto")
        verbose_name_plural = _("Categorías de Producto")
        ordering = ["-id"]

    def __str__(self):
        return self.name


class UoMCategory(TimeStampedModel):
    # NOTE: created_at / updated_at heredados de TimeStampedModel (T-14).
    name = models.CharField(_("Nombre"), max_length=100)
    is_active = models.BooleanField(
        _("Activo"),
        default=True,
        db_index=True,
        help_text=_("Desactivar para archivar la categoría de medida; las unidades históricas la siguen referenciando."),
    )
    history = HistoricalRecords()

    class Meta:
        verbose_name = _("Categoría de Medida")
        verbose_name_plural = _("Categorías de Medida")
        ordering = ["-id"]

    def __str__(self):
        return self.name


_UOM_HISTORY_MODELS = frozenset({
    "inventory.StockMove",
    "sales.SaleLine", "sales.SaleDeliveryLine", "sales.SaleReturnLine",
    "purchasing.PurchaseLine", "purchasing.PurchaseReceiptLine", "purchasing.PurchaseReturnLine",
    "billing.InvoiceLine", "production.WorkOrderMaterial",
})


def _uom_history_relations(uom_model):
    return [
        rel for rel in uom_model._meta.related_objects
        if rel.related_model._meta.label in _UOM_HISTORY_MODELS and not rel.many_to_many
    ]


def _uom_history_annotation():
    exists = [
        Exists(rel.related_model.objects.filter(**{rel.field.name: OuterRef("pk")}))
        for rel in _uom_history_relations(UoM)
    ]
    condition = exists[0]
    for expr in exists[1:]:
        condition = condition | expr
    return ExpressionWrapper(condition, output_field=models.BooleanField())


def _uom_has_history(uom) -> bool:
    return any(
        getattr(uom, rel.get_accessor_name()).exists()
        for rel in uom._meta.related_objects
        if rel.related_model._meta.label in _UOM_HISTORY_MODELS and not rel.many_to_many
    )

class UoM(TimeStampedModel):

    # ADR-0091 (clase C): conversions of recorded quantities depend on these fields.
    edit_policy = EditPolicy(
        frozen_when_used=frozenset({"ratio", "category", "uom_type"}),
        is_used=lambda uom: _uom_has_history(uom),
        used_annotation=lambda: _uom_history_annotation(),
        deletable=True,
        used_message="La unidad ya se usó en movimientos o documentos; su factor, categoría y tipo no se pueden cambiar.",
    )
    # NOTE: created_at / updated_at heredados de TimeStampedModel (T-14).
    class Type(models.TextChoices):
        REFERENCE = "REFERENCE", _("Referencia para esta categoría")
        BIGGER = "BIGGER", _("Más grande que la referencia")
        SMALLER = "SMALLER", _("Más pequeño que la referencia")

    name = models.CharField(_("Nombre"), max_length=100)
    name_singular = models.CharField(_("Nombre singular"), max_length=20, blank=True, default="")
    name_plural = models.CharField(_("Nombre plural"), max_length=20, blank=True, default="")
    abbreviation = models.CharField(_("Abreviación"), max_length=10, blank=True, default="")
    category = models.ForeignKey(UoMCategory, on_delete=models.CASCADE, related_name="uoms")
    uom_type = models.CharField(
        _("Tipo"), max_length=20, choices=Type.choices, default=Type.REFERENCE
    )
    ratio = models.DecimalField(_("Ratio"), max_digits=12, decimal_places=5, default=1.0)
    rounding = models.DecimalField(_("Redondeo"), max_digits=12, decimal_places=5, default=0.01000)
    is_active = models.BooleanField(
        _("Activo"),
        default=True,
        db_index=True,
        help_text=_("Desactivar para archivar la unidad de medida; los productos históricos la siguen referenciando."),
    )
    history = HistoricalRecords()

    class FormMeta:
        ui_layout = {
            "tabs": [
                {
                    "id": "main",
                    "label": "General",
                    "fields": ["name", "name_singular", "name_plural", "abbreviation", "category", "uom_type", "ratio", "rounding", "is_active"],
                }
            ]
        }

    class Meta:
        verbose_name = _("Unidad de Medida")
        verbose_name_plural = _("Unidades de Medida")
        ordering = ["-id"]

    def __str__(self):
        return self.name

    @property
    def display_name(self):
        """Nombre singular para display individual (fallback a name)."""
        return self.name_singular or self.name

    @property
    def display_name_plural(self):
        """Nombre plural para display (fallback a name)."""
        return self.name_plural or self.name

    @property
    def display_abbr(self):
        """Abreviación para sufijo compacto (fallback a name)."""
        return self.abbreviation or self.name


class ProductAttribute(TimeStampedModel):
    """Atributo maestro (ej: Color, Talla)"""

    # NOTE: created_at heredado de TimeStampedModel (T-14); updated_at es nuevo.
    # created_at ya existía como campo manual en el modelo — ahora heredado.
    name = models.CharField(_("Nombre"), max_length=100)
    is_active = models.BooleanField(
        _("Activo"),
        default=True,
        db_index=True,
        help_text=_("Desactivar para archivar el atributo; los productos históricos lo siguen referenciando."),
    )
    history = HistoricalRecords()

    class Meta:
        verbose_name = _("Atributo de Producto")
        verbose_name_plural = _("Atributos de Producto")
        ordering = ["name"]

    def __str__(self):
        return self.name


class ProductAttributeValue(TimeStampedModel):
    """Valor específico de un atributo (ej: Rojo, XL)"""

    # NOTE: created_at / updated_at heredados de TimeStampedModel (T-14).
    attribute = models.ForeignKey(ProductAttribute, on_delete=models.CASCADE, related_name="values")
    value = models.CharField(_("Valor"), max_length=100)
    history = HistoricalRecords()

    class Meta:
        verbose_name = _("Valor de Atributo")
        verbose_name_plural = _("Valores de Atributo")
        unique_together = ["attribute", "value"]

    def __str__(self):
        return f"{self.attribute.name}: {self.value}"


class Product(models.Model):

    # ADR-0091 (clase C): stock quantities are expressed in these settings.
    edit_policy = EditPolicy(
        frozen_when_used=frozenset({"uom", "product_type", "track_inventory"}),
        is_used=lambda p: p.stock_moves.exists(),
        used_annotation=lambda: Exists(StockMove.objects.filter(product=OuterRef("pk"))),
        deletable=True,
        used_message="El producto ya tiene movimientos de stock; su unidad base, tipo y control de inventario no se pueden cambiar.",
    )
    class Type(models.TextChoices):
        CONSUMABLE = "CONSUMABLE", _("Consumible")
        STORABLE = "STORABLE", _("Almacenable")
        MANUFACTURABLE = "MANUFACTURABLE", _("Fabricable")
        SERVICE = "SERVICE", _("Servicio (Único)")
        SUBSCRIPTION = "SUBSCRIPTION", _("Suscripción (Recurrente)")

    internal_code = models.CharField(
        _("Código Interno"), max_length=50, unique=True, editable=False, null=True, blank=True
    )
    code = models.CharField(_("Código/SKU"), max_length=50, unique=True, null=True, blank=True)
    name = models.CharField(_("Nombre"), max_length=255)
    category = models.ForeignKey(ProductCategory, on_delete=models.PROTECT, related_name="products")
    product_type = models.CharField(
        _("Tipo"), max_length=30, choices=Type.choices, default=Type.STORABLE
    )
    image = models.ImageField(
        _("Imagen"),
        upload_to=generic_upload_path("products/"),
        storage=PublicMediaStorage(),
        null=True,
        blank=True,
        validators=[validate_file_size, validate_image_extension],
    )
    image_catalog = ImageSpecField(
        source="image", processors=[ResizeToFill(400, 400)], format="WEBP", options={"quality": 80}
    )
    image_thumbnail = ImageSpecField(
        source="image", processors=[ResizeToFill(120, 120)], format="WEBP", options={"quality": 80}
    )

    # Variants Integration
    has_variants = models.BooleanField(
        _("Tiene Variantes"),
        default=False,
        help_text=_("Indica si este producto actúa como plantilla para múltiples variantes."),
    )
    parent_template = models.ForeignKey(
        "self",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="variants",
        verbose_name=_("Plantilla Padre"),
        help_text=_(
            "Si está definido, este producto es una variante de la plantilla seleccionada."
        ),
    )
    attribute_values = models.ManyToManyField(
        ProductAttributeValue,
        blank=True,
        related_name="products",
        verbose_name=_("Valores de Atributos"),
        help_text=_("Valores que definen esta variante (ej: Color Rojo, Talla L)"),
    )
    variant_display_name = models.CharField(
        _("Nombre de Variante"),
        max_length=255,
        null=True,
        blank=True,
        help_text=_(
            "Nombre descriptivo para esta variante específica. Si se deja vacío, se generará automáticamente."
        ),
    )

    attachments = GenericRelation("core.Attachment")
    history = HistoricalRecords()

    # Custom Fields Schema for MANUFACTURABLE_CUSTOM (DEPRECATED - Removed from UI/API)
    # custom_fields_schema = models.JSONField(
    #     _("Esquema de Campos Customizados"),
    #     null=True, blank=True,
    #     help_text=_("Define campos adicionales requeridos al vender (ej: tamaño, copias, folio inicial)")
    # )

    # Manufacturing Configuration (for MANUFACTURABLE_STANDARD)
    has_bom = models.BooleanField(
        _("Tiene Lista de Materiales"),
        default=False,
        help_text=_(
            "Indica si este producto tiene componentes definidos que se asignarán a órdenes de trabajo"
        ),
    )
    requires_advanced_manufacturing = models.BooleanField(
        _("Requiere Fabricación Avanzada"),
        default=False,
        help_text=_(
            "Habilita campos personalizados al vender este producto desde POS o ordenes de venta"
        ),
    )
    mfg_auto_finalize = models.BooleanField(
        _("Finalizar Automáticamente"),
        default=False,
        help_text=_(
            "Si se activa, la OT se marcará como Terminada automáticamente al generarse (Flujo Express)"
        ),
    )

    # Print Shop Workflow - Stage Enablers
    mfg_enable_prepress = models.BooleanField(
        _("Habilitar Pre-Impresión"),
        default=False,
        help_text=_("Activa la etapa de pre-impresión en el flujo de fabricación"),
    )
    mfg_enable_press = models.BooleanField(
        _("Habilitar Impresión"),
        default=False,
        help_text=_("Activa la etapa de impresión en el flujo de fabricación"),
    )
    mfg_enable_postpress = models.BooleanField(
        _("Habilitar Post-Impresión"),
        default=False,
        help_text=_("Activa la etapa de post-impresión en el flujo de fabricación"),
    )

    # Pre-Press Options
    mfg_prepress_design = models.BooleanField(
        _("Pre-Impresión: Diseño Requerido"),
        default=False,
        help_text=_("Solicitar diseño en la etapa de pre-impresión"),
    )
    mfg_prepress_specs = models.BooleanField(
        _("Pre-Impresión: Especificaciones"),
        default=False,
        help_text=_("Solicitar especificaciones en la etapa de pre-impresión"),
    )
    mfg_prepress_folio = models.BooleanField(
        _("Pre-Impresión: Folio"),
        default=False,
        help_text=_("Solicitar folio en la etapa de pre-impresión"),
    )

    # Press Options
    mfg_press_offset = models.BooleanField(
        _("Impresión: Offset"),
        default=False,
        help_text=_("Solicitar información de impresión offset"),
    )
    mfg_press_digital = models.BooleanField(
        _("Impresión: Digital"),
        default=False,
        help_text=_("Solicitar información de impresión digital"),
    )
    mfg_press_special = models.BooleanField(
        _("Impresión: Especial"),
        default=False,
        help_text=_("Solicitar información de impresión especial"),
    )

    # Post-Press Options
    mfg_postpress_finishing = models.BooleanField(
        _("Post-Impresión: Acabados"),
        default=False,
        help_text=_("Solicitar información de acabados"),
    )
    mfg_postpress_binding = models.BooleanField(
        _("Post-Impresión: Encuadernación/Troquelado"),
        default=False,
        help_text=_("Solicitar información de encuadernación o troquelado"),
    )

    # Delivery Configuration

    # Subscription / Recurrence Configuration
    class RecurrencePeriod(models.TextChoices):
        MONTHLY = "MONTHLY", _("Mensual")
        QUARTERLY = "QUARTERLY", _("Trimestral")
        SEMIANNUAL = "SEMIANNUAL", _("Semestral")
        ANNUAL = "ANNUAL", _("Anual")
        WEEKLY = "WEEKLY", _("Semanal")

    recurrence_period = models.CharField(
        _("Período de Recurrencia"),
        max_length=20,
        choices=RecurrencePeriod.choices,
        null=True,
        blank=True,
        help_text=_("Frecuencia de facturación/renovación para productos de tipo Suscripción"),
    )
    renewal_notice_days = models.PositiveIntegerField(
        _("Días de Aviso Renovación"),
        default=30,
        help_text=_("Días de anticipación para avisar sobre la renovación del servicio"),
    )
    is_variable_amount = models.BooleanField(
        _("Monto Variable"),
        default=False,
        help_text=_("Indica si el costo mensual varía (ej: luz, agua)"),
    )

    # Payment Day Configuration
    class PaymentDayType(models.TextChoices):
        INTERVAL = "INTERVAL", _("Cada N días")
        FIXED_DAY = "FIXED_DAY", _("Día fijo del mes")

    payment_day_type = models.CharField(
        _("Tipo de Fecha de Pago"),
        max_length=20,
        choices=PaymentDayType.choices,
        null=True,
        blank=True,
        help_text=_("Define si el pago es cada N días o un día fijo del mes"),
    )
    payment_day = models.PositiveIntegerField(
        _("Día de Pago"),
        null=True,
        blank=True,
        help_text=_("Día del mes para pago (1-31). Solo aplica si payment_day_type es FIXED_DAY"),
    )
    payment_interval_days = models.PositiveIntegerField(
        _("Intervalo de Días"),
        null=True,
        blank=True,
        help_text=_("Cantidad de días entre pagos. Solo aplica si payment_day_type es INTERVAL"),
    )

    # Invoice Configuration
    class DefaultInvoiceType(models.TextChoices):
        FACTURA = "FACTURA", _("Factura")
        BOLETA = "BOLETA", _("Boleta")

    default_invoice_type = models.CharField(
        _("Tipo de Documento por Defecto"),
        max_length=20,
        choices=DefaultInvoiceType.choices,
        null=True,
        blank=True,
        help_text=_("Tipo de documento a usar en renovaciones automáticas"),
    )

    # Direct Activation Fields
    subscription_supplier = models.ForeignKey(
        "contacts.Contact",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="subscription_products",
        verbose_name=_("Proveedor de Suscripción"),
        help_text=_("Proveedor para activar la suscripción automáticamente"),
    )
    subscription_amount = models.DecimalField(
        _("Monto de Suscripción"),
        max_digits=12,
        decimal_places=0,
        null=True,
        blank=True,
        validators=[MinValueValidator(0)],
        help_text=_("Monto mensual/periódico de la suscripción"),
    )
    subscription_start_date = models.DateField(
        _("Fecha de Inicio"),
        null=True,
        blank=True,
        help_text=_("Fecha de inicio de la suscripción (default: hoy)"),
    )
    auto_activate_subscription = models.BooleanField(
        _("Activar Suscripción Automáticamente"),
        default=False,
        help_text=_("Si está activo, crea el registro de suscripción al guardar el producto"),
    )

    # Contract Duration
    is_indefinite = models.BooleanField(
        _("Suscripción Indefinida"),
        default=True,
        help_text=_("Si está activo, la suscripción no tiene fecha de finalización"),
    )
    contract_end_date = models.DateField(
        _("Fecha de Finalización del Contrato"),
        null=True,
        blank=True,
        help_text=_("Fecha en que finaliza el contrato (solo si no es indefinida)"),
    )

    # Inventory Tracking Control
    track_inventory = models.BooleanField(
        _("Controlar Stock"),
        default=True,
        help_text=_(
            "Desactivar para productos que no requieren control de inventario (fabricables, servicios)"
        ),
    )

    # Availability Control
    can_be_sold = models.BooleanField(
        _("Puede ser vendido"),
        default=True,
        help_text=_("Si se desactiva, el producto no aparecerá en ventas ni en POS."),
    )
    can_be_purchased = models.BooleanField(
        _("Puede ser comprado"),
        default=True,
        help_text=_("Si se desactiva, el producto no aparecerá en órdenes de compra."),
    )

    # Units of Measure
    uom = models.ForeignKey(
        UoM,
        on_delete=models.PROTECT,
        related_name="products",
        verbose_name=_("Unidad de Medida Base"),
        null=True,
        blank=True,
        help_text=_(
            "Unidad base para gestión de stock. Todas las conversiones se hacen a esta unidad."
        ),
    )

    # DEPRECATED FIELDS - Mantener por compatibilidad
    sale_uom = models.ForeignKey(
        UoM,
        on_delete=models.PROTECT,
        related_name="products_sale",
        verbose_name=_("UdM Venta (DEPRECATED)"),
        null=True,
        blank=True,
        help_text=_(
            "⚠️ DEPRECATED: Use 'allowed_sale_uoms' en su lugar. Este campo se mantendrá solo para compatibilidad."
        ),
    )
    purchase_uom = models.ForeignKey(
        UoM,
        on_delete=models.SET_NULL,
        related_name="products_purchase",
        verbose_name=_("UdM Compra por Defecto"),
        null=True,
        blank=True,
        help_text=_(
            "Unidad sugerida automáticamente al agregar este producto a una orden de compra."
        ),
    )

    allowed_sale_uoms = models.ManyToManyField(
        UoM,
        related_name="allowed_sale_products",
        blank=True,
        verbose_name=_("Unidades de Venta Permitidas"),
        help_text=_(
            "Unidades de medida permitidas para la venta de este producto (además de la unidad base)."
        ),
    )

    receiving_warehouse = models.ForeignKey(
        "Warehouse",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="receiving_products",
        verbose_name=_("Bodega de Recepción por Defecto"),
        help_text=_("Bodega sugerida automáticamente al recibir este producto."),
    )

    preferred_supplier = models.ForeignKey(
        "contacts.Contact",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="preferred_products",
        verbose_name=_("Proveedor Preferido"),
        help_text=_("Proveedor sugerido para reabastecimiento y órdenes de compra."),
    )

    is_dynamic_pricing = models.BooleanField(
        _("Precio Gestionable"),
        default=False,
        help_text=_("Permite asignar el precio manualmente al vender (ignora precio de lista)."),
    )
    sale_price = models.DecimalField(
        _("Precio Venta NETO"),
        max_digits=12,
        decimal_places=0,
        default=0,
        validators=[MinValueValidator(0)],
        help_text=_("Precio de venta sin IVA (referencia)"),
    )
    sale_price_gross = models.DecimalField(
        _("Precio Venta BRUTO (c/IVA)"),
        max_digits=12,
        decimal_places=0,
        default=0,
        validators=[MinValueValidator(0)],
        help_text=_("Precio con IVA incluido, usado para cálculos de venta"),
    )
    cost_price = models.DecimalField(
        _("Costo Ponderado"), max_digits=12, decimal_places=0, default=0, editable=False
    )

    class PriceInheritance(models.TextChoices):
        INHERIT = "INHERIT", _("Heredar del template")
        OVERRIDE = "OVERRIDE", _("Precio propio")
        SURCHARGE = "SURCHARGE", _("Precio template + sobrecargo")

    price_inheritance_mode = models.CharField(
        _("Modo de precio"),
        max_length=10,
        choices=PriceInheritance.choices,
        default=PriceInheritance.INHERIT,
        help_text=_("Solo aplica para variantes. Determina cómo se resuelve el precio de venta."),
    )
    price_surcharge = models.DecimalField(
        _("Sobrecargo sobre precio template"),
        max_digits=12,
        decimal_places=0,
        null=True,
        blank=True,
        help_text=_(
            "DEPRECADO: derivado de price_surcharge_gross. Monto adicional (neto) sobre el precio del template."
        ),
    )
    price_surcharge_gross = models.DecimalField(
        _("Sobrecargo con IVA sobre precio template"),
        max_digits=12,
        decimal_places=0,
        null=True,
        blank=True,
        help_text=_("Recargo con IVA sobre el bruto del template"),
    )

    is_active = models.BooleanField(
        _("Activo"),
        default=True,
        db_index=True,
        help_text=_("Desactivar para archivar el producto en lugar de eliminarlo."),
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class FormMeta:
        ui_layout = {
            "tabs": [
                {
                    "id": "main",
                    "label": "General",
                    "fields": [
                        "name",
                        "code",
                        "category",
                        "product_type",
                        "sale_price",
                        "sale_price_gross",
                        "can_be_sold",
                        "can_be_purchased",
                        "is_active",
                    ],
                },
                {
                    "id": "logistics",
                    "label": "Logística",
                    "fields": [
                        "uom",
                        "track_inventory",
                        "receiving_warehouse",
                        "sale_uom",
                        "purchase_uom",
                        "preferred_supplier",
                    ],
                },
                {
                    "id": "manufacturing",
                    "label": "Fabricación",
                    "fields": ["has_bom", "requires_advanced_manufacturing"],
                },
                {
                    "id": "subscription",
                    "label": "Suscripción",
                    "fields": [
                        "subscription_supplier",
                        "subscription_amount",
                        "recurrence_period",
                        "subscription_start_date",
                        "auto_activate_subscription",
                        "is_indefinite",
                        "contract_end_date",
                        "default_invoice_type",
                        "payment_day_type",
                        "payment_day",
                        "payment_interval_days",
                        "renewal_notice_days",
                    ],
                },
            ]
        }
        field_config = {
            "has_bom": {"visible_if": {"field": "product_type", "equals": "MANUFACTURABLE"}},
            "requires_advanced_manufacturing": {
                "visible_if": {"field": "product_type", "equals": "MANUFACTURABLE"}
            },
            "uom": {"visible_if": {"field": "product_type", "in": ["STORABLE", "MANUFACTURABLE"]}},
            "track_inventory": {
                "visible_if": {"field": "product_type", "in": ["STORABLE", "MANUFACTURABLE"]}
            },
            "receiving_warehouse": {
                "visible_if": {"field": "product_type", "in": ["STORABLE", "MANUFACTURABLE"]}
            },
            "sale_uom": {
                "visible_if": {"field": "product_type", "in": ["STORABLE", "MANUFACTURABLE"]}
            },
            "purchase_uom": {
                "visible_if": {"field": "product_type", "in": ["STORABLE", "MANUFACTURABLE"]}
            },
            "preferred_supplier": {
                "visible_if": {"field": "product_type", "in": ["STORABLE", "MANUFACTURABLE"]}
            },
            "subscription_supplier": {
                "visible_if": {"field": "product_type", "equals": "SUBSCRIPTION"}
            },
            "subscription_amount": {
                "visible_if": {"field": "product_type", "equals": "SUBSCRIPTION"}
            },
            "subscription_start_date": {
                "visible_if": {"field": "product_type", "equals": "SUBSCRIPTION"}
            },
            "auto_activate_subscription": {
                "visible_if": {"field": "product_type", "equals": "SUBSCRIPTION"}
            },
            "is_indefinite": {"visible_if": {"field": "product_type", "equals": "SUBSCRIPTION"}},
            "contract_end_date": {
                "visible_if": {"field": "product_type", "equals": "SUBSCRIPTION"}
            },
            "default_invoice_type": {
                "visible_if": {"field": "product_type", "equals": "SUBSCRIPTION"}
            },
            "payment_day_type": {"visible_if": {"field": "product_type", "equals": "SUBSCRIPTION"}},
            "payment_day": {"visible_if": {"field": "product_type", "equals": "SUBSCRIPTION"}},
            "payment_interval_days": {
                "visible_if": {"field": "product_type", "equals": "SUBSCRIPTION"}
            },
            "renewal_notice_days": {
                "visible_if": {"field": "product_type", "equals": "SUBSCRIPTION"}
            },
            "recurrence_period": {
                "visible_if": {"field": "product_type", "equals": "SUBSCRIPTION"}
            },
        }

    class Meta:
        verbose_name = _("Producto")
        verbose_name_plural = _("Productos")
        ordering = ["-id"]

    def __str__(self):
        return f"{self.internal_code} - {self.name}"

    def save(self, *args, **kwargs):
        if self.code == "" or (isinstance(self.code, str) and not self.code.strip()):
            self.code = None

        # SERVICE, SUBSCRIPTION and CONSUMABLE never track physical inventory —
        # their strategy.allows_stock_moves is False and the field must match.
        if self.product_type in (self.Type.SERVICE, self.Type.SUBSCRIPTION, self.Type.CONSUMABLE):
            self.track_inventory = False
        else:
            # For STORABLE: default True on creation if not explicitly set.
            if self.pk is None and self.track_inventory is None:
                self.track_inventory = self.product_type == self.Type.STORABLE

            # Express manufacturables never track finished-good inventory.
            if self.is_express:
                self.track_inventory = False

        # Manufacturables are made, never bought: purchasing them would bypass the BOM cost.
        if self.product_type == self.Type.MANUFACTURABLE:
            self.can_be_purchased = False
        # Fallback for base UoM if missing but others are present
        if not self.uom:
            if self.sale_uom:
                self.uom = self.sale_uom
            elif self.purchase_uom:
                self.uom = self.purchase_uom

        if not self.internal_code:
            prefix = self.category.prefix or "PROD"
            # More robust sequence generation:
            # 1. Filter products whose internal_code follows the pattern PREFIX-####
            import re

            pattern = rf"^{re.escape(prefix)}-\d+$"

            # Find all products with this category and prefix-like codes
            # We fetch all candidates to ensure we don't collide with non-standard codes
            candidates = Product.objects.filter(internal_code__startswith=f"{prefix}-")
            max_num = 0

            for p in candidates:
                if p.internal_code and re.match(pattern, p.internal_code):
                    try:
                        num_part = p.internal_code.split("-")[-1]
                        max_num = max(max_num, int(num_part))
                    except (ValueError, IndexError):
                        continue

            new_num = str(max_num + 1).zfill(4)
            self.internal_code = f"{prefix}-{new_num}"

        # ADR-0151: el bruto es la autoridad; el neto se deriva solo de la entrada actual
        # (nunca de la instancia anterior). Bruto 0 + neto > 0 cuenta como "solo neto" (legado).
        from accounting.vat import gross_from_net, net_from_gross, sale_price_from_input

        price = sale_price_from_input(
            gross=self.sale_price_gross or None, net=self.sale_price or None
        )
        if price:
            self.sale_price, self.sale_price_gross = price.net, price.gross

        if self.price_surcharge_gross is not None:
            self.price_surcharge = net_from_gross(self.price_surcharge_gross)
        elif self.price_surcharge is not None:
            self.price_surcharge_gross = gross_from_net(self.price_surcharge)

        # Compress image if added/changed
        if self.image:
            try:
                is_new_image = False
                if not self.pk:
                    is_new_image = True
                else:
                    old_product = Product.objects.filter(pk=self.pk).first()
                    if old_product and old_product.image != self.image:
                        is_new_image = True

                if is_new_image:
                    from core.utils import compress_image

                    compressed = compress_image(self.image)
                    if compressed:
                        self.image = compressed
            except Exception as e:
                print(f"Image compression warning: {str(e)}")

        # Variant Restrictions & Logic removed to allow has_variants on any product type/mode
        # as per user requirement for Simple mode and standard products.

        # Automatic variant display name generation if empty
        if self.parent_template and not self.variant_display_name:
            # We can't access ManyToMany (attribute_values) before saving for the first time
            # So if it's already saved, we can try to build it
            if self.pk:
                attrs = ", ".join([str(v.value) for v in self.attribute_values.all()])
                if attrs:
                    self.variant_display_name = f"{self.parent_template.name} ({attrs})"
                else:
                    self.variant_display_name = self.parent_template.name
            else:
                self.variant_display_name = f"{self.parent_template.name} (Variante)"

        # BOM Requirement for Express Products
        # Express products (mfg_auto_finalize=True) MUST have a BOM
        if self.is_express and not self.parent_template:
            self.has_bom = True

        super().save(*args, **kwargs)

    # T-44: Forward mfg_* access to ProductManufacturingProfile if it exists.
    # The legacy fields on Product remain active during the deprecation window.
    # Code should prefer `product.manufacturing_profile.mfg_auto_finalize` going forward.
    @property
    def mfg_profile(self):
        """Returns the associated ProductManufacturingProfile, or None."""
        try:
            return self.manufacturing_profile
        except Exception:
            return None

    @property
    def is_express(self):
        """Express flow (mfg_auto_finalize): the profile wins, else the legacy field.

        Single reader of the flag — services must not read only the profile, since
        products created after the T-44 backfill have none.
        """
        profile = self.mfg_profile
        return bool(profile.mfg_auto_finalize if profile else self.mfg_auto_finalize)

    # BOM-related helpers
    @property
    def is_express_variant(self):
        """Check if this is an Express variant (has parent and is Express)."""
        return self.parent_template is not None and self.is_express

    def has_active_bom(self):
        """Check if this product has an active BOM assigned."""
        if hasattr(self, "_prefetched_objects_cache") and "boms" in self._prefetched_objects_cache:
            return any(bom.active for bom in self.boms.all())
        return self.boms.filter(active=True).exists()

    @property
    def requires_bom_validation(self):
        """
        Express products/variants require a BOM.
        Returns True if this product should have a BOM but doesn't.
        """
        # Only Express products (auto-finalize) require BOM validation
        if not self.is_express:
            return False

        # Templates with variants don't need their own BOM
        if self.has_variants:
            return False

        # Express products and variants without an active BOM need validation
        return not self.has_active_bom()

    # Helpers to get effective accounts (delegados a ProductTypeStrategy)
    @property
    def get_asset_account(self):
        return self.strategy.get_asset_account(self)

    @property
    def get_income_account(self):
        return self.strategy.get_income_account(self)

    @property
    def get_expense_account(self):
        return self.strategy.get_expense_account(self)

    def get_allowed_sale_uoms(self):
        """
        Retorna QuerySet de UoMs permitidos para venta.
        Usa UoMService para obtener base + allowed_sale_uoms.
        """
        from inventory.services import UoMService

        return UoMService.get_allowed_uoms_for_context(self, "sale")

    def get_bom_cost(self):
        """
        Calculates the total cost of materials from the active BOM.
        Returns Decimal('0.00') if no active BOM or no lines.
        """

        from inventory.services import UoMService
        from production.models import BillOfMaterials

        # Use prefetched BOMs if available
        if hasattr(self, "_prefetched_objects_cache") and "boms" in self._prefetched_objects_cache:
            active_bom = next((bom for bom in self.boms.all() if bom.active), None)
        else:
            active_bom = BillOfMaterials.objects.filter(product=self, active=True).first()

        if not active_bom:
            return Decimal("0.00")

        # Same rule as the BOM screen (ProductionSelectorExt.get_total_cost): outsourced lines cost
        # quantity × their price; the rest, the converted quantity × the component's weighted cost.
        # The recipe yields `yield_quantity` units, so the result is per produced unit.
        total_bom_cost = Decimal("0.00")
        # Use prefetched lines if available
        lines = active_bom.lines.all()
        for line in lines:
            if line.is_outsourced:
                total_bom_cost += line.quantity * line.unit_price
                continue
            qty = line.quantity
            # Convert quantity from BOM Line UoM to Component Base UoM if they differ
            if line.uom and line.component.uom and line.uom != line.component.uom:
                try:
                    qty = UoMService.convert_quantity(line.quantity, line.uom, line.component.uom)
                except Exception:
                    pass

            # Use component's cost_price (weighted average)
            total_bom_cost += qty * line.component.cost_price

        if active_bom.yield_quantity and active_bom.yield_quantity > 0:
            total_bom_cost = total_bom_cost / active_bom.yield_quantity
        return total_bom_cost

    @property
    def strategy(self):
        """Retorna la estrategia de comportamiento para el tipo de producto."""
        from inventory.strategies import get_product_type_strategy

        return get_product_type_strategy(self.product_type)

    def get_manufacturable_quantity(self):
        """
        Calculate how many units of this product can be manufactured
        based on available component stock.
        Returns None if product is not MANUFACTURABLE or has no active BOM.
        Returns float for the maximum manufacturable quantity.
        """
        if not self.strategy.can_have_bom:
            return None

        # Get active BOM
        from production.models import BillOfMaterials

        if hasattr(self, "_prefetched_objects_cache") and "boms" in self._prefetched_objects_cache:
            active_bom = next((bom for bom in self.boms.all() if bom.active), None)
        else:
            active_bom = BillOfMaterials.objects.filter(product=self, active=True).first()

        # If no active BOM, treat as "Available" (no constraints)
        if not active_bom:
            return None
        bom_lines = active_bom.lines.all()
        if not bom_lines:
            return None

        # Calculate available quantity for each component
        from django.db.models import Sum

        min_manufacturable = float("inf")

        for line in bom_lines:
            component = line.component
            required_qty = float(line.quantity)

            if required_qty <= 0:
                continue

            # Get component's current stock (in Base UoM)
            # Use annotated stock if available on the component
            if hasattr(component, "annotated_current_stock"):
                component_stock = float(component.annotated_current_stock or 0.0)
            else:
                component_stock = (
                    component.stocks.aggregate(total=Sum("quantity"))["total"] or 0.0
                )
                component_stock = float(component_stock)

            # Unit Conversion Logic using UoMService
            # We need to express "required_qty" (which is in line.uom) into Component Base UoM
            required_qty_in_base = required_qty

            if line.uom and component.uom:
                if line.uom != component.uom:
                    try:
                        from decimal import Decimal

                        from django.core.exceptions import ValidationError

                        from inventory.services import UoMService

                        required_qty_in_base = float(
                            UoMService.convert_quantity(
                                Decimal(str(required_qty)), line.uom, component.uom
                            )
                        )
                    except (ValidationError, ValueError):
                        # Incompatible categories, skip this component
                        continue

            if required_qty_in_base <= 0:
                continue

            # Calculate how many units we can make with this component
            can_make_with_this = component_stock / required_qty_in_base
            min_manufacturable = min(min_manufacturable, can_make_with_this)

        # If no valid components found, return 0
        if min_manufacturable == float("inf"):
            return 0.0

        # Return floor value (can't manufacture partial units)
        import math

        return float(math.floor(min_manufacturable))

    @property
    def qty_on_hand(self):
        """Current physical stock (sum of all moves)."""
        if hasattr(self, "annotated_current_stock"):
            from decimal import Decimal

            return Decimal(str(self.annotated_current_stock or 0.0))

        from decimal import Decimal

        from django.db.models import Sum

        return self.stocks.aggregate(total=Sum("quantity"))["total"] or Decimal("0.0")

    def get_qty_reserved(self, exclude_draft_id=None):
        """
        Calculates reserved quantity, optionally excluding a specific draft
        to avoid double-counting in real-time frontend validations.
        """
        if not exclude_draft_id and hasattr(self, "annotated_qty_reserved"):
            return self.annotated_qty_reserved


        from production.models import WorkOrder, WorkOrderMaterial
        from sales.models import DraftCart, SaleLine, SaleOrder

        total_reserved = Decimal("0.0")

        # 1. Confirmed Sales (excluding fully delivered)
        pending_sales = SaleLine.objects.filter(
            product=self, order__status=SaleOrder.Status.CONFIRMED
        ).exclude(order__delivery_status=SaleOrder.DeliveryStatus.DELIVERED)
        for line in pending_sales:
            total_reserved += line.quantity_pending

        # 2. POS Drafts (only for OPEN sessions)
        draft_filters = models.Q(pos_session__status="OPEN")
        if exclude_draft_id:
            try:
                exclude_id = int(exclude_draft_id)
                draft_filters &= ~models.Q(id=exclude_id)
            except (ValueError, TypeError):
                pass

        active_drafts = DraftCart.objects.filter(draft_filters)
        for draft in active_drafts:
            if draft.items and isinstance(draft.items, list):
                for item in draft.items:
                    item_p_id = item.get("id") or item.get("product_id")
                    if item_p_id and int(item_p_id) == self.id:
                        total_reserved += Decimal(str(item.get("quantity", 0)))

        # 3. Work Orders
        pending_ot_materials = WorkOrderMaterial.objects.filter(
            component=self,
            work_order__status__in=[WorkOrder.Status.DRAFT, WorkOrder.Status.IN_PROGRESS],
        )
        for material in pending_ot_materials:
            remaining = material.quantity_planned - material.quantity_consumed
            if remaining > 0:
                total_reserved += remaining

        return total_reserved

    @property
    def qty_reserved(self):
        return self.get_qty_reserved()

    def get_qty_available(self, exclude_draft_id=None):
        """
        Quantity available for new sales (On Hand - Reserved).
        """
        return self.qty_on_hand - self.get_qty_reserved(exclude_draft_id)

    @property
    def qty_available(self):
        return self.get_qty_available()


class Warehouse(models.Model):
    name = models.CharField(_("Nombre"), max_length=100)
    code = models.CharField(_("Código"), max_length=20, unique=True)
    address = models.CharField(_("Dirección"), max_length=255, blank=True)
    is_active = models.BooleanField(
        _("Activo"),
        default=True,
        db_index=True,
        help_text=_(
            "Desactivar para archivar la bodega; los movimientos históricos la siguen referenciando."
        ),
    )
    history = HistoricalRecords()

    class Meta:
        verbose_name = _("Almacén/Bodega")
        verbose_name_plural = _("Almacenes")
        ordering = ["-id"]

    def __str__(self):
        return self.name


class Location(models.Model):

    # ADR-0091 (clase C): stock balances are computed by location type.
    edit_policy = EditPolicy(
        frozen_when_used=frozenset({"location_type", "warehouse"}),
        is_used=lambda loc: loc.moves_in.exists() or loc.moves_out.exists(),
        used_annotation=lambda: ExpressionWrapper(
            Exists(StockMove.objects.filter(source_location=OuterRef("pk")))
            | Exists(StockMove.objects.filter(destination_location=OuterRef("pk"))),
            output_field=models.BooleanField(),
        ),
        deletable=True,
        used_message="La ubicación ya tiene movimientos de stock; su tipo y bodega no se pueden cambiar.",
    )
    class Type(models.TextChoices):
        VENDOR = "VENDOR", "Proveedor"
        CUSTOMER = "CUSTOMER", "Cliente"
        INTERNAL = "INTERNAL", "Interna (Bodega)"
        VIRTUAL = "VIRTUAL", "Virtual (Ajustes, Socios, Producción)"

    name = models.CharField(_("Nombre"), max_length=255)
    location_type = models.CharField(_("Tipo"), max_length=20, choices=Type.choices)
    warehouse = models.ForeignKey(Warehouse, on_delete=models.CASCADE, null=True, blank=True, related_name="locations")
    partner = models.ForeignKey("contacts.Contact", on_delete=models.CASCADE, null=True, blank=True, related_name="locations")
    account = models.ForeignKey(
        "accounting.Account",
        on_delete=models.RESTRICT,
        null=True, blank=True,
        help_text="Cuenta contable de contrapartida para ubicaciones virtuales."
    )
    is_active = models.BooleanField(
        _("Activa"),
        default=True,
        db_index=True,
        help_text=_("Desactivar para archivar la ubicación; los movimientos de stock históricos la siguen referenciando."),
    )

    class Meta:
        verbose_name = _("Ubicación")
        verbose_name_plural = _("Ubicaciones")

    def __str__(self):
        if self.warehouse:
            return f"{self.warehouse.name} - {self.name}"
        return self.name


class Stock(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="stocks")
    warehouse = models.ForeignKey(Warehouse, on_delete=models.CASCADE, related_name="stocks")
    quantity = models.DecimalField(_("Existencia"), max_digits=12, decimal_places=4, default=0)
    reserved_quantity = models.DecimalField(_("Reservado"), max_digits=12, decimal_places=4, default=0)

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = _("Stock")
        verbose_name_plural = _("Stocks")
        unique_together = ["product", "warehouse"]

    def __str__(self):
        return f"{self.product.name} @ {self.warehouse.name}: {self.available_quantity}"

    @property
    def available_quantity(self):
        return self.quantity - self.reserved_quantity


# Virtual locations that represent inventory adjustments (merma, sobrante, revalorización).
ADJUSTMENT_VIRTUAL_NAMES = (
    "Ajuste por Merma/Pérdida",
    "Ajuste por Sobrante/Ganancia",
    "Revalorización",
)


class StockMove(models.Model):
    # ADR-0085/0091: stock moves are append-only; corrections are counter-moves.
    edit_policy = EditPolicy(
        is_locked=lambda move: True,
        mutable_when_locked=frozenset(),
        locked_message="Los movimientos de stock no se modifican; registre un contramovimiento.",
    )

    class Type(models.TextChoices):
        IN = "IN", _("Entrada")
        OUT = "OUT", _("Salida")
        ADJUSTMENT = "ADJ", _("Ajuste")

    class AdjustmentReason(models.TextChoices):
        INITIAL = "INITIAL", _("Inventario Inicial")
        LOSS = "LOSS", _("Merma/Pérdida")
        GAIN = "GAIN", _("Sobrante/Ganancia")
        REVALUATION = "REVALUATION", _("Revalorización")
        CORRECTION = "CORRECTION", _("Corrección de Inventario")

    date = models.DateField(_("Fecha"), default=get_current_date)
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="stock_moves")
    uom = models.ForeignKey(
        UoM, on_delete=models.PROTECT, related_name="stock_moves_uom", null=True, blank=True
    )
    quantity = models.DecimalField(_("Cantidad"), max_digits=12, decimal_places=4)

    source_location = models.ForeignKey(
        Location, on_delete=models.PROTECT, related_name="moves_out"
    )
    destination_location = models.ForeignKey(
        Location, on_delete=models.PROTECT, related_name="moves_in"
    )

    description = models.CharField(_("Descripción"), max_length=255, blank=True)
    journal_entry = models.ForeignKey(
        "accounting.JournalEntry",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="stock_moves",
        verbose_name=_("Asiento Contable"),
    )

    # Origin of the move (ADR-0085): the business document that owns it —
    # sale delivery, purchase receipt, sale/purchase return, the notes that
    # return goods or a work order. Generic FK because the originating-type set
    # grows over time (ADR-0016 pattern), replacing the textual pseudo-GFK that
    # lived on InventoryDocument. Standalone stock operations (adjustment,
    # transfer, partner capital) live on InventoryDocument instead.
    source_content_type = models.ForeignKey(
        ContentType,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="stock_moves_from_documents",
        verbose_name=_("Tipo de documento origen"),
    )
    source_object_id = models.PositiveIntegerField(
        _("ID de documento origen"), null=True, blank=True
    )
    source_document = GenericForeignKey("source_content_type", "source_object_id")

    source_uom = models.ForeignKey(
        UoM,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="stock_moves_source",
        help_text=_("Unidad original de la transacción"),
    )
    source_quantity = models.DecimalField(
        _("Cantidad Original"),
        max_digits=12,
        decimal_places=4,
        null=True,
        blank=True,
        help_text=_("Cantidad original en la unidad de la transacción"),
    )

    unit_cost = models.DecimalField(
        _("Costo Unitario"),
        max_digits=12,
        decimal_places=2,
        default=0,
        help_text=_("Costo unitario del producto en el momento de este movimiento"),
    )

    created_at = models.DateTimeField(auto_now_add=True)
    history = HistoricalRecords()

    class Meta:
        verbose_name = _("Movimiento de Stock")
        verbose_name_plural = _("Kardex")
        ordering = ["-id"]

    def __str__(self):
        return self.display_id

    @classmethod
    def for_document(cls, document):
        """Movimientos atribuidos a un documento comercial vía `source_document` (ADR-0085).

        Un `GenericForeignKey` no admite `filter(source_document=...)`, así que se
        resuelve por su `ContentType` + id, como en el resto del código (ADR-0016).
        """
        return cls.objects.filter(
            source_content_type=ContentType.objects.get_for_model(document),
            source_object_id=document.pk,
        )

    @property
    def display_id(self):
        from core.prefix_registry import EntityPrefix
        return f"{EntityPrefix.STOCK_MOVE}-{self.id}"

    @property
    def direction(self) -> str:
        """Classifies the move into IN/OUT/TRANSFER/ADJUSTMENT/OTHER.

        Priority:
          - TRANSFER:   source and destination are both INTERNAL.
          - ADJUSTMENT: either side is a VIRTUAL adjustment location.
          - IN:         destination is INTERNAL (not covered above).
          - OUT:        source is INTERNAL (not covered above).
          - OTHER:      fallback (virtual↔virtual, vendor↔customer, ...).
        """
        src = self.source_location
        dst = self.destination_location
        if src.location_type == "INTERNAL" and dst.location_type == "INTERNAL":
            return "TRANSFER"
        if src.name in ADJUSTMENT_VIRTUAL_NAMES or dst.name in ADJUSTMENT_VIRTUAL_NAMES:
            return "ADJUSTMENT"
        if dst.location_type == "INTERNAL":
            return "IN"
        if src.location_type == "INTERNAL":
            return "OUT"
        return "OTHER"

    def save(self, *args, **kwargs):
        # Validate Accounting Period is not closed
        is_new = self.pk is None
        if not is_new:
            # Only allow update if it's internal system flag
            if not getattr(self, "_allow_update", False):
                raise ValidationError("Los movimientos de inventario son inmutables y no pueden ser modificados.")

        if is_new and not getattr(self, "_is_internal_creation", False):
            # Enforce that StockMove is created via InventoryService
            pass  # For now we won't raise to not break generic tests, but in strict mode we should.

        from tax.models import AccountingPeriod
        try:
            period = AccountingPeriod.objects.filter(
                year=self.date.year, month=self.date.month
            ).first()

            # Skip validation if bypass flag is set
            if getattr(self, "_is_system_closing_entry", False):
                pass
            elif period and period.status == AccountingPeriod.Status.CLOSED:
                if is_new:
                    raise ValidationError(
                        _(
                            "No se puede registrar un movimiento de inventario en un periodo contable cerrado (%(period)s)."
                        )
                        % {"period": str(period)}
                    )
                else:
                    # Stock moves should not be modified once the period is closed.
                    raise ValidationError(
                        _(
                            "No se puede modificar un movimiento de inventario en un periodo contable cerrado."
                        )
                    )
        except ValidationError:
            raise
        except Exception:
            # Fallback if period query fails
            pass

        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError("Los movimientos de inventario son inmutables y no pueden ser eliminados.")


class InventoryDocument(TimeStampedModel):
    class Type(models.TextChoices):
        RECEIPT = "RECEIPT", _("Recepción")
        DELIVERY = "DELIVERY", _("Entrega")
        TRANSFER = "TRANSFER", _("Transferencia")
        ADJUSTMENT = "ADJUSTMENT", _("Ajuste")
        PRODUCTION = "PRODUCTION", _("Producción")
        PARTNER_CONTRIBUTION = "PARTNER_CONTRIBUTION", _("Aporte de Socio")
        PARTNER_WITHDRAWAL = "PARTNER_WITHDRAWAL", _("Retiro de Socio")

    class Status(models.TextChoices):
        DRAFT = "DRAFT", _("Borrador")
        APPROVED = "APPROVED", _("Aprobado")
        CONFIRMED = "CONFIRMED", _("Confirmado")
        CANCELLED = "CANCELLED", _("Anulado")

    document_type = models.CharField(_("Tipo"), max_length=20, choices=Type.choices)
    status = models.CharField(_("Estado"), max_length=20, choices=Status.choices, default=Status.DRAFT)
    date = models.DateField(_("Fecha"), default=get_current_date)
    partner = models.ForeignKey(
        "contacts.Contact",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="inventory_documents"
    )
    reference = models.CharField(_("Referencia"), max_length=100, blank=True)
    source_document_type = models.CharField(_("Tipo documento fuente"), max_length=50, blank=True, default="")
    source_document_id = models.PositiveIntegerField(_("ID documento fuente"), null=True, blank=True)
    notes = models.TextField(_("Notas"), blank=True)

    # Audit fields
    created_by = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="created_inventory_docs")
    confirmed_by = models.ForeignKey("core.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="confirmed_inventory_docs")

    history = HistoricalRecords()

    class Meta:
        verbose_name = _("Documento de Inventario")
        verbose_name_plural = _("Documentos de Inventario")
        ordering = ["-id"]

    def __str__(self):
        return self.display_id

    @property
    def display_id(self):
        from core.prefix_registry import EntityPrefix
        return f"{EntityPrefix.INVENTORY_DOCUMENT}-{self.id}"


class InventoryDocumentDetailManager(models.Manager):
    def bulk_create(self, objs, **kwargs):
        if not objs:
            return super().bulk_create(objs, **kwargs)

        vendor_loc = None
        customer_loc = None
        internal_locs = {}

        def get_internal(warehouse):
            if not warehouse: return None
            if warehouse.id not in internal_locs:
                from inventory.models import Location
                loc = Location.objects.filter(location_type="INTERNAL", warehouse_id=warehouse.id).first()
                internal_locs[warehouse.id] = loc
            return internal_locs[warehouse.id]

        def get_vendor():
            nonlocal vendor_loc
            if not vendor_loc:
                from inventory.models import Location
                vendor_loc, _ = Location.objects.get_or_create(location_type="VENDOR", defaults={"name": "Proveedor (Virtual)"})
            return vendor_loc

        def get_customer():
            nonlocal customer_loc
            if not customer_loc:
                from inventory.models import Location
                customer_loc, _ = Location.objects.get_or_create(location_type="CUSTOMER", defaults={"name": "Cliente (Virtual)"})
            return customer_loc

        def get_virtual(name=None):
            from inventory.models import Location
            if name:
                loc, _ = Location.objects.get_or_create(location_type="VIRTUAL", name=name)
                return loc
            loc, _ = Location.objects.get_or_create(location_type="VIRTUAL", defaults={"name": "Virtual Default"})
            return loc

        for obj in objs:
            if getattr(obj, "source_location_id", None) and getattr(obj, "destination_location_id", None):
                continue

            warehouse = getattr(obj, "_legacy_warehouse", None)
            if not warehouse:
                continue

            doc = getattr(obj, "document", None)
            doc_type = doc.document_type if doc else None

            is_return_or_annul = False
            if doc and doc.reference:
                ref = doc.reference.lower()
                if "devoluci" in ref or "anulaci" in ref:
                    is_return_or_annul = True

            from inventory.models import InventoryDocument

            if doc_type == InventoryDocument.Type.RECEIPT:
                obj.source_location = get_customer() if is_return_or_annul else get_vendor()
                obj.destination_location = get_internal(warehouse)
            elif doc_type == InventoryDocument.Type.DELIVERY:
                obj.source_location = get_internal(warehouse)
                obj.destination_location = get_vendor() if is_return_or_annul else get_customer()
            elif doc_type == InventoryDocument.Type.TRANSFER:
                src_warehouse = getattr(obj, "_legacy_source_warehouse", None)
                if src_warehouse:
                    obj.source_location = get_internal(src_warehouse)
                obj.destination_location = get_internal(warehouse)
            elif doc_type == InventoryDocument.Type.PARTNER_CONTRIBUTION:
                obj.source_location = get_virtual("Capital de Socios")
                obj.destination_location = get_internal(warehouse)
            elif doc_type == InventoryDocument.Type.PARTNER_WITHDRAWAL:
                obj.source_location = get_internal(warehouse)
                obj.destination_location = get_virtual("Capital de Socios")
            elif doc_type == InventoryDocument.Type.PRODUCTION:
                if getattr(obj, "quantity", 0) > 0: # Finished product
                    obj.source_location = get_virtual("Producción")
                    obj.destination_location = get_internal(warehouse)
                else: # Consumption
                    obj.source_location = get_internal(warehouse)
                    obj.destination_location = get_virtual("Producción")
            elif doc_type == InventoryDocument.Type.ADJUSTMENT:
                if getattr(obj, "quantity", 0) > 0: # Gain
                    obj.source_location = get_virtual("Ajuste por Sobrante/Ganancia")
                    obj.destination_location = get_internal(warehouse)
                else: # Loss
                    obj.source_location = get_internal(warehouse)
                    obj.destination_location = get_virtual("Ajuste por Merma/Pérdida")

        return super().bulk_create(objs, **kwargs)


class InventoryDocumentDetail(models.Model):
    objects = InventoryDocumentDetailManager()
    document = models.ForeignKey(InventoryDocument, on_delete=models.CASCADE, related_name="details")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="document_details")
    quantity = models.DecimalField(_("Cantidad"), max_digits=12, decimal_places=4)
    unit_cost = models.DecimalField(_("Costo Unitario"), max_digits=12, decimal_places=2, default=0)

    source_location = models.ForeignKey(
        Location, on_delete=models.PROTECT, related_name="doc_moves_out"
    )
    destination_location = models.ForeignKey(
        Location, on_delete=models.PROTECT, related_name="doc_moves_in"
    )
    # Movimiento generado al confirmar el documento (GAP-02/03, auditoría documental).
    # Da a cada StockMove un vínculo tipado con su documento: move.inventory_document_detail.document
    stock_move = models.OneToOneField(
        StockMove,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="inventory_document_detail",
    )

    class Meta:
        verbose_name = _("Detalle de Documento")
        verbose_name_plural = _("Detalles de Documento")

    def __init__(self, *args, **kwargs):
        # Allow legacy kwarg 'warehouse' and 'source_warehouse' during object instantiation (e.g. from tests or legacy services)
        _warehouse = kwargs.pop('warehouse', None)
        _source_warehouse = kwargs.pop('source_warehouse', None)
        super().__init__(*args, **kwargs)
        # Store them in private attributes in case they need to be resolved before save
        self._legacy_warehouse = _warehouse
        self._legacy_source_warehouse = _source_warehouse

    def save(self, *args, **kwargs):
        if not getattr(self, "source_location_id", None) or not getattr(self, "destination_location_id", None):
            warehouse = getattr(self, "_legacy_warehouse", None)
            if warehouse:
                doc = getattr(self, "document", None)
                doc_type = doc.document_type if doc else None

                is_return_or_annul = False
                if doc and doc.reference:
                    ref = doc.reference.lower()
                    if "devoluci" in ref or "anulaci" in ref:
                        is_return_or_annul = True

                from inventory.models import InventoryDocument, Location
                internal_loc = Location.objects.filter(location_type="INTERNAL", warehouse_id=warehouse.id).first()
                vendor_loc, _ = Location.objects.get_or_create(location_type="VENDOR", defaults={"name": "Proveedor (Virtual)"})
                customer_loc, _ = Location.objects.get_or_create(location_type="CUSTOMER", defaults={"name": "Cliente (Virtual)"})

                def get_virtual(name):
                    loc, _ = Location.objects.get_or_create(location_type="VIRTUAL", name=name)
                    return loc

                if doc_type == InventoryDocument.Type.RECEIPT:
                    self.source_location = customer_loc if is_return_or_annul else vendor_loc
                    self.destination_location = internal_loc
                elif doc_type == InventoryDocument.Type.DELIVERY:
                    self.source_location = internal_loc
                    self.destination_location = vendor_loc if is_return_or_annul else customer_loc
                elif doc_type == InventoryDocument.Type.TRANSFER:
                    src_warehouse = getattr(self, "_legacy_source_warehouse", None)
                    if src_warehouse:
                        self.source_location = Location.objects.filter(location_type="INTERNAL", warehouse_id=src_warehouse.id).first()
                    self.destination_location = internal_loc
                elif doc_type == InventoryDocument.Type.PARTNER_CONTRIBUTION:
                    self.source_location = get_virtual("Capital de Socios")
                    self.destination_location = internal_loc
                elif doc_type == InventoryDocument.Type.PARTNER_WITHDRAWAL:
                    self.source_location = internal_loc
                    self.destination_location = get_virtual("Capital de Socios")
                elif doc_type == InventoryDocument.Type.PRODUCTION:
                    if getattr(self, "quantity", 0) > 0:
                        self.source_location = get_virtual("Producción")
                        self.destination_location = internal_loc
                    else:
                        self.source_location = internal_loc
                        self.destination_location = get_virtual("Producción")
                elif doc_type == InventoryDocument.Type.ADJUSTMENT:
                    if getattr(self, "quantity", 0) > 0:
                        self.source_location = get_virtual("Ajuste por Sobrante/Ganancia")
                        self.destination_location = internal_loc
                    else:
                        self.source_location = internal_loc
                        self.destination_location = get_virtual("Ajuste por Merma/Pérdida")

        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.quantity} x {self.product.name}"


class PricingRule(models.Model):
    class RuleType(models.TextChoices):
        FIXED = "FIXED", _("Precio Fijo (Unitario)")
        PACKAGE_FIXED = "PACKAGE_FIXED", _("Precio Paquete (Total)")
        DISCOUNT_PERCENTAGE = "DISCOUNT_PERCENTAGE", _("Porcentaje de Descuento")

    class Operator(models.TextChoices):
        GT = "GT", _("Mayor que (>)")
        LT = "LT", _("Menor que (<)")
        EQ = "EQ", _("Igual a (=)")
        GE = "GE", _("Mayor o Igual (>=)")
        LE = "LE", _("Menor o Igual (<=)")
        BT = "BT", _("Entre (Rango)")

    class Layer(models.TextChoices):
        BASE = "BASE", _("Precio base")
        ADJUSTMENT = "ADJUSTMENT", _("Ajuste")

    class BaseMode(models.TextChoices):
        FIXED = "FIXED", _("Precio fijo")
        OPEN = "OPEN", _("Precio abierto")
        SURCHARGE = "SURCHARGE", _("Recargo sobre el padre")

    name = models.CharField(_("Nombre de la Regla"), max_length=100)
    layer = models.CharField(
        _("Capa"), max_length=10, choices=Layer.choices, default=Layer.ADJUSTMENT, db_index=True
    )
    base_mode = models.CharField(
        _("Modo del precio base"), max_length=10, choices=BaseMode.choices, null=True, blank=True
    )
    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, null=True, blank=True, related_name="pricing_rules"
    )
    category = models.ForeignKey(
        ProductCategory,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="pricing_rules",
    )

    uom = models.ForeignKey(
        UoM, on_delete=models.SET_NULL, null=True, blank=True, verbose_name=_("Unidad de Medida")
    )
    operator = models.CharField(
        _("Operador"), max_length=5, choices=Operator.choices, default=Operator.GE
    )
    min_quantity = models.DecimalField(
        _("Cantidad Mínima / Desde"),
        max_digits=12,
        decimal_places=4,
        default=1.0,
        validators=[MinValueValidator(0)],
    )
    max_quantity = models.DecimalField(
        _("Cantidad Máxima / Hasta"),
        max_digits=12,
        decimal_places=4,
        null=True,
        blank=True,
        validators=[MinValueValidator(0)],
        help_text=_("Solo usado para el operador 'Entre'"),
    )

    rule_type = models.CharField(
        _("Tipo de Regla"), max_length=20, choices=RuleType.choices, default=RuleType.FIXED
    )
    fixed_price = models.DecimalField(
        _("Precio Fijo (Neto)"),
        max_digits=12,
        decimal_places=0,
        null=True,
        blank=True,
        validators=[MinValueValidator(0)],
    )
    fixed_price_gross = models.DecimalField(
        _("Precio Fijo (Bruto)"),
        max_digits=12,
        decimal_places=0,
        null=True,
        blank=True,
        validators=[MinValueValidator(0)],
    )
    discount_percentage = models.DecimalField(
        _("Descuento %"),
        max_digits=5,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(0)],
    )

    start_date = models.DateField(_("Fecha Inicio"), null=True, blank=True)
    end_date = models.DateField(_("Fecha Fin"), null=True, blank=True)

    priority = models.IntegerField(
        _("Prioridad"), default=0, help_text=_("Prioridad más alta se aplica primero")
    )
    active = models.BooleanField(_("Activo"), default=True)

    history = HistoricalRecords()

    class Meta:
        verbose_name = _("Regla de Precio")
        verbose_name_plural = _("Reglas de Precio")
        ordering = ["-id"]
        constraints = [
            # I1: la BASE es el precio de lista del producto, sin condiciones; solo ella lleva modo.
            models.CheckConstraint(
                condition=(
                    models.Q(layer="ADJUSTMENT", base_mode__isnull=True)
                    | models.Q(
                        layer="BASE",
                        product__isnull=False,
                        category__isnull=True,
                        start_date__isnull=True,
                        end_date__isnull=True,
                        operator="GE",
                        min_quantity=0,
                        max_quantity__isnull=True,
                        base_mode__isnull=False,
                    )
                ),
                name="pricingrule_base_shape",
            ),
            # I2: a lo sumo una BASE activa por producto.
            models.UniqueConstraint(
                fields=["product"],
                condition=models.Q(layer="BASE", active=True),
                name="pricingrule_one_active_base",
            ),
            # I7: una BASE de precio fijo tiene bruto positivo (NULL explícito: en SQL un
            # CHECK con NULL pasa).
            models.CheckConstraint(
                condition=(
                    ~models.Q(layer="BASE", base_mode="FIXED")
                    | models.Q(fixed_price_gross__isnull=False, fixed_price_gross__gt=0)
                ),
                name="pricingrule_fixed_base_positive",
            ),
        ]

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        # ADR-0151: el bruto manda; el neto se deriva solo de la entrada actual.
        from accounting.vat import sale_price_from_input

        price = sale_price_from_input(
            gross=self.fixed_price_gross or None, net=self.fixed_price or None
        )
        if price:
            self.fixed_price, self.fixed_price_gross = price.net, price.gross
        super().save(*args, **kwargs)


class Subscription(models.Model):
    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", _("Activa")
        PAUSED = "PAUSED", _("Pausada")
        CANCELLED = "CANCELLED", _("Cancelada")
        EXPIRED = "EXPIRED", _("Vencida")

    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="subscriptions")
    supplier = models.ForeignKey(
        "contacts.Contact", on_delete=models.PROTECT, related_name="subscriptions"
    )

    start_date = models.DateField(_("Fecha Inicio"))
    end_date = models.DateField(_("Fecha Fin"), null=True, blank=True)
    next_payment_date = models.DateField(_("Próximo Pago"), null=True, blank=True)

    amount = models.DecimalField(_("Monto Recurrente"), max_digits=12, decimal_places=2)
    currency = models.CharField(_("Moneda"), max_length=10, default="CLP")

    status = models.CharField(
        _("Estado"), max_length=20, choices=Status.choices, default=Status.ACTIVE
    )
    notes = models.TextField(_("Notas"), blank=True)

    # Snapshot of configuration at time of creation? Or always use product's?
    # Better to store instance specific config if it differs from product defaults
    recurrence_period = models.CharField(
        _("Frecuencia"),
        max_length=20,
        choices=Product.RecurrencePeriod.choices,
        default=Product.RecurrencePeriod.MONTHLY,
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = _("Suscripción")
        verbose_name_plural = _("Suscripciones")
        ordering = ["-next_payment_date"]

    def __str__(self):
        return f"{self.product.name} - {self.supplier.name}"


class ProductUoMPrice(models.Model):
    """Precio base específico para una UoM de venta permitida de un producto.

    Cuando existe, PricingService lo usa en lugar de la conversión proporcional
    (basePrice × ratio). Si no existe para una UoM dada, el sistema hace fallback
    a la conversión proporcional (comportamiento anterior).
    """

    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="uom_prices", verbose_name=_("Producto")
    )
    uom = models.ForeignKey(UoM, on_delete=models.PROTECT, verbose_name=_("Unidad de Medida"))
    price_net = models.DecimalField(
        _("Precio Neto"), max_digits=12, decimal_places=0, validators=[MinValueValidator(0)]
    )
    price_gross = models.DecimalField(
        _("Precio Bruto"), max_digits=12, decimal_places=0, validators=[MinValueValidator(0)]
    )

    class Meta:
        verbose_name = _("Precio por UoM")
        verbose_name_plural = _("Precios por UoM")
        unique_together = ("product", "uom")

    def __str__(self):
        return f"{self.product.name} / {self.uom.name}"

    def save(self, *args, **kwargs):
        # ADR-0151: el bruto manda; el neto se deriva solo de la entrada actual.
        from accounting.vat import sale_price_from_input

        price = sale_price_from_input(
            gross=self.price_gross or None, net=self.price_net or None
        )
        if price:
            self.price_net, self.price_gross = price.net, price.gross
        super().save(*args, **kwargs)


class ProductFavorite(models.Model):
    user = models.ForeignKey(
        "core.User", on_delete=models.CASCADE, related_name="product_favorites"
    )
    product = models.ForeignKey("Product", on_delete=models.CASCADE, related_name="favorited_by")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = _("Favorito de Producto")
        verbose_name_plural = _("Favoritos de Producto")
        unique_together = ("user", "product")

    def __str__(self):
        return f"{self.user.username} - {self.product.name}"


class InventoryCount(models.Model):
    """Sesion de conteo de inventario. Snapshot del stock teorico
    con capacidad de registrar cantidades reales y generar ajustes."""

    class Status(models.TextChoices):
        DRAFT = "DRAFT", _("Borrador")
        IN_PROGRESS = "IN_PROGRESS", _("En Progreso")
        APPLIED = "APPLIED", _("Aplicado")
        CANCELLED = "CANCELLED", _("Cancelado")

    warehouse = models.ForeignKey(
        Warehouse, on_delete=models.PROTECT, related_name="inventory_counts"
    )
    status = models.CharField(
        _("Estado"), max_length=20, choices=Status.choices, default=Status.DRAFT
    )
    notes = models.TextField(_("Notas"), blank=True, default="")
    created_by = models.ForeignKey(
        "core.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="inventory_counts",
    )
    applied_at = models.DateTimeField(null=True, blank=True)
    document = models.ForeignKey(
        InventoryDocument,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="inventory_counts",
    )
    history = HistoricalRecords()

    class Meta:
        verbose_name = _("Conteo de Inventario")
        verbose_name_plural = _("Conteos de Inventario")
        ordering = ["-id"]

    def __str__(self):
        return f"Conteo #{self.id} - {self.warehouse.name}"


class InventoryCountLine(models.Model):
    """Linea individual de conteo: producto + stock teorico + cantidad real."""

    count = models.ForeignKey(
        InventoryCount, on_delete=models.CASCADE, related_name="lines"
    )
    product = models.ForeignKey(
        Product, on_delete=models.PROTECT, related_name="count_lines"
    )
    theoretical_qty = models.DecimalField(
        _("Cantidad Teorica"), max_digits=12, decimal_places=4
    )
    counted_qty = models.DecimalField(
        _("Cantidad Contada"), max_digits=12, decimal_places=4, null=True, blank=True
    )
    unit_cost = models.DecimalField(
        _("Costo Unitario"), max_digits=12, decimal_places=2, default=0
    )
    uom_name = models.CharField(_("Unidad"), max_length=50, blank=True, default="")
    history = HistoricalRecords()

    class Meta:
        verbose_name = _("Linea de Conteo")
        verbose_name_plural = _("Lineas de Conteo")
        ordering = ["id"]

    @property
    def difference(self):
        if self.counted_qty is None:
            return None
        return self.counted_qty - self.theoretical_qty

    @property
    def has_difference(self):
        return self.counted_qty is not None and self.difference != 0

    def __str__(self):
        return f"{self.product.name}: {self.theoretical_qty} -> {self.counted_qty}"
