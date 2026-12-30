import logging

from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.functional import cached_property
from rest_framework import serializers
from rest_framework.fields import empty

from core.serializers import AttachmentSerializer
from core.serializers.mixins import EditLockDetailMixin, FrozenFieldsField

from .models import (
    InventoryCount,
    InventoryCountLine,
    InventoryDocument,
    InventoryDocumentDetail,
    PricingRule,
    Product,
    ProductAttribute,
    ProductAttributeValue,
    ProductBarcode,
    ProductCategory,
    StockMove,
    UoM,
    UoMCategory,
    Warehouse,
)
from .pricing_write import save_adjustment_rule
from .sellable import counts_for_template
from .services import ProductService, net_write_to_gross

logger = logging.getLogger(__name__)


def _float_or_none(value):
    """Precio anotado: None si la base es OPEN o falta (ADR-0163); nunca 0."""
    return float(value) if value is not None else None


def _vat_multiplier(context: dict):
    """Una consulta de tasa por request, no por fila (el contexto se comparte con los anidados)."""
    mult = context.get("vat_multiplier")
    if mult is None:
        from accounting.utils import get_vat_multiplier

        mult = context["vat_multiplier"] = get_vat_multiplier()
    return mult


def _annotated_list_price(obj) -> tuple:
    """(`annotated_list_price_gross`, `annotated_price_mode`) que deja `annotate_list_price`."""
    if not hasattr(obj, "annotated_price_mode"):
        logger.warning(
            f"[N+1 ZERO-POLICY] list price fallback query triggered for Product ID {obj.id}"
        )
        from .pricing_inputs import annotate_list_price

        row = (
            annotate_list_price(Product.objects.filter(pk=obj.pk))
            .values("annotated_list_price_gross", "annotated_price_mode")
            .first()
            or {}
        )
        obj.annotated_list_price_gross = row.get("annotated_list_price_gross")
        obj.annotated_price_mode = row.get("annotated_price_mode")
    return obj.annotated_list_price_gross, obj.annotated_price_mode


class ListPriceFieldsMixin(serializers.Serializer):
    """Precio de lista desde la BASE (ADR-0163): bruto, neto derivado (ADR-0151) y modo.

    `None` si el precio es abierto o no hay base. El queryset debe pasar por `annotate_list_price`.
    """

    list_price_gross = serializers.SerializerMethodField()
    list_price_net = serializers.SerializerMethodField()
    price_mode = serializers.SerializerMethodField()

    def get_list_price_gross(self, obj):
        return _float_or_none(_annotated_list_price(obj)[0])

    def get_list_price_net(self, obj):
        from accounting.vat import net_from_gross

        gross = _annotated_list_price(obj)[0]
        return (
            None if gross is None else float(net_from_gross(gross, _vat_multiplier(self.context)))
        )

    def get_price_mode(self, obj):
        return _annotated_list_price(obj)[1]


class _InheritedAdjustmentSerializer(serializers.ModelSerializer):
    """Ajuste heredado (categoría o plantilla), solo lectura; `uom` es el id (sin query)."""

    class Meta:
        model = PricingRule
        fields = [
            "id",
            "name",
            "rule_type",
            "fixed_price_gross",
            "discount_percentage",
            "operator",
            "min_quantity",
            "max_quantity",
            "uom",
        ]


def _inherited(rule: PricingRule, scope: str) -> dict:
    return {**_InheritedAdjustmentSerializer(rule).data, "scope": scope}


def _pricing_block(obj: Product, context: dict) -> dict:
    """Bloque `pricing` del detalle, con la forma de la escritura (`pricing_write`) para el editor.

    Lee solo lo que precargan `pricing_read_prefetches`; sin ellos registra el fallback (N+1).
    """
    if not hasattr(obj, "pricing_rules_read"):
        logger.warning(
            f"[N+1 ZERO-POLICY] pricing block fallback query triggered for Product ID {obj.id}"
        )
        from django.db.models import prefetch_related_objects

        from .pricing_inputs import pricing_read_prefetches

        prefetch_related_objects([obj], *pricing_read_prefetches())
    rules = obj.pricing_rules_read
    base = next((r for r in rules if r.layer == PricingRule.Layer.BASE and r.active), None)
    is_variant = obj.parent_template_id is not None
    if base is not None:
        from accounting.vat import net_from_gross

        gross = base.fixed_price_gross
        base_data = {
            "id": base.id,
            "mode": base.base_mode,
            "gross": _float_or_none(gross),
            "net": None
            if gross is None
            else float(net_from_gross(gross, _vat_multiplier(context))),
        }
    elif is_variant:
        base_data = {"id": None, "mode": "INHERIT", "gross": None, "net": None}
    else:
        base_data = None

    inherited = []
    if obj.category is not None:
        inherited += [
            _inherited(r, "category") for r in getattr(obj.category, "pricing_adjustments_read", [])
        ]
    inherits_template = is_variant and (
        base is None or base.base_mode == PricingRule.BaseMode.SURCHARGE
    )
    if is_variant and obj.parent_template is not None:
        inherited += [
            _inherited(r, "template")
            for r in getattr(obj.parent_template, "pricing_adjustments_read", [])
            if (
                any(v.pk == obj.pk for v in r.variants.all())
                if r.selected_variants_only
                else inherits_template
            )
        ]
    adjustments = [r for r in rules if r.layer == PricingRule.Layer.ADJUSTMENT]
    return {
        "base": base_data,
        "adjustments": PricingRuleSerializer(adjustments, many=True).data,
        "inherited_adjustments": inherited,
    }


class ProductAttributeSerializer(EditLockDetailMixin, serializers.ModelSerializer):
    class Meta:
        model = ProductAttribute
        fields = ["id", "name", "created_at", "is_active"]


class ProductAttributeValueSerializer(serializers.ModelSerializer):
    attribute_name = serializers.CharField(source="attribute.name", read_only=True)

    class Meta:
        model = ProductAttributeValue
        fields = ["id", "attribute", "attribute_name", "value"]

    def update(self, instance, validated_data):
        return ProductService.update_attribute_value(instance, validated_data)


class ProductCategorySerializer(EditLockDetailMixin, serializers.ModelSerializer):
    product_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = ProductCategory
        fields = [
            "id",
            "name",
            "prefix",
            "icon",
            "parent",
            "asset_account",
            "income_account",
            "expense_account",
            "is_active",
            "product_count",
        ]


class UoMCategorySerializer(EditLockDetailMixin, serializers.ModelSerializer):
    class Meta:
        model = UoMCategory
        fields = "__all__"


class UoMSerializer(EditLockDetailMixin, serializers.ModelSerializer):
    frozen_fields = FrozenFieldsField()
    category_name = serializers.CharField(source="category.name", read_only=True)

    class Meta:
        model = UoM
        fields = "__all__"


class PricingRuleSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    category_name = serializers.CharField(source="category.name", read_only=True)
    uom_name = serializers.CharField(source="uom.name", read_only=True)
    product_code = serializers.CharField(source="product.code", read_only=True)
    product_internal_code = serializers.CharField(source="product.internal_code", read_only=True)
    rule_type_display = serializers.CharField(source="get_rule_type_display", read_only=True)
    operator_display = serializers.CharField(source="get_operator_display", read_only=True)
    # ADR-0248: ids si vale solo para algunas variantes, `null` si es general.
    variants = serializers.SerializerMethodField()

    def get_variants(self, obj):
        return [v.pk for v in obj.variants.all()] if obj.selected_variants_only else None

    class Meta:
        model = PricingRule
        exclude = ["selected_variants_only"]

    def validate(self, data):
        # ADR-0163: las BASE solo se escriben vía Product.pricing (ni crear ni editar por aquí).
        layer = data.get("layer", getattr(self.instance, "layer", PricingRule.Layer.ADJUSTMENT))
        if layer == PricingRule.Layer.BASE or data.get("base_mode") is not None:
            raise serializers.ValidationError(
                {"layer": "El precio base se edita desde el producto, no como regla."}
            )
        uom = data["uom"] if "uom" in data else getattr(self.instance, "uom", None)
        if uom is None and (self.instance is None or "uom" in data):
            raise serializers.ValidationError({"uom": "La unidad es obligatoria."})
        product = data.get("product") or getattr(self.instance, "product", None)
        active = data.get("active", getattr(self.instance, "active", True))
        # Una regla inactiva no se aplica: desactivarla debe poder hacerse siempre.
        # I4: con BASE OPEN activa no se aplican ajustes.
        open_base = (
            product is not None
            and product.pricing_rules.filter(
                layer=PricingRule.Layer.BASE, base_mode=PricingRule.BaseMode.OPEN, active=True
            ).exists()
        )
        if open_base and active:
            raise serializers.ValidationError(
                {
                    "product": "No se pueden crear ni aplicar reglas de precio a un producto con precio abierto."
                }
            )
        # ADR-0151: un PATCH solo-neto no debe perder frente al bruto viejo de la regla.
        return net_write_to_gross(
            dict(data), "fixed_price", "fixed_price_gross", clear_on_none=True
        )

    def create(self, validated_data):
        return save_adjustment_rule(None, validated_data)

    def update(self, instance, validated_data):
        return save_adjustment_rule(instance, validated_data)


class ProductSimpleSerializer(ListPriceFieldsMixin, serializers.ModelSerializer):
    """Simplified product serializer for nested lists to avoid recursion"""

    attribute_values_data = ProductAttributeValueSerializer(
        source="attribute_values", many=True, read_only=True
    )
    is_favorite = serializers.SerializerMethodField()

    def get_is_favorite(self, obj):
        return getattr(obj, "is_favorite", False)

    uom_name = serializers.CharField(source="uom.name", read_only=True)
    uom_category = serializers.SerializerMethodField()
    image_thumbnail = serializers.SerializerMethodField()

    def get_uom_category(self, obj):
        if not obj.uom:
            return None
        return obj.uom.category_id

    def get_image_thumbnail(self, obj):
        if obj.image and hasattr(obj, "image_thumbnail"):
            try:
                return (
                    self.context["request"].build_absolute_uri(obj.image_thumbnail.url)
                    if self.context.get("request")
                    else obj.image_thumbnail.url
                )
            except Exception:
                return None
        return None

    class Meta:
        model = Product
        fields = [
            "id",
            "internal_code",
            "name",
            "variant_display_name",
            "list_price_gross",
            "list_price_net",
            "price_mode",
            "cost_price",
            "is_favorite",
            "is_active",
            "attribute_values",
            "attribute_values_data",
            "product_type",
            "allows_immediate_delivery",
            "uom",
            "uom_name",
            "uom_category",
            "image",
            "image_thumbnail",
        ]


class ProductBarcodeSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductBarcode
        fields = ["code", "description"]


class ProductSerializer(EditLockDetailMixin, ListPriceFieldsMixin, serializers.ModelSerializer):
    frozen_fields = FrozenFieldsField()
    category_name = serializers.CharField(source="category.name", read_only=True)
    uom_name = serializers.CharField(source="uom.name", read_only=True)
    uom_category = serializers.SerializerMethodField()
    sale_uom_name = serializers.CharField(source="sale_uom.name", read_only=True)
    purchase_uom_name = serializers.CharField(source="purchase_uom.name", read_only=True)
    receiving_warehouse_name = serializers.CharField(
        source="receiving_warehouse.name", read_only=True
    )
    preferred_supplier_name = serializers.CharField(
        source="preferred_supplier.name", read_only=True
    )
    is_favorite = serializers.SerializerMethodField()

    def get_is_favorite(self, obj):
        return getattr(obj, "is_favorite", False)

    def get_uom_category(self, obj):
        if not obj.uom:
            return None
        return obj.uom.category_id

    # Variants fields
    variants = serializers.SerializerMethodField()
    variants_count = serializers.IntegerField(read_only=True)
    attribute_values_data = ProductAttributeValueSerializer(
        source="attribute_values", many=True, read_only=True
    )

    current_stock = serializers.SerializerMethodField()
    effective_price = serializers.SerializerMethodField()
    effective_price_net = serializers.SerializerMethodField()
    # ADR-0163: lectura del precio con la forma de `ProductWriteSerializer.pricing` (round-trip).
    pricing = serializers.SerializerMethodField()
    last_purchase_price = serializers.SerializerMethodField()
    manufacturable_quantity = serializers.SerializerMethodField()
    barcodes = ProductBarcodeSerializer(many=True, read_only=True)
    bom_cost = serializers.SerializerMethodField()

    # BOM validation fields
    has_active_bom = serializers.SerializerMethodField()
    active_bom_id = serializers.SerializerMethodField()
    requires_bom_validation = serializers.SerializerMethodField()

    qty_reserved = serializers.SerializerMethodField()
    qty_available = serializers.SerializerMethodField()

    # Manufacturing fields: Support multiple BOMs
    boms = serializers.SerializerMethodField()
    attachments = AttachmentSerializer(many=True, read_only=True)
    available_uoms = serializers.SerializerMethodField()
    variant_generation_selection = serializers.JSONField(write_only=True, required=False)

    image_thumbnail = serializers.SerializerMethodField()
    image_catalog = serializers.SerializerMethodField()

    def get_image_thumbnail(self, obj):
        if obj.image and hasattr(obj, "image_thumbnail"):
            try:
                return (
                    self.context["request"].build_absolute_uri(obj.image_thumbnail.url)
                    if self.context.get("request")
                    else obj.image_thumbnail.url
                )
            except Exception:
                return None
        return None

    def get_image_catalog(self, obj):
        if obj.image and hasattr(obj, "image_catalog"):
            try:
                return (
                    self.context["request"].build_absolute_uri(obj.image_catalog.url)
                    if self.context.get("request")
                    else obj.image_catalog.url
                )
            except Exception:
                return None
        return None

    def get_boms(self, obj):
        from production.serializers import BillOfMaterialsSerializer

        return BillOfMaterialsSerializer(obj.boms.all(), many=True).data

    def to_internal_value(self, data):
        from .validators import ProductValidator

        ret = ProductValidator.parse_request_data(data)
        return super().to_internal_value(ret)

    def get_current_stock(self, obj):
        return float(getattr(obj, "annotated_current_stock", None) or 0.0)

    def _annotate_pricing(self, obj):
        """`retrieve` anota el producto y sus variantes en bloque; otro uso cae aquí (N+1)."""
        if not hasattr(obj, "annotated_effective_price"):
            logger.warning(
                "[N+1 ZERO-POLICY] effective price fallback "
                f"query triggered for Product ID {obj.id}"
            )
            ProductService.bulk_annotate_pricing([obj])

    def get_effective_price(self, obj):
        self._annotate_pricing(obj)
        return _float_or_none(obj.annotated_effective_price)

    def get_effective_price_net(self, obj):
        self._annotate_pricing(obj)
        return _float_or_none(obj.annotated_effective_price_net)

    def get_pricing(self, obj):
        return _pricing_block(obj, self.context)

    def get_qty_reserved(self, obj):
        if hasattr(obj, "annotated_qty_reserved"):
            return float(obj.annotated_qty_reserved)
        logger.warning(
            f"[N+1 ZERO-POLICY] get_qty_reserved fallback query triggered for Product ID {obj.id}"
        )
        request = self.context.get("request")
        exclude_id = request.query_params.get("exclude_draft_id") if request else None
        return float(obj.get_qty_reserved(exclude_id))

    def get_qty_available(self, obj):
        if hasattr(obj, "annotated_qty_reserved") and hasattr(obj, "annotated_current_stock"):
            return float(obj.annotated_current_stock or 0.0) - float(obj.annotated_qty_reserved)

        logger.warning(
            f"[N+1 ZERO-POLICY] get_qty_available fallback query triggered for Product ID {obj.id}"
        )
        request = self.context.get("request")
        exclude_id = request.query_params.get("exclude_draft_id") if request else None
        return float(obj.get_qty_available(exclude_id))

    def get_last_purchase_price(self, obj):
        if hasattr(obj, "annotated_last_purchase_price"):
            v = obj.annotated_last_purchase_price
            return float(v) if v is not None else 0.0
        return 0.0

    def get_manufacturable_quantity(self, obj):
        qty = obj.get_manufacturable_quantity()
        return float(qty) if qty is not None else None

    def get_bom_cost(self, obj):
        return float(obj.get_bom_cost())

    def get_has_active_bom(self, obj):
        return obj.has_active_bom()

    def get_active_bom_id(self, obj):
        if hasattr(obj, "_prefetched_objects_cache") and "boms" in obj._prefetched_objects_cache:
            active_bom = next((bom for bom in obj.boms.all() if bom.active), None)
        else:
            active_bom = obj.boms.filter(active=True).first()
        return active_bom.id if active_bom else None

    def get_requires_bom_validation(self, obj):
        return obj.requires_bom_validation

    def get_available_uoms(self, obj):
        if not obj.uom:
            return []
        from .services import UoMService

        uoms = UoMService.get_allowed_uoms_for_context(obj, "sale")
        return UoMSerializer(uoms, many=True).data

    def validate(self, data):
        from .validators import ProductValidator

        return ProductValidator.validate(data, self.instance)

    def run_validation(self, data=empty):
        from .validators import ProductValidator

        if data is not empty:
            data = ProductValidator.parse_request_data(data)
        return super().run_validation(data)

    class Meta:
        model = Product
        fields = [
            "frozen_fields",
            "id",
            "internal_code",
            "code",
            "barcodes",
            "name",
            "category",
            "product_type",
            "image",
            "image_thumbnail",
            "image_catalog",
            "has_bom",
            "allows_immediate_delivery",
            "mfg_enable_prepress",
            "mfg_enable_press",
            "mfg_enable_postpress",
            "mfg_prepress_design",
            "mfg_prepress_specs",
            "mfg_prepress_folio",
            "mfg_press_offset",
            "mfg_press_digital",
            "mfg_press_special",
            "mfg_postpress_finishing",
            "mfg_postpress_binding",
            "track_inventory",
            "can_be_sold",
            "can_be_purchased",
            "uom",
            "sale_uom",
            "purchase_uom",
            "allowed_sale_uoms",
            "receiving_warehouse",
            "cost_price",
            "is_favorite",
            "is_active",
            "effective_price_net",
            "preferred_supplier",
            "preferred_supplier_name",
            "category_name",
            "uom_name",
            "uom_category",
            "sale_uom_name",
            "purchase_uom_name",
            "receiving_warehouse_name",
            "current_stock",
            "effective_price",
            "last_purchase_price",
            "list_price_gross",
            "list_price_net",
            "price_mode",
            "pricing",
            "manufacturable_quantity",
            "bom_cost",
            "qty_reserved",
            "qty_available",
            "boms",
            "attachments",
            "available_uoms",
            "has_variants",
            "variants_count",
            "parent_template",
            "attribute_values",
            "attribute_values_data",
            "variant_display_name",
            "variants",
            "variant_generation_selection",
            "has_active_bom",
            "active_bom_id",
            "requires_bom_validation",
        ]

    def get_variants(self, obj):
        if (
            obj.parent_template_id
        ):  # una variante no tiene variantes: sin query por variante anidada
            return []
        if hasattr(obj, "_prefetched_variants"):
            return ProductSerializer(obj._prefetched_variants, many=True, context=self.context).data
        return ProductSerializer(obj.variants.all(), many=True, context=self.context).data


class ProductListSerializer(ListPriceFieldsMixin, serializers.ModelSerializer):
    """Optimized serializer for list views."""

    frozen_fields = FrozenFieldsField()
    category_name = serializers.CharField(source="category.name", read_only=True)
    uom_name = serializers.CharField(source="uom.name", read_only=True)
    sale_uom_name = serializers.CharField(source="sale_uom.name", read_only=True)
    barcodes = ProductBarcodeSerializer(many=True, read_only=True)

    is_favorite = serializers.SerializerMethodField()

    def get_is_favorite(self, obj):
        return getattr(obj, "is_favorite", False)

    current_stock = serializers.SerializerMethodField()

    def get_current_stock(self, obj):
        return float(getattr(obj, "annotated_current_stock", None) or 0.0)

    effective_price = serializers.SerializerMethodField()

    def get_effective_price(self, obj):
        if hasattr(obj, "annotated_effective_price"):
            return _float_or_none(obj.annotated_effective_price)
        return None

    effective_price_net = serializers.SerializerMethodField()

    def get_effective_price_net(self, obj):
        """Neto del precio resuelto; lo anota `bulk_annotate_pricing` (sin consultas)."""
        if hasattr(obj, "annotated_effective_price_net"):
            return _float_or_none(obj.annotated_effective_price_net)
        return None

    qty_reserved = serializers.SerializerMethodField()

    def get_qty_reserved(self, obj):
        return float(getattr(obj, "annotated_qty_reserved", None) or 0.0)

    qty_available = serializers.SerializerMethodField()

    def get_qty_available(self, obj):
        if hasattr(obj, "annotated_qty_reserved") and hasattr(obj, "annotated_current_stock"):
            return float(obj.annotated_current_stock or 0.0) - float(
                obj.annotated_qty_reserved or 0.0
            )
        return 0.0

    variants_count = serializers.SerializerMethodField()

    def get_variants_count(self, obj):
        return getattr(obj, "variants_count", 0) or 0

    # Atributos de cada variante: los chips del selector de variantes (POS, ventas) leen el
    # listado. `list_products` los precarga, sin consultas por fila.
    attribute_values_data = ProductAttributeValueSerializer(
        source="attribute_values", many=True, read_only=True
    )

    # Variant card hints. Read from the `variants` prefetch of `list_products` (no extra queries).
    variant_axis_label = serializers.SerializerMethodField()

    def get_variant_axis_label(self, obj):
        """Single attribute name shared by every variant ("Gramaje"), or None when mixed/absent."""
        if not obj.has_variants:
            return None
        names = {
            value.attribute.name
            for variant in obj.variants.all()
            for value in variant.attribute_values.all()
        }
        return next(iter(names)) if len(names) == 1 else None

    min_variant_price = serializers.SerializerMethodField()

    def get_min_variant_price(self, obj):
        if not obj.has_variants:
            return None
        from decimal import Decimal

        from accounting.vat import net_from_gross

        gross = self.get_min_variant_price_gross(obj)
        if gross is None:
            return None
        return float(net_from_gross(Decimal(str(gross)), _vat_multiplier(self.context)))

    min_variant_price_gross = serializers.SerializerMethodField()

    def get_min_variant_price_gross(self, obj):
        """Mínimo de los precios de lista (BASE, ADR-0163); anotados en el prefetch, sin consultas.

        Como `min_variant_price`, omite variantes sin precio; además omite brutos <= 0
        (variante sin precio configurado) para que no aparezca "desde $0".
        """
        if not obj.has_variants:
            return None
        prices = [
            _annotated_list_price(v)[0] for v in obj.variants.all() if counts_for_template(obj, v)
        ]
        prices = [p for p in prices if p is not None and p > 0]
        return _float_or_none(min(prices)) if prices else None

    has_active_bom = serializers.SerializerMethodField()
    own_base = serializers.SerializerMethodField()

    def get_has_active_bom(self, obj):
        """Tiene una LdM vigente. `list_products` precarga `boms`."""
        return any(bom.active for bom in obj.boms.all())

    def get_own_base(self, obj):
        """BASE propia de una variante, `{id, mode, gross}`; `None` si hereda.

        Solo se carga al listar las variantes de una plantilla (`?parent_template=`).
        """
        rule = next(iter(getattr(obj, "own_base_rules", ())), None)
        if rule is None:
            return None
        gross = _float_or_none(rule.fixed_price_gross)
        return {"id": rule.pk, "mode": rule.base_mode, "gross": gross}

    variants_qty_available = serializers.SerializerMethodField()

    def get_variants_qty_available(self, obj):
        """Suma de la disponibilidad (stock − reservas) de las variantes con stock; None si no aplica o no se calculó."""
        if not obj.has_variants:
            return None
        total = 0.0
        for variant in obj.variants.all():
            if not counts_for_template(obj, variant):
                continue
            stock = getattr(variant, "annotated_current_stock", None)
            reserved = getattr(variant, "annotated_qty_reserved", None)
            if stock is None or reserved is None:
                return None
            total += max(float(stock) - float(reserved), 0.0)
        return total

    # Defaults que lee el wizard de compra desde el listado. `last_purchase_price` y
    # `preferred_supplier_name` vienen anotados por `list_products` (sin joins ni N+1).
    last_purchase_price = serializers.SerializerMethodField()

    def get_last_purchase_price(self, obj):
        value = getattr(obj, "annotated_last_purchase_price", None)
        return float(value) if value is not None else 0.0

    preferred_supplier_name = serializers.SerializerMethodField()

    def get_preferred_supplier_name(self, obj):
        return getattr(obj, "annotated_preferred_supplier_name", None)

    manufacturable_quantity = serializers.SerializerMethodField()

    def get_manufacturable_quantity(self, obj):
        qty = obj.get_manufacturable_quantity()
        return float(qty) if qty is not None else None

    image_thumbnail = serializers.SerializerMethodField()

    def get_image_thumbnail(self, obj):
        if obj.image and hasattr(obj, "image_thumbnail"):
            try:
                return (
                    self.context["request"].build_absolute_uri(obj.image_thumbnail.url)
                    if self.context.get("request")
                    else obj.image_thumbnail.url
                )
            except Exception:
                return None
        return None

    def get_fields(self):
        """`?fields=` del listado: solo lo pedido. Los nombres desconocidos se ignoran."""
        fields = super().get_fields()
        only = self.context.get("only_fields")
        return fields if only is None else {k: v for k, v in fields.items() if k in only}

    class Meta:
        model = Product
        fields = [
            "frozen_fields",
            "id",
            "internal_code",
            "code",
            "barcodes",
            "name",
            "variant_display_name",
            "category",
            "category_name",
            "product_type",
            "image_thumbnail",
            "is_active",
            "is_favorite",
            "uom",
            "uom_name",
            "sale_uom",
            "sale_uom_name",
            "cost_price",
            "effective_price",
            "effective_price_net",
            "list_price_gross",
            "list_price_net",
            "price_mode",
            "own_base",
            "purchase_uom",
            "receiving_warehouse",
            "preferred_supplier",
            "preferred_supplier_name",
            "last_purchase_price",
            "current_stock",
            "qty_reserved",
            "qty_available",
            "track_inventory",
            "can_be_sold",
            "can_be_purchased",
            "has_variants",
            "parent_template",
            "variants_count",
            "variant_axis_label",
            "attribute_values_data",
            "min_variant_price",
            "min_variant_price_gross",
            "variants_qty_available",
            "has_bom",
            "has_active_bom",
            "allows_immediate_delivery",
            "manufacturable_quantity",
        ]


class ProductWriteSerializer(serializers.ModelSerializer):
    """Optimized serializer for create and update views."""

    variant_generation_selection = serializers.JSONField(write_only=True, required=False)
    # Alta: variantes ya revisadas, `[{values, name?}]` (ADR-0239).
    new_variants = serializers.JSONField(write_only=True, required=False)
    # ADR-0163: única vía de escritura del precio de venta (reglas BASE + ADJUSTMENT).
    pricing = serializers.JSONField(write_only=True, required=False)
    variant_updates = serializers.JSONField(write_only=True, required=False)
    # ADR-0221: lista completa `[{code, description}]`; si no viene, no se toca.
    barcodes = serializers.JSONField(write_only=True, required=False)

    class Meta:
        model = Product
        fields = [
            "id",
            "internal_code",
            "code",
            "name",
            "category",
            "product_type",
            "image",
            "has_bom",
            "has_variants",
            "attribute_values",
            "variant_display_name",
            "allows_immediate_delivery",
            "mfg_enable_prepress",
            "mfg_enable_press",
            "mfg_enable_postpress",
            "mfg_prepress_design",
            "mfg_prepress_specs",
            "mfg_prepress_folio",
            "mfg_press_offset",
            "mfg_press_digital",
            "mfg_press_special",
            "mfg_postpress_finishing",
            "mfg_postpress_binding",
            "track_inventory",
            "can_be_sold",
            "can_be_purchased",
            "uom",
            "sale_uom",
            "purchase_uom",
            "allowed_sale_uoms",
            "receiving_warehouse",
            "cost_price",
            "is_active",
            "preferred_supplier",
            "variant_generation_selection",
            "new_variants",
            "pricing",
            "variant_updates",
            "barcodes",
            "parent_template",
        ]
        # ADR-0238: el nombre de una variante se escribe en `name`; el servicio decide si es propio.
        read_only_fields = ["variant_display_name"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if getattr(self.instance, "parent_template_id", None):
            # En una variante, vacío significa «nombre automático» y ausente, «no cambiar».
            self.fields["name"].required = False
            self.fields["name"].allow_null = True
            # La categoría se define en la plantilla: la ficha de una variante no la envía.
            self.fields["category"].required = False

    def validate(self, data):
        from .validators import ProductValidator

        return ProductValidator.validate(data, self.instance)

    def to_internal_value(self, data):
        from .validators import ProductValidator

        ret = ProductValidator.parse_request_data(data)
        return super().to_internal_value(ret)

    def to_representation(self, instance):
        """La respuesta del alta/edición trae el bloque `pricing` leído después de escribirlo.

        Así el drawer conserva los ajustes aunque falle el refetch del detalle (#276). La vista
        lo precarga (`prefetch_pricing_read`); el serializer solo lee.
        """
        data = super().to_representation(instance)
        data["pricing"] = _pricing_block(instance, self.context)
        data["barcodes"] = ProductBarcodeSerializer(instance.barcodes.all(), many=True).data
        return data

    def run_validation(self, data=empty):
        try:
            return super().run_validation(data)
        except serializers.ValidationError as e:
            logger.error(f"Validation error in ProductWriteSerializer: {e.detail}. Data: {data}")
            raise e

    def create(self, validated_data):
        try:
            return ProductService.create_product(validated_data)
        except DjangoValidationError as exc:
            detail = exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            raise serializers.ValidationError(detail) from exc

    def update(self, instance, validated_data):
        try:
            return ProductService.update_product(instance, validated_data)
        except DjangoValidationError as exc:
            detail = exc.message_dict if hasattr(exc, "message_dict") else exc.messages
            raise serializers.ValidationError(detail) from exc


class WarehouseSerializer(EditLockDetailMixin, serializers.ModelSerializer):
    stocked_product_count = serializers.IntegerField(read_only=True)
    stock_units = serializers.DecimalField(max_digits=14, decimal_places=4, read_only=True)

    class Meta:
        model = Warehouse
        fields = [
            "id",
            "name",
            "code",
            "address",
            "is_active",
            "stocked_product_count",
            "stock_units",
        ]


class StockMoveSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_code = serializers.CharField(source="product.code", read_only=True)
    uom_name = serializers.SerializerMethodField()
    uom_abbreviation = serializers.SerializerMethodField()
    source_location_name = serializers.CharField(source="source_location.name", read_only=True)
    destination_location_name = serializers.CharField(
        source="destination_location.name", read_only=True
    )
    product_internal_code = serializers.CharField(source="product.internal_code", read_only=True)
    product_code = serializers.CharField(source="product.code", read_only=True)
    journal_entry_number = serializers.CharField(
        source="journal_entry.number", read_only=True, allow_null=True
    )
    reference_code = serializers.SerializerMethodField()
    reference = serializers.SerializerMethodField()
    notes = serializers.SerializerMethodField()
    direction = serializers.CharField(read_only=True)

    class Meta:
        model = StockMove
        fields = "__all__"

    def get_uom_name(self, obj):
        if obj.uom:
            return obj.uom.name
        if obj.product and obj.product.uom:
            return obj.product.uom.name
        return ""

    def get_uom_abbreviation(self, obj):
        if obj.uom:
            return obj.uom.abbreviation
        if obj.product and obj.product.uom:
            return obj.product.uom.abbreviation
        return ""

    def validate(self, data):
        product = data.get("product")
        if product and not product.uom:
            raise serializers.ValidationError(
                f"El producto '{product.name}' no tiene una Unidad de Medida (UoM) asignada."
            )
        return data

    def get_reference_code(self, obj):
        from core.prefix_registry import EntityPrefix

        return f"{EntityPrefix.STOCK_MOVE}-{obj.id}"

    def get_reference(self, obj):
        # 1. Purchase Receipt
        if hasattr(obj, "purchase_receipt_line"):
            receipt = getattr(obj.purchase_receipt_line, "receipt", None)
            return receipt.delivery_reference if receipt else None

        # 2. Sale Delivery
        if hasattr(obj, "sale_delivery_line"):
            delivery = getattr(obj.sale_delivery_line, "delivery", None)
            if delivery:
                from core.prefix_registry import EntityPrefix

                return f"{EntityPrefix.SALE_DELIVERY}-{delivery.number}"

        return None

    def get_notes(self, obj):
        # 1. Purchase Receipt
        if hasattr(obj, "purchase_receipt_line"):
            receipt = getattr(obj.purchase_receipt_line, "receipt", None)
            return receipt.notes if receipt else None

        # 2. Sale Delivery
        if hasattr(obj, "sale_delivery_line"):
            delivery = getattr(obj.sale_delivery_line, "delivery", None)
            return delivery.notes if delivery else None

        return None


class InventoryDocumentDetailSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_code = serializers.CharField(source="product.code", read_only=True)
    product_internal_code = serializers.CharField(source="product.internal_code", read_only=True)
    uom_name = serializers.CharField(source="product.uom.name", read_only=True)
    source_location_name = serializers.CharField(source="source_location.name", read_only=True)
    destination_location_name = serializers.CharField(
        source="destination_location.name", read_only=True
    )

    # Convenience write-only: pass warehouse_id; backend infers the INTERNAL Location
    warehouse_id = serializers.IntegerField(write_only=True, required=False, allow_null=True)
    source_warehouse_id = serializers.IntegerField(write_only=True, required=False, allow_null=True)

    class Meta:
        model = InventoryDocumentDetail
        fields = [
            "id",
            "product",
            "product_name",
            "product_code",
            "product_internal_code",
            "uom_name",
            "warehouse_id",
            "source_warehouse_id",
            "source_location",
            "source_location_name",
            "destination_location",
            "destination_location_name",
            "quantity",
            "unit_cost",
        ]
        extra_kwargs = {
            "source_location": {"required": False},
            "destination_location": {"required": False},
        }


class InventoryDocumentSerializer(serializers.ModelSerializer):
    details = InventoryDocumentDetailSerializer(many=True, required=False)
    display_id = serializers.CharField(read_only=True)
    partner_name = serializers.CharField(source="partner.name", read_only=True)
    created_by_name = serializers.CharField(source="created_by.name", read_only=True)
    confirmed_by_name = serializers.CharField(source="confirmed_by.name", read_only=True)
    document_type_display = serializers.CharField(
        source="get_document_type_display", read_only=True
    )
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    # Documento fuente como DocumentRef (ADR-0086): el frontend abre su ficha (`open`, ADR-0168).
    source_document = serializers.SerializerMethodField()

    class Meta:
        model = InventoryDocument
        fields = [
            "id",
            "display_id",
            "document_type",
            "document_type_display",
            "status",
            "status_display",
            "date",
            "partner",
            "partner_name",
            "reference",
            "source_document_type",
            "source_document_id",
            "source_document",
            "notes",
            "created_by",
            "created_by_name",
            "confirmed_by",
            "confirmed_by_name",
            "created_at",
            "updated_at",
            "details",
        ]

    @cached_property
    def _source_documents(self):
        """Source documents of every document being listed, resolved together."""
        from core.documents import get_documents

        rows = self.parent.instance if self.parent is not None else [self.instance]
        return get_documents(
            (row.source_document_type, row.source_document_id)
            for row in rows
            if row.source_document_type and row.source_document_id
        )

    def get_source_document(self, obj):
        if not obj.source_document_type or not obj.source_document_id:
            return None
        from core.documents import build_ref, missing_ref

        user = getattr(self.context.get("request"), "user", None)
        source = self._source_documents.get((obj.source_document_type, obj.source_document_id))
        if source is None:
            return missing_ref(obj.source_document_type, obj.source_document_id)
        return build_ref(source, user, obj.source_document_type, navigational=True)

    def create(self, validated_data):
        from .services import InventoryService

        return InventoryService.create_document(validated_data)


class InventoryCountLineSerializer(serializers.ModelSerializer):
    difference = serializers.DecimalField(max_digits=12, decimal_places=4, read_only=True)
    has_difference = serializers.BooleanField(read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_code = serializers.CharField(source="product.code", read_only=True)
    product_internal_code = serializers.CharField(source="product.internal_code", read_only=True)
    # ADR-0221: el escaneo del conteo compara contra estos códigos sin ir al servidor.
    product_barcodes = ProductBarcodeSerializer(
        source="product.barcodes", many=True, read_only=True
    )

    class Meta:
        model = InventoryCountLine
        fields = [
            "id",
            "product",
            "product_name",
            "product_code",
            "product_internal_code",
            "product_barcodes",
            "theoretical_qty",
            "counted_qty",
            "unit_cost",
            "uom_name",
            "difference",
            "has_difference",
        ]


class InventoryCountSerializer(serializers.ModelSerializer):
    lines = InventoryCountLineSerializer(many=True, read_only=True)
    warehouse_name = serializers.CharField(source="warehouse.name", read_only=True)
    created_by_name = serializers.SerializerMethodField()
    document_id = serializers.IntegerField(source="document.id", read_only=True, default=None)
    total_products = serializers.SerializerMethodField()
    counted_products = serializers.SerializerMethodField()
    products_with_difference = serializers.SerializerMethodField()
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = InventoryCount
        fields = [
            "id",
            "warehouse",
            "warehouse_name",
            "status",
            "status_display",
            "notes",
            "created_by",
            "created_by_name",
            "applied_at",
            "document_id",
            "lines",
            "total_products",
            "counted_products",
            "products_with_difference",
        ]
        read_only_fields = ["status", "created_by", "applied_at", "document"]

    def get_created_by_name(self, obj):
        if obj.created_by:
            return obj.created_by.get_full_name() or obj.created_by.username
        return None

    def get_total_products(self, obj):
        return getattr(obj, "total_products_count", 0)

    def get_counted_products(self, obj):
        return getattr(obj, "counted_products_count", 0)

    def get_products_with_difference(self, obj):
        return sum(1 for line in obj.lines.all() if line.has_difference)


class InventoryCountAddLineSerializer(serializers.Serializer):
    product = serializers.IntegerField()


class InventoryCountRemoveLineSerializer(serializers.Serializer):
    line_id = serializers.IntegerField()


class InventoryCountCreateSerializer(serializers.Serializer):
    warehouse = serializers.IntegerField()
    notes = serializers.CharField(required=False, allow_blank=True, default="")


class BulkCloneBomSerializer(serializers.Serializer):
    variant_ids = serializers.ListField(child=serializers.IntegerField(), default=list)
    source_variant = serializers.IntegerField(default=None, allow_null=True)
    replace = serializers.BooleanField(default=False)


class CartValidationItemSerializer(serializers.Serializer):
    product_id = serializers.IntegerField()
    quantity = serializers.DecimalField(max_digits=16, decimal_places=4, min_value=0)
    uom_id = serializers.IntegerField(required=False, allow_null=True)
    with_price = serializers.BooleanField(required=False, default=False)


class CartValidationRequestSerializer(serializers.Serializer):
    items = CartValidationItemSerializer(many=True, allow_empty=True)
    draft_id = serializers.IntegerField(required=False, allow_null=True)
