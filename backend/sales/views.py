import django_filters
from django.core.exceptions import ValidationError
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from core.api.pagination import StandardResultsSetPagination
from core.api.permissions import StandardizedModelPermissions
from core.api.search import DistinctSearchFilter
from core.cache import load_singleton
from core.idempotency import idempotent_endpoint
from core.mixins import (
    AuditHistoryMixin,
    EditPolicyMixin,
    FacetedListMixin,
    GroupedListMixin,
    NoDestroyModelMixin,
    UnionListViewSet,
)
from core.services.facets import FacetField
from core.services.grouping import GroupField
from core.services.union_list import UnionSource

from .filters import SaleDeliveryFilter, SaleReturnFilter
from .models import SaleOrder, SaleReturn, SalesSettings
from .selectors import SaleDeliverySelector, SaleOrderSelector
from .serializers import (
    CreateSaleOrderSerializer,
    SaleDeliverySerializer,
    SaleOrderSerializer,
    SaleReturnSerializer,
    SalesSettingsSerializer,
    SaleTrackingEventSerializer,
)
from .services import SalesService


class SalesSettingsViewSet(viewsets.ModelViewSet, AuditHistoryMixin):
    queryset = SalesSettings.objects.all()
    serializer_class = SalesSettingsSerializer
    action_permissions = {
        # current: explicit per-verb — view_* (read) / change_* (manage, via OVERRIDES ADR-0116)
        "current": None,
    }

    def get_permissions(self):
        if self.action == "current":
            from core.api.permissions import require_perms

            verb = "view" if self.request.method in ("GET", "HEAD", "OPTIONS") else "change"
            return [require_perms(f"sales.{verb}_salessettings")()]
        return super().get_permissions()

    @action(detail=False, methods=["get", "put", "patch"])
    def current(self, request):
        obj = load_singleton(SalesSettings)
        from .services import SalesSettingsService

        data = SalesSettingsService.get_or_update_current_settings(
            obj, request.data, request.method, self.get_serializer
        )
        return Response(data)


class _CharInFilter(django_filters.BaseInFilter, django_filters.CharFilter):
    """CSV-capable filter: accepts ?param=A,B and applies field__in=[A, B] (issue #223)."""


class SaleOrderFilterSet(django_filters.FilterSet):
    customer_name = django_filters.CharFilter(field_name="customer__name", lookup_expr="icontains")
    date_after = django_filters.DateFilter(field_name="date", lookup_expr="gte")
    date_before = django_filters.DateFilter(field_name="date", lookup_expr="lte")
    total_min = django_filters.NumberFilter(field_name="total", lookup_expr="gte")
    total_max = django_filters.NumberFilter(field_name="total", lookup_expr="lte")
    number = django_filters.CharFilter(field_name="number", lookup_expr="icontains")
    product_name = django_filters.CharFilter(method="filter_product_name")
    delivery_status = _CharInFilter(field_name="delivery_status", lookup_expr="in")
    origin_status = django_filters.CharFilter(method="filter_origin_status")
    billing_status = django_filters.CharFilter(method="filter_billing_status")
    payment_status = django_filters.CharFilter(method="filter_payment_status")
    production_status = django_filters.CharFilter(method="filter_production_status")
    pos_session = django_filters.NumberFilter(field_name="pos_session_id")
    # Rows of one group (ADR-0158 §7, `groups/` returns these params).
    date = django_filters.DateFilter(field_name="date")
    customer = django_filters.NumberFilter(field_name="customer_id")
    status = django_filters.CharFilter(field_name="status")
    channel = django_filters.CharFilter(field_name="channel")

    class Meta:
        model = SaleOrder
        fields = [
            "customer_name",
            "date_after",
            "date_before",
            "total_min",
            "total_max",
            "number",
            "product_name",
            "delivery_status",
            "origin_status",
            "billing_status",
            "payment_status",
            "production_status",
            "pos_session",
            "date",
            "customer",
            "status",
            "channel",
        ]

    def filter_product_name(self, queryset, name, value):
        return queryset.filter(lines__product__name__icontains=value).distinct()

    def filter_origin_status(self, queryset, name, value):
        values = {v.strip() for v in value.split(",") if v.strip()} if value else set()
        if not values:
            return queryset
        result = queryset.none()
        # ADR-0120: domain values (DRAFT/ACTIVE/CANCELLED); legacy tone-tokens kept for compat
        if "ACTIVE" in values or "success" in values:
            result = result | queryset.exclude(status__in=["DRAFT", "CANCELLED"])
        if "DRAFT" in values or "neutral" in values:
            result = result | queryset.filter(status="DRAFT")
        if "CANCELLED" in values or "destructive" in values:
            result = result | queryset.filter(status="CANCELLED")
        return result.distinct()

    def filter_billing_status(self, queryset, name, value):
        values = value.split(",") if value else []
        invoiced = (
            queryset.filter(
                invoices__status="POSTED",
            )
            .exclude(invoices__number="")
            .distinct()
        )
        not_invoiced = queryset.exclude(id__in=invoiced.values("id")).distinct()

        # ADR-0120: domain values (INVOICED/PENDING); legacy tone-tokens kept for compat
        if ("INVOICED" in values or "success" in values) and not any(
            v in values for v in ("PENDING", "pending")
        ):
            return invoiced
        if ("PENDING" in values or "pending" in values) and not any(
            v in values for v in ("INVOICED", "success")
        ):
            return not_invoiced
        return queryset

    def filter_payment_status(self, queryset, name, value):
        # ADR-0084: el pago es un eje derivado del saldo, no un estado de la OV
        from core.payment_status import filter_by_payment_status

        values = [v.strip() for v in value.split(",") if v.strip()] if value else []
        if not values:
            return queryset
        base = queryset.exclude(status="CANCELLED")
        if len(values) == 1:
            return filter_by_payment_status(base, values[0])
        result = base.none()
        for v in values:
            result = result | filter_by_payment_status(base, v)
        return result.distinct()

    def filter_production_status(self, queryset, name, value):
        values = {v.strip() for v in value.split(",") if v.strip()} if value else set()
        if not values:
            return queryset
        result = queryset.none()
        if "none" in values:
            result = result | queryset.filter(work_orders__isnull=True)
        if "in_progress" in values:
            result = result | queryset.filter(work_orders__status__in=["DRAFT", "IN_PROGRESS"])
        if "finished" in values:
            result = result | (
                queryset.exclude(work_orders__isnull=True).exclude(
                    work_orders__status__in=["DRAFT", "IN_PROGRESS"]
                )
            )
        return result.distinct()


class SaleOrderViewSet(
    NoDestroyModelMixin,
    EditPolicyMixin,
    GroupedListMixin,
    FacetedListMixin,
    viewsets.ModelViewSet,
    AuditHistoryMixin,
):
    pagination_class = StandardResultsSetPagination

    def get_queryset(self):
        if self.action in {"list", "retrieve"}:
            return SaleOrderSelector.get_read_queryset()
        return SaleOrderSelector.get_base_queryset()

    def list(self, request, *args, **kwargs):
        page = self.paginate_queryset(self.filter_queryset(self.get_queryset()))
        SaleOrderSelector.preload_reserved_stock(page)
        SaleOrderSelector.preload_invoices(page)
        return self.get_paginated_response(self.get_serializer(page, many=True).data)

    def retrieve(self, request, *args, **kwargs):
        order = self.get_object()
        SaleOrderSelector.preload_reserved_stock([order])
        return Response(self.get_serializer(order).data)

    permission_classes = [StandardizedModelPermissions]
    filter_backends = [DjangoFilterBackend, DistinctSearchFilter, filters.OrderingFilter]
    filterset_class = SaleOrderFilterSet
    search_fields = ["customer__name", "customer__tax_id", "number", "lines__product__name"]
    action_permissions = {
        "confirm": "sales.confirm_saleorder",
        "cancel": "sales.cancel_saleorder",
        "annul": "sales.annul_saleorder",
        "write_off": "sales.write_off_saleorder",
        "dispatch_order": "sales.dispatch_saleorder",
        "partial_dispatch": "sales.dispatch_saleorder",
        "register_merchandise_return": "sales.add_salereturn",
        "register_note": "billing.add_invoice",
        # Read-like POST → view_* (commenting reads the document)
        "comments": "sales.view_saleorder",
        "tracking": "sales.view_saleorder",
    }
    # Server ordering of the list (ADR-0087 lote 2b): `?ordering=<key>,id`. Without it, the
    # selector's "-date,-id" order is kept.
    ordering_fields = ["id", "number", "date", "customer__name", "total"]
    # Server grouping (ADR-0158 §7): `groups/?group_by=<name>`.
    group_fields = {
        "date": GroupField("date"),
        "customer": GroupField("customer", label="customer__name"),
        "status": GroupField("status"),
        "channel": GroupField("channel"),
    }
    group_aggregates = {"total": "total"}
    # ADR-0158 §8: facets/ for the filters with `counts: true`. Origin, billing and production are
    # FilterSet methods: one count per option. Payment is evaluated in Python over the whole list, so
    # it has no counts.
    facet_fields = {
        "origin_status": FacetField(values=("DRAFT", "ACTIVE", "CANCELLED")),
        "delivery_status": FacetField(field="delivery_status"),
        "production_status": FacetField(values=("none", "in_progress", "finished")),
        "billing_status": FacetField(values=("INVOICED", "PENDING")),
    }

    @action(detail=False, methods=["get"], url_path="analytics")
    def analytics(self, request):
        """Figures over the whole filtered list (same filters and search as the list endpoint)."""
        from .analytics import SaleOrderAnalyticsService

        queryset = self.filter_queryset(SaleOrderSelector.get_analytics_queryset()).order_by()
        granularity = request.query_params.get("granularity", "month")
        return Response(SaleOrderAnalyticsService.compute(queryset, granularity=granularity))

    def get_serializer_class(self):
        if self.action == "create":
            return CreateSaleOrderSerializer
        if self.action in ["update", "partial_update"]:
            return CreateSaleOrderSerializer
        return SaleOrderSerializer

    @idempotent_endpoint(scope="sales.order.create")
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        from django.core.exceptions import ValidationError

        try:
            actor = SalesService.checkout_actor_from_request(request)
            order = SalesService.create_sale_order_from_pos(
                actor=actor, data=request.data, files=request.FILES, serializer=serializer
            )
            return Response(SaleOrderSerializer(order).data, status=status.HTTP_201_CREATED)
        except ValidationError as e:
            msg = e.messages[0] if hasattr(e, "messages") and e.messages else str(e)
            return Response({"error": msg}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=["get"])
    def tracking(self, request, pk=None):
        """Quién tocó cada paso de la venta (spec 2026-11-10 §5.6)."""
        events = SaleOrderSelector.get_tracking_events(self.get_object())
        return Response(SaleTrackingEventSerializer(events, many=True).data)

    @action(detail=True, methods=["get"])
    def cancel_impact(self, request, pk=None):
        """Preview what will happen when cancelling this order."""
        from .selectors import SaleOrderSelector

        order = self.get_object()
        impact = SaleOrderSelector.get_cancel_impact(order)
        return Response(impact)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        """Cancel a sale order (soft if DRAFT, full annul if CONFIRMED)."""
        order = self.get_object()
        reason = request.data.get("reason", "")
        try:
            order = SalesService.cancel_sale_order(order, user=request.user, reason=reason)
            return Response(SaleOrderSerializer(order).data)
        except ValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @idempotent_endpoint(scope="sales.order.confirm")
    @action(detail=True, methods=["post"])
    def confirm(self, request, pk=None):
        order = self.get_object()
        try:
            SalesService.confirm_sale(order)
            return Response(SaleOrderSerializer(order).data)
        except ValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @idempotent_endpoint(scope="sales.order.dispatch")
    @action(detail=True, methods=["post"], url_path="dispatch")
    def dispatch_order(self, request, pk=None):
        order = self.get_object()
        try:
            delivery = SalesService.dispatch_order_by_id(
                order=order,
                warehouse_id=request.data.get("warehouse_id"),
                delivery_date=request.data.get("delivery_date"),
            )
            return Response(SaleDeliverySerializer(delivery).data, status=status.HTTP_201_CREATED)
        except ValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=True, methods=["post"])
    def partial_dispatch(self, request, pk=None):
        order = self.get_object()
        try:
            delivery = SalesService.partial_dispatch_from_request(order, request.data)
            return Response(SaleDeliverySerializer(delivery).data, status=status.HTTP_201_CREATED)
        except ValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=True, methods=["get"])
    def deliveries(self, request, pk=None):
        """List all deliveries for this order"""
        order = self.get_object()
        deliveries = order.deliveries.all()
        return Response(SaleDeliverySerializer(deliveries, many=True).data)

    @action(detail=True, methods=["post"])
    def register_note(self, request, pk=None):
        order = self.get_object()
        try:
            invoice = SalesService.register_note_from_request(request, order)
            from billing.serializers import InvoiceSerializer

            return Response(InvoiceSerializer(invoice).data, status=status.HTTP_201_CREATED)
        except ValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            import traceback

            traceback.print_exc()
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=True, methods=["post"])
    def register_merchandise_return(self, request, pk=None):
        order = self.get_object()
        try:
            from sales.return_services import SalesReturnService

            return_delivery = SalesReturnService.register_merchandise_return_from_request(
                request, order
            )
            return Response(
                {
                    "message": "Devolución registrada exitosamente",
                    "return_delivery_id": return_delivery.id,
                    "return_delivery": SaleReturnSerializer(return_delivery).data,
                },
                status=status.HTTP_201_CREATED,
            )
        except ValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=False, methods=["get"], url_path="filter-suggestions")
    def filter_suggestions(self, request):
        q = request.query_params.get("q", "").strip()
        if len(q) < 2:
            return Response([])
        return Response(SaleOrderSelector.get_customer_name_suggestions(q))

    @action(detail=False, methods=["get"])
    def credit_history(self, request):
        history = SaleOrderSelector.get_credit_history_queryset()
        page = self.paginate_queryset(history)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)

        serializer = self.get_serializer(history[:100], many=True)
        return Response(serializer.data)

    @action(detail=True, methods=["post"])
    def annul(self, request, pk=None):
        order = self.get_object()
        force = request.data.get("force", False)
        reason = request.data.get("reason", "")
        try:
            from core.services.document import DocumentRegistry

            DocumentRegistry.for_instance(order).cancel(
                order,
                user=request.user,
                reason=reason,
                force=force,
            )
            return Response(SaleOrderSerializer(order).data)
        except ValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=True, methods=["post"])
    def write_off(self, request, pk=None):
        """Castigate the debt of this specific Sale Order."""
        order = self.get_object()
        from django.core.exceptions import ValidationError

        try:
            entry, balance = SalesService.write_off(order)
            return Response(
                {
                    "message": f"Documento {order.number} castigado.",
                    "journal_entry": entry.display_id,
                    "amount": str(balance),
                }
            )
        except ValidationError as e:
            msg = e.messages[0] if hasattr(e, "messages") and e.messages else str(e)
            return Response({"error": msg}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response(
                {"error": f"Error interno: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

    @action(detail=True, methods=["get", "post"], url_path="comments")
    def comments(self, request, pk=None):
        from workflow.serializers import CommentSerializer

        from .services import SaleOrderService

        order = self.get_object()
        if request.method == "GET":
            qs = SaleOrderService.get_comments_queryset(order)
            return Response(CommentSerializer(qs, many=True).data)
        try:
            comment = SaleOrderService.add_comment_from_request(order, request)
            return Response(CommentSerializer(comment).data, status=status.HTTP_201_CREATED)
        except ValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


class SaleDeliveryViewSet(
    NoDestroyModelMixin,
    EditPolicyMixin,
    GroupedListMixin,
    FacetedListMixin,
    viewsets.ModelViewSet,
    AuditHistoryMixin,
):
    pagination_class = StandardResultsSetPagination
    serializer_class = SaleDeliverySerializer
    # ADR-0090: la lista de entregas es una vista documental propia (orden por columna).
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_class = SaleDeliveryFilter
    search_fields = [
        "number",
        "sale_order__customer__name",
        "sale_order__number",
    ]
    ordering_fields = [
        "number",
        "delivery_date",
        "total_cost",
        "status",
        "sale_order__customer__name",
    ]
    ordering = ["-delivery_date", "-id"]
    # ADR-0158 §7: groups/ for the server grouping (each group lists its rows with existing filters).
    group_fields = {
        "date": GroupField("delivery_date", param=("date_after", "date_before")),
        "customer": GroupField(
            "sale_order__customer", label="sale_order__customer__name", param="customer_id"
        ),
        "status": GroupField("status"),
    }
    group_aggregates = {"cost": "total_cost"}
    # ADR-0158 §8: counts per status option and per view (facets/).
    facet_fields = {"status": FacetField(field="status")}
    action_permissions = {
        "annul": "sales.annul_saledelivery",
    }

    def get_queryset(self):
        return SaleDeliverySelector.get_base_queryset()

    @action(detail=True, methods=["post"])
    def annul(self, request, pk=None):
        delivery = self.get_object()
        reason = request.data.get("reason", "")
        try:
            delivery = SalesService.annul_delivery(delivery, user=request.user, reason=reason)
            return Response(SaleDeliverySerializer(delivery).data)
        except ValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class SaleReturnViewSet(
    NoDestroyModelMixin,
    EditPolicyMixin,
    GroupedListMixin,
    FacetedListMixin,
    viewsets.ModelViewSet,
    AuditHistoryMixin,
):
    pagination_class = StandardResultsSetPagination
    queryset = (
        SaleReturn.objects.select_related("sale_order__customer", "warehouse")
        .prefetch_related("lines__product", "lines__uom")
        .all()
    )
    serializer_class = SaleReturnSerializer
    # ADR-0090: la lista de devoluciones es una vista documental propia (filtros + orden).
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_class = SaleReturnFilter
    search_fields = ["number", "sale_order__customer__name", "sale_order__number"]
    ordering_fields = ["number", "date", "total_cost", "status", "sale_order__customer__name"]
    ordering = ["-date", "-id"]
    # ADR-0158 §7: groups/ for the server grouping (each group lists its rows with existing filters).
    group_fields = {
        "date": GroupField("date", param=("date_after", "date_before")),
        "customer": GroupField(
            "sale_order__customer", label="sale_order__customer__name", param="customer_id"
        ),
        "status": GroupField("status"),
    }
    group_aggregates = {"cost": "total_cost"}
    # ADR-0158 §8: counts per status option and per view (facets/).
    facet_fields = {"status": FacetField(field="status")}
    action_permissions = {
        "annul": "sales.annul_salereturn",
    }

    @action(detail=True, methods=["post"])
    def annul(self, request, pk=None):
        doc = self.get_object()
        try:
            from sales.return_services import ReturnService

            ReturnService.annul_return(doc.id)
            return Response(SaleReturnSerializer(doc).data)
        except ValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            import traceback

            traceback.print_exc()
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class SaleFulfillmentViewSet(UnionListViewSet):
    """Despachos + devoluciones de venta in one list (ADR-0090, ADR-0158 §7): server pagination,
    order and grouping over both, each filtered and serialized by its own list."""

    union_sources = [
        UnionSource(
            "DELIVERY",
            "Despacho",
            SaleDeliveryViewSet,
            {
                "date": "delivery_date",
                "number": "number",
                "party": "sale_order__customer__name",
                "cost": "total_cost",
            },
        ),
        UnionSource(
            "RETURN",
            "Devolución",
            SaleReturnViewSet,
            {
                "date": "date",
                "number": "number",
                "party": "sale_order__customer__name",
                "cost": "total_cost",
            },
        ),
    ]
    union_ordering = {
        "date": "u_date",
        "number": "u_number",
        "sale_order__customer__name": "u_party",
        "total_cost": "u_cost",
    }
    union_aggregate = "cost"
