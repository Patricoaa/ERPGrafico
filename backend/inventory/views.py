from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Count, DecimalField, Q, Sum, Value
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from core.api.ordering import AnnotatedOrderingFilter
from core.api.pagination import StandardResultsSetPagination
from core.edit_policy import annotate_edit_usage
from core.idempotency import idempotent_endpoint
from core.mixins import AuditHistoryMixin as AuditHistory
from core.mixins import BulkImportMixin, EditPolicyMixin, GroupedListMixin, NoDestroyModelMixin
from core.services.grouping import GroupField

from .barcodes import find_product_id_by_code
from .filters import InventoryDocumentFilter, ProductFilter, StockMoveFilter, UoMFilter
from .models import (
    InventoryCount,
    InventoryDocument,
    PricingRule,
    Product,
    ProductAttribute,
    ProductAttributeValue,
    ProductCategory,
    StockMove,
    UoM,
    UoMCategory,
    Warehouse,
)
from .pricing_inputs import prefetch_pricing_read
from .selectors import (
    ProductAttributeValueSelector,
    ProductSelector,
    StockMoveSelector,
    active_variants,
    get_product_base_queryset,
    list_products,
    requested_fields,
)
from .serializers import (
    BulkCloneBomSerializer,
    CartValidationRequestSerializer,
    InventoryCountAddLineSerializer,
    InventoryCountCreateSerializer,
    InventoryCountRemoveLineSerializer,
    InventoryCountSerializer,
    InventoryDocumentSerializer,
    PricingRuleSerializer,
    ProductAttributeSerializer,
    ProductAttributeValueSerializer,
    ProductCategorySerializer,
    ProductListSerializer,
    ProductSerializer,
    ProductSimpleSerializer,
    ProductWriteSerializer,
    StockMoveSerializer,
    UoMCategorySerializer,
    UoMSerializer,
    WarehouseSerializer,
)
from .services import (
    InventoryCountService,
    PricingService,
    ProductService,
    UoMService,
    WarehouseService,
)


def _generate_variants_response(template, selection):
    from django.core.exceptions import ValidationError

    try:
        result = ProductService.generate_variants(template, selection)
        return Response(result)
    except ValidationError as e:
        return Response(
            {"error": str(e.message if hasattr(e, "message") else e)},
            status=status.HTTP_400_BAD_REQUEST,
        )
    except Exception as e:
        return Response(
            {"error": f"Error interno: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )


def _analytics_filters(params):
    granularity = params.get("granularity", "month")
    months = int(params.get("months", "12"))
    product_id = int(params["product_id"]) if params.get("product_id") else None
    source_location_id = (
        int(params["source_location_id"]) if params.get("source_location_id") else None
    )
    destination_location_id = (
        int(params["destination_location_id"]) if params.get("destination_location_id") else None
    )
    return dict(
        granularity=granularity,
        months=months,
        product_id=product_id,
        product_name=params.get("product_name"),
        source_location_id=source_location_id,
        destination_location_id=destination_location_id,
        date_from=params.get("date_from"),
        date_to=params.get("date_to"),
    )


class ProductViewSet(
    NoDestroyModelMixin,
    EditPolicyMixin,
    BulkImportMixin,
    GroupedListMixin,
    AuditHistory,
    viewsets.ModelViewSet,
):
    queryset = Product.objects.all()
    serializer_class = ProductSerializer
    action_permissions = {
        # Read-like POSTs → view_*
        "check_availability": "inventory.view_product",
        "validate_cart": "inventory.view_product",
        "toggle_favorite": "inventory.view_product",
        # Creation → None (add_* by method is correct)
        "generate_variants": None,
        # Crea variantes y modifica las existentes
        "save_variants": ("inventory.add_product", "inventory.change_product"),
        "convert_to_variants": ("inventory.add_product", "inventory.change_product"),
        "bulk_import": None,
        # Cross-resource creation → explicit permission
        "bulk_clone_bom": "production.add_billofmaterials",
    }

    def get_serializer_class(self):
        if self.action in ["list", "by_code"]:
            return ProductListSerializer
        if self.action in ["create", "update", "partial_update"]:
            return ProductWriteSerializer
        return ProductSerializer

    def get_serializer_context(self):
        context = super().get_serializer_context()
        if self.action == "list":
            context["only_fields"] = requested_fields(self.request.query_params)
        return context

    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_class = ProductFilter
    pagination_class = StandardResultsSetPagination
    search_fields = ["name", "internal_code", "code", "barcodes__code"]
    # Server ordering of the product list (ADR-0087 lote 2): the client sends `?ordering=<key>,id`.
    # No default `ordering`: without the param the selector's order is kept.
    ordering_fields = [
        "id",
        "name",
        "internal_code",
        "code",
        "category__name",
        "product_type",
        "annotated_current_stock",
        "list_price_gross",
    ]
    # ADR-0158 §7: groups/ (the list's archive rule, `list_products`, applies to the groups too).
    group_fields = {
        "product_type": GroupField("product_type"),
        "category": GroupField("category", label="category__name"),
    }

    def get_queryset(self):
        # Archivo: en el listado, `list_products` (inventory/selectors.py) filtra
        # is_active=True por defecto y respeta ?is_active=all/false. El detalle usa
        # la base sin filtrar para permitir operar sobre productos archivados.
        user = self.request.user
        if self.kwargs.get("pk") or self.action in [
            "retrieve",
            "update",
            "partial_update",
            "destroy",
        ]:
            return annotate_edit_usage(get_product_base_queryset(user=user))
        return annotate_edit_usage(list_products(user=user, params=self.request.query_params))

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)

        objects = page if page is not None else queryset

        from .services import ProductService

        ProductService.bulk_annotate_reserved_qty(objects)
        ProductService.bulk_annotate_pricing(objects)
        # Variantes ya prefetched (sin consultas por fila): reservas en bloque para `variants_qty_available`.
        variants = [v for p in objects if p.has_variants for v in p.variants.all()]
        ProductService.bulk_annotate_reserved_qty(variants)

        serializer = self.get_serializer(objects, many=True)
        if page is not None:
            return self.get_paginated_response(serializer.data)
        return Response(serializer.data)

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        # Precio efectivo y reservas del producto y de sus variantes anidadas en bloque (sin N+1, ADR-0118).
        products = [instance, *instance.variants.all()]
        ProductService.bulk_annotate_pricing(products)
        ProductService.bulk_annotate_reserved_qty(products)
        return Response(self.get_serializer(instance).data)

    @action(detail=False, methods=["get"], url_path="by-code")
    def by_code(self, request):
        """Producto (o variante) que responde a un código escaneado exacto (ADR-0221)."""
        product_id = find_product_id_by_code(request.query_params.get("code", ""))
        if product_id is None:
            return Response({"detail": "Ningún producto tiene ese código."}, status=404)
        params = {"show_technical_variants": "true"}
        product = list_products(user=request.user, params=params).get(pk=product_id)
        ProductService.bulk_annotate_reserved_qty([product])
        ProductService.bulk_annotate_pricing([product])
        ProductService.bulk_annotate_reserved_qty(list(product.variants.all()))
        return Response(self.get_serializer(product).data)

    @action(detail=False, methods=["get"], url_path="filter-suggestions")
    def filter_suggestions(self, request):
        q = request.query_params.get("q", "").strip()
        if len(q) < 2:
            return Response([])
        return Response(ProductSelector.filter_suggestions(q))

    @action(detail=True, methods=["post"])
    def toggle_favorite(self, request, pk=None):
        product = self.get_object()
        if not request.user.is_authenticated:
            return Response(
                {"detail": "Authentication required"}, status=status.HTTP_401_UNAUTHORIZED
            )
        return Response({"is_favorite": ProductService.toggle_favorite(product, request.user)})

    def _check_archiving(self, instance, active_val):
        """Check archiving restrictions when is_active goes from True to False."""
        # Un formulario multipart envía el booleano como texto.
        archiving = active_val is False or str(active_val).lower() in ("false", "0")
        if archiving and instance.is_active is True:
            restrictions = ProductService.check_archiving_restrictions(instance)
            if restrictions:
                return Response(
                    {
                        "error": "No se puede archivar el producto debido a dependencias activas.",
                        "restrictions": restrictions,
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
        return None

    def perform_create(self, serializer):
        super().perform_create(serializer)
        prefetch_pricing_read(serializer.instance)  # la respuesta trae `pricing` sin N+1

    def perform_update(self, serializer):
        super().perform_update(serializer)
        prefetch_pricing_read(serializer.instance)

    def update(self, request, *args, **kwargs):
        instance = self.get_object()
        active_val = request.data.get("is_active")
        error_response = self._check_archiving(instance, active_val)
        if error_response:
            return error_response
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        instance = self.get_object()
        active_val = request.data.get("is_active")
        error_response = self._check_archiving(instance, active_val)
        if error_response:
            return error_response
        return super().partial_update(request, *args, **kwargs)

    @action(detail=False, methods=["get"])
    def stock_report(self, request):
        from rest_framework.exceptions import Throttled

        from core.api.throttles import HeavyReportThrottle

        if not HeavyReportThrottle().allow_request(request, self):
            raise Throttled(
                detail="Demasiadas solicitudes al reporte de stock. Intente en un momento."
            )

        from .services import build_stock_report

        return Response(build_stock_report(request.query_params))

    @action(detail=False, methods=["get"])
    def analytics(self, request):
        from .product_analytics import ProductAnalyticsService

        params = request.query_params
        return Response(
            ProductAnalyticsService.get_consolidated(
                search=params.get("search"),
                category_id=params.get("category"),
                product_type=params.get("product_type"),
                can_be_sold=params.get("can_be_sold"),
                can_be_purchased=params.get("can_be_purchased"),
                is_active=params.get("is_active"),
                has_variants=params.get("has_variants"),
                price_field=params.get("price_field", "sale"),
            )
        )

    @action(detail=True, methods=["get"])
    def capabilities(self, request, pk=None):
        """Capacidades del producto (qué tabs de análisis aplican), sin cargar los insights."""
        from .selectors import ProductSelector

        return Response(ProductSelector.get_capabilities(self.get_object()))

    @action(detail=True, methods=["get"], url_path="sales-impact")
    def sales_impact(self, request, pk=None):
        """Margen real y analítica de reglas de precio, segmentable (ADR-0145)."""
        from .sales_impact_params import SalesImpactParamsSerializer
        from .sales_impact_selector import SalesImpactSelector

        instance = self.get_object()
        params = SalesImpactParamsSerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        return Response(SalesImpactSelector.get_sales_impact(instance, params.to_params()))

    @action(detail=True, methods=["get"], url_path="pricing")
    def pricing(self, request, pk=None):
        """Precio, margen realizado y efecto de los cambios de precio en las ventas."""
        from .pricing_params import PricingParamsSerializer
        from .pricing_selector import PricingSelector

        instance = self.get_object()
        params = PricingParamsSerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        return Response(PricingSelector.get_pricing(instance, params.to_params()))

    @action(detail=True, methods=["get"], url_path="sales")
    def sales_overview(self, request, pk=None):
        """Volumen de ventas, clientes y mezcla por canal, variante y unidad."""
        from .sales_overview_params import SalesOverviewParamsSerializer
        from .sales_overview_selector import SalesOverviewSelector

        instance = self.get_object()
        params = SalesOverviewParamsSerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        return Response(SalesOverviewSelector.get_overview(instance, params.to_params()))

    @action(detail=True, methods=["get"], url_path="costs")
    def costs(self, request, pk=None):
        """Costo del producto según su modo: comprado, fabricado con o sin stock, sin BOM o solo stock."""
        from .costs_params import CostsParamsSerializer
        from .costs_selector import CostsSelector

        instance = self.get_object()
        params = CostsParamsSerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        return Response(CostsSelector.get_costs(instance, params.to_params()))

    @action(detail=True, methods=["get"], url_path="procurement")
    def procurement(self, request, pk=None):
        """Cobertura, compras, proveedores y pendiente de recibir del producto."""
        from .procurement_params import ProcurementParamsSerializer
        from .procurement_selector import ProcurementSelector

        instance = self.get_object()
        params = ProcurementParamsSerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        return Response(ProcurementSelector.get_procurement(instance, params.to_params()))

    @action(detail=True, methods=["get"], url_path="stock-analysis")
    def stock_analysis(self, request, pk=None):
        """Existencia, comprometido, rotación, flujos, ajustes, bodegas y variantes del producto."""
        from .stock_analysis_params import StockAnalysisParamsSerializer
        from .stock_analysis_selector import StockAnalysisSelector

        instance = self.get_object()
        params = StockAnalysisParamsSerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        return Response(StockAnalysisSelector.get_analysis(instance, params.to_params()))

    @action(detail=True, methods=["get"], url_path="production-analysis")
    def production_analysis(self, request, pk=None):
        """Producción del producto como fabricado (OT, rectificación, insumos) y como insumo (consumo, uso en BOM)."""
        from .production_analysis_params import ProductionAnalysisParamsSerializer
        from .production_analysis_selector import ProductionAnalysisSelector

        instance = self.get_object()
        params = ProductionAnalysisParamsSerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        return Response(ProductionAnalysisSelector.get_analysis(instance, params.to_params()))

    @action(detail=True, methods=["get"], url_path="subscription-analysis")
    def subscription_analysis(self, request, pk=None):
        """Costo recurrente, pagos del período, subidas de precio y vencimientos de una suscripción."""
        from .subscription_analysis_params import SubscriptionAnalysisParamsSerializer
        from .subscription_analysis_selector import SubscriptionAnalysisSelector

        instance = self.get_object()
        params = SubscriptionAnalysisParamsSerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        return Response(SubscriptionAnalysisSelector.get_analysis(instance, params.to_params()))

    @action(detail=True, methods=["post"])
    def generate_variants(self, request, pk=None):
        template = self.get_object()
        selection = request.data.get("selection", [])  # List of {attribute: id, values: [ids]}

        if not template.has_variants:
            return Response(
                {"error": "El producto no tiene activada la opción de variantes."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return _generate_variants_response(template, selection)

    @action(detail=True, methods=["post"], url_path="save-variants")
    def save_variants(self, request, pk=None):
        """Crea, corrige y restaura variantes desde la lista revisada (ADR-0239)."""
        try:
            rows = request.data.get("variants")
            return Response(ProductService.save_variants(self.get_object(), rows))
        except DjangoValidationError as exc:
            detail = exc.message_dict if hasattr(exc, "error_dict") else {"error": exc.messages[0]}
            return Response(detail, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=["post"], url_path="convert-to-variants")
    @idempotent_endpoint(scope="inventory.product.convert_to_variants")
    def convert_to_variants(self, request, pk=None):
        """El producto pasa a ser la primera variante de una plantilla nueva (ADR-0241)."""
        from .variant_conversion import convert_to_variants

        try:
            result = convert_to_variants(
                self.get_object(),
                request.data.get("variants"),
                template_name=request.data.get("template_name"),
            )
        except DjangoValidationError as exc:
            detail = exc.message_dict if hasattr(exc, "error_dict") else {"error": exc.messages[0]}
            return Response(detail, status=status.HTTP_400_BAD_REQUEST)
        return Response(result, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="bulk-clone-bom")
    @idempotent_endpoint(scope="inventory.product.bulk_clone_bom")
    def bulk_clone_bom(self, request, pk=None):
        params = BulkCloneBomSerializer(data=request.data)
        params.is_valid(raise_exception=True)
        data = params.validated_data
        # Reemplazar deja no vigente una LdM existente: eso es modificarla.
        if data["replace"] and not request.user.has_perm("production.change_billofmaterials"):
            raise PermissionDenied("No tiene permiso para reemplazar LdM existentes.")
        try:
            result = ProductService.bulk_clone_bom(
                self.get_object(),
                data["variant_ids"],
                source_id=data["source_variant"],
                replace=data["replace"],
            )
        except DjangoValidationError as exc:
            return Response({"error": exc.messages[0]}, status=status.HTTP_400_BAD_REQUEST)
        return Response(result)

    @action(detail=True, methods=["get"])
    def variants(self, request, pk=None):
        template = self.get_object()
        serializer = ProductSimpleSerializer(
            active_variants(template), many=True, context={"request": request}
        )
        return Response(serializer.data)

    @action(detail=True, methods=["get"])
    def effective_price(self, request, pk=None):
        product = self.get_object()
        quantity = request.query_params.get("quantity", 1)
        uom_id = request.query_params.get("uom_id")
        try:
            data = PricingService.get_effective_price(product, quantity, uom_id)
        except PricingService.NoBasePrice:
            return Response(
                {"error": "El producto no tiene precio base configurado."},
                status=status.HTTP_409_CONFLICT,
            )
        return Response(data)

    @action(detail=False, methods=["post"])
    def check_availability(self, request):
        """
        Validates stock availability for multiple product lines.
        Checks both storable products and manufacturable products (including components).
        """
        lines = request.data.get("lines", [])
        if not lines:
            return Response({"error": "No lines provided"}, status=status.HTTP_400_BAD_REQUEST)

        result = ProductService.check_availability(lines)
        return Response(result)

    @action(detail=False, methods=["post"], url_path="validate-cart")
    def validate_cart(self, request):
        """Stock del carrito completo del POS: consumo agregado y faltantes (ADR-0237, fase 2)."""
        serializer = CartValidationRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        return Response(ProductService.validate_cart(data["items"], data.get("draft_id")))


class ProductAttributeViewSet(NoDestroyModelMixin, viewsets.ModelViewSet, AuditHistory):
    queryset = ProductAttribute.objects.all()
    serializer_class = ProductAttributeSerializer
    pagination_class = None  # Master data
    filter_backends = [filters.SearchFilter]
    search_fields = ["name"]

    def get_queryset(self):
        if self.action == "list":
            is_active = self.request.query_params.get("is_active")
            if is_active == "all":
                return ProductAttribute.objects.all()
            elif is_active == "false":
                return ProductAttribute.objects.filter(is_active=False)
            return ProductAttribute.objects.filter(is_active=True)
        return super().get_queryset()


class ProductAttributeValueViewSet(NoDestroyModelMixin, viewsets.ModelViewSet, AuditHistory):
    queryset = ProductAttributeValue.objects.select_related("attribute").all()
    serializer_class = ProductAttributeValueSerializer
    pagination_class = None  # Master data
    filterset_fields = ["attribute"]

    @action(detail=False, methods=["get"], url_path="filter-suggestions")
    def filter_suggestions(self, request):
        q = request.query_params.get("q", "").strip()
        if len(q) < 2:
            return Response([])
        return Response(ProductAttributeValueSelector.filter_suggestions(q))


class CategoryViewSet(NoDestroyModelMixin, viewsets.ModelViewSet, AuditHistory):
    queryset = ProductCategory.objects.all()
    serializer_class = ProductCategorySerializer
    pagination_class = None  # Master data

    def get_queryset(self):
        queryset = ProductCategory.objects.annotate(
            product_count=Count("products", filter=Q(products__is_active=True), distinct=True),
        )
        if self.action == "list":
            is_active = self.request.query_params.get("is_active")
            if is_active == "all":
                return queryset
            elif is_active == "false":
                return queryset.filter(is_active=False)
            return queryset.filter(is_active=True)
        return queryset


class WarehouseViewSet(NoDestroyModelMixin, viewsets.ModelViewSet, AuditHistory):
    queryset = Warehouse.objects.all()
    serializer_class = WarehouseSerializer
    pagination_class = None  # Master data

    @transaction.atomic
    def perform_create(self, serializer):
        super().perform_create(serializer)
        WarehouseService.ensure_internal_location(serializer.instance)

    def get_queryset(self):
        queryset = Warehouse.objects.annotate(
            stocked_product_count=Count("stocks", filter=Q(stocks__quantity__gt=0), distinct=True),
            stock_units=Coalesce(
                Sum("stocks__quantity"),
                Value(0),
                output_field=DecimalField(max_digits=14, decimal_places=4),
            ),
        )
        if self.action == "list":
            is_active = self.request.query_params.get("is_active")
            if is_active == "all":
                return queryset
            elif is_active == "false":
                return queryset.filter(is_active=False)
            return queryset.filter(is_active=True)
        return queryset


class UoMViewSet(NoDestroyModelMixin, EditPolicyMixin, viewsets.ModelViewSet, AuditHistory):
    queryset = UoM.objects.select_related("category").all()
    serializer_class = UoMSerializer
    pagination_class = None  # Master data
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_class = UoMFilter
    search_fields = ["name", "abbreviation"]

    def get_queryset(self):
        queryset = annotate_edit_usage(super().get_queryset())
        if self.action == "list":
            # Default to active only; allow ?is_active=all or ?is_active=false
            is_active = self.request.query_params.get("is_active")
            if is_active == "all":
                return queryset
            elif is_active == "false":
                return queryset.filter(is_active=False)
            return queryset.filter(is_active=True)
        return queryset

    @action(detail=False, methods=["get"])
    def allowed(self, request):
        """
        Returns allowed UoMs for a specific product and context.
        Query params: product_id (required), context (optional, default 'sale')
        """
        product_id = request.query_params.get("product_id")
        context = request.query_params.get("context", "sale")

        if not product_id:
            return Response({"error": "product_id is required"}, status=status.HTTP_400_BAD_REQUEST)

        product = get_object_or_404(Product, id=product_id)

        try:
            queryset = UoMService.get_allowed_uoms_for_context(product, context)
            serializer = self.get_serializer(queryset, many=True)
            return Response(serializer.data)
        except ValueError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


class UoMCategoryViewSet(NoDestroyModelMixin, viewsets.ModelViewSet, AuditHistory):
    queryset = UoMCategory.objects.all()
    serializer_class = UoMCategorySerializer
    pagination_class = None  # Master data

    def get_queryset(self):
        if self.action == "list":
            is_active = self.request.query_params.get("is_active")
            if is_active == "all":
                return UoMCategory.objects.all()
            elif is_active == "false":
                return UoMCategory.objects.filter(is_active=False)
            return UoMCategory.objects.filter(is_active=True)
        return super().get_queryset()


class StockMoveViewSet(GroupedListMixin, viewsets.ReadOnlyModelViewSet, AuditHistory):
    def get_queryset(self):
        return (
            StockMove.objects.select_related(
                "product",
                "product__uom",
                "product__category",
                "uom",
                "source_location",
                "destination_location",
                "journal_entry",
            )
            .prefetch_related(
                "purchase_receipt_line__receipt__purchase_order__invoices",
                "sale_delivery_line__delivery__sale_order__invoices",
            )
            .all()
        )

    serializer_class = StockMoveSerializer
    pagination_class = StandardResultsSetPagination
    filter_backends = [DjangoFilterBackend]
    filterset_class = StockMoveFilter
    # ADR-0158 §7: groups/ (newest day first, like the list).
    group_fields = {
        "date": GroupField("date", param=("date_from", "date_to")),
        "product": GroupField("product", label="product__name", param="product_id"),
    }
    group_ordering = ["-date"]

    @action(detail=False, methods=["get"], url_path="stock-level")
    def stock_level(self, request):
        product_id = request.query_params.get("product_id")
        warehouse_id = request.query_params.get("warehouse_id")
        if not product_id or not warehouse_id:
            return Response(
                {"detail": "product_id and warehouse_id are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(
            {"stock_level": StockMoveSelector.stock_level(int(product_id), int(warehouse_id))}
        )

    @action(detail=False, methods=["get"])
    def analytics(self, request):
        from .analytics import StockMoveAnalyticsService

        params = request.query_params
        return Response(StockMoveAnalyticsService.get_consolidated(**_analytics_filters(params)))


class PricingRuleViewSet(NoDestroyModelMixin, AuditHistory, viewsets.ModelViewSet):
    queryset = PricingRule.objects.select_related("product", "category", "uom").prefetch_related(
        "variants"
    )
    serializer_class = PricingRuleSerializer
    pagination_class = None  # Master data
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["product", "category", "active"]
    search_fields = ["name"]


class InventoryDocumentViewSet(GroupedListMixin, viewsets.ModelViewSet, AuditHistory):
    action_permissions = {
        "confirm": "inventory.confirm_inventorydocument",
        "annul": "inventory.annul_inventorydocument",
    }
    queryset = (
        InventoryDocument.objects.select_related("partner", "created_by", "confirmed_by")
        .prefetch_related(
            "details",
            "details__product",
            "details__product__uom",
            "details__source_location",
            "details__destination_location",
        )
        .all()
    )
    serializer_class = InventoryDocumentSerializer
    pagination_class = StandardResultsSetPagination
    filter_backends = [DjangoFilterBackend, AnnotatedOrderingFilter]
    ordering_fields = ["id", "date", "document_type", "status"]
    # The list's date filter sends date_from / date_to (they were ignored with filterset_fields).
    filterset_class = InventoryDocumentFilter
    # ADR-0158 §7: groups/ (newest day first).
    group_fields = {
        "date": GroupField("date", param=("date_from", "date_to")),
        "document_type": GroupField("document_type"),
        "status": GroupField("status"),
    }
    group_ordering = ["-date"]

    @action(detail=True, methods=["post"])
    def confirm(self, request, pk=None):
        from django.core.exceptions import ValidationError

        from .services import InventoryService

        doc = self.get_object()
        try:
            doc, _ = InventoryService.confirmar_documento(doc)
            return Response(self.get_serializer(doc).data)
        except ValidationError as e:
            return Response(
                {"error": str(e.message if hasattr(e, "message") else e)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=["post"])
    def annul(self, request, pk=None):
        from django.core.exceptions import ValidationError

        from .services import InventoryService

        doc = self.get_object()
        try:
            doc = InventoryService.anular_documento(doc)
            return Response(self.get_serializer(doc).data)
        except ValidationError as e:
            return Response(
                {"error": str(e.message if hasattr(e, "message") else e)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


class InventoryCountViewSet(viewsets.ModelViewSet):
    action_permissions = {
        "apply": "inventory.post_inventorycount",
        # Edit via POST → change_*
        "save_lines": "inventory.change_inventorycount",
        "add_line": "inventory.change_inventorycount",
        "add_storables": "inventory.change_inventorycount",
        "remove_line": "inventory.change_inventorycount",
    }
    queryset = (
        InventoryCount.objects.select_related("warehouse", "created_by", "document")
        .prefetch_related("lines", "lines__product", "lines__product__barcodes")
        .annotate(
            total_products_count=Count("lines"),
            counted_products_count=Count("lines", filter=Q(lines__counted_qty__isnull=False)),
        )
        .order_by("-id")
    )
    serializer_class = InventoryCountSerializer
    pagination_class = StandardResultsSetPagination
    filter_backends = [DjangoFilterBackend, AnnotatedOrderingFilter]
    ordering_fields = ["id", "warehouse__name", "status"]
    filterset_fields = ["status", "warehouse"]

    def create(self, request):
        s = InventoryCountCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        count = InventoryCountService.create_count(
            warehouse_id=s.validated_data["warehouse"],
            user=request.user,
            notes=s.validated_data.get("notes", ""),
        )
        return Response(self.get_serializer(count).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def save_lines(self, request, pk=None):
        from .services import InventoryCountService

        InventoryCountService.save_lines(count_id=pk, updates=request.data.get("lines", []))
        # Se relee con el queryset de la vista: totales anotados y códigos precargados.
        return Response(self.get_serializer(self.get_object()).data)

    @action(detail=True, methods=["post"])
    def add_line(self, request, pk=None):
        from .services import InventoryCountService

        s = InventoryCountAddLineSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        InventoryCountService.add_line(
            count_id=self.get_object().id, product_id=s.validated_data["product"]
        )
        return Response(self.get_serializer(self.get_object()).data)

    @action(detail=True, methods=["post"])
    def add_storables(self, request, pk=None):
        from .services import InventoryCountService

        InventoryCountService.add_storable_lines(count_id=self.get_object().id)
        return Response(self.get_serializer(self.get_object()).data)

    @action(detail=True, methods=["post"])
    def remove_line(self, request, pk=None):
        from .services import InventoryCountService

        s = InventoryCountRemoveLineSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        InventoryCountService.remove_line(
            count_id=self.get_object().id, line_id=s.validated_data["line_id"]
        )
        return Response(self.get_serializer(self.get_object()).data)

    @action(detail=True, methods=["post"])
    def apply(self, request, pk=None):
        from .services import InventoryCountService

        InventoryCountService.apply_count(count_id=pk, user=request.user)
        count = self.get_object()
        return Response(self.get_serializer(count).data)
