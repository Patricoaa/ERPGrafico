from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from rest_framework import exceptions, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.api.pagination import StandardResultsSetPagination
from core.idempotency import idempotent_endpoint
from core.mixins import AuditHistoryMixin, EditPolicyMixin

from .models import AccountingPeriod, F29Declaration, F29Payment, TaxPeriod
from .selectors import ClosingOverviewSelector
from .serializers import (
    AccountingPeriodSerializer,
    ClosingOverviewMonthSerializer,
    ClosingOverviewQuerySerializer,
    F29CalculationRequestSerializer,
    F29DeclarationSerializer,
    F29DeclarationWriteSerializer,
    F29PaymentSerializer,
    F29RegistrationSerializer,
    TaxPeriodSerializer,
)
from .services import (
    AccountingPeriodService,
    F29CalculationService,
    F29PaymentService,
    TaxPeriodService,
)


class TaxPeriodViewSet(viewsets.ModelViewSet, AuditHistoryMixin):
    pagination_class = StandardResultsSetPagination
    queryset = (
        TaxPeriod.objects.select_related("closed_by")
        .prefetch_related("declarations__payments__journal_entry__treasury_movement")
        .all()
    )
    serializer_class = TaxPeriodSerializer
    filterset_fields = ["year", "month", "status"]
    ordering_fields = ["year", "month", "status"]
    ordering = ["-year", "-month"]
    action_permissions = {
        "close": "tax.can_close_tax_period",
        "reopen": "tax.can_reopen_tax_period",
    }

    @idempotent_endpoint(scope="tax.period.close")
    @action(detail=True, methods=["post"])
    def close(self, request, pk=None):
        """Close a tax period"""
        period = self.get_object()
        try:
            updated_period = TaxPeriodService.close_period(period.year, period.month, request.user)
            serializer = self.get_serializer(updated_period)
            return Response(serializer.data)
        except DjangoValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=["post"])
    def reopen(self, request, pk=None):
        """Reopen a closed tax period"""
        period = self.get_object()
        reason = request.data.get("reason", "")
        x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
        ip_address = (
            x_forwarded_for.split(",")[0] if x_forwarded_for else request.META.get("REMOTE_ADDR")
        )
        try:
            updated_period = TaxPeriodService.reopen_period(
                period.year, period.month, request.user, reason=reason, ip_address=ip_address
            )
            serializer = self.get_serializer(updated_period)
            return Response(serializer.data)
        except DjangoValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=["get"])
    def checklist(self, request, pk=None):
        """Get checklist status for a period"""
        period = self.get_object()
        checklist = TaxPeriodService.get_period_status(period.year, month=period.month)
        return Response(checklist)

    @action(detail=False, methods=["get"], permission_classes=[IsAuthenticated])
    def check_closed(self, request):
        try:
            return Response(
                TaxPeriodService.parse_and_check_closed(request.query_params.get("date"))
            )
        except Exception as e:
            return Response({"error": str(e)}, status=400)


class F29DeclarationViewSet(EditPolicyMixin, viewsets.ModelViewSet, AuditHistoryMixin):
    pagination_class = StandardResultsSetPagination
    queryset = F29Declaration.objects.select_related("tax_period").all()
    serializer_class = F29DeclarationSerializer
    filterset_fields = ["tax_period__year", "tax_period__month", "tax_period__status"]
    action_permissions = {
        "register": "tax.post_f29declaration",
        # Read-like POST → view_*
        "calculate": "tax.view_f29declaration",
        # Edit via POST → change_*
        "attach_document": "tax.change_f29declaration",
    }
    ordering_fields = ["tax_period__year", "tax_period__month", "declaration_date"]
    ordering = ["-tax_period__year", "-tax_period__month"]

    def get_serializer_class(self):
        if self.action in ["create", "update", "partial_update"]:
            return F29DeclarationWriteSerializer
        return F29DeclarationSerializer

    def create(self, request, *args, **kwargs):
        from django.core.exceptions import ValidationError as DjangoValidationError

        from .services_ext import TaxServiceExt

        try:
            dec = TaxServiceExt.create_declaration_from_request(request)
            return Response(self.get_serializer(dec).data, status=201)
        except (ValueError, TypeError, DjangoValidationError) as e:
            return Response({"error": str(e)}, status=400)

    @action(detail=False, methods=["post"])
    def calculate(self, request):
        """Calculate F29 values for a period"""
        serializer = F29CalculationRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        year = serializer.validated_data["year"]
        month = serializer.validated_data["month"]

        calc_data = F29CalculationService.calculate_f29_for_period(year, month)
        return Response(calc_data)

    @idempotent_endpoint(scope="tax.f29.register")
    @action(detail=True, methods=["post"])
    def register(self, request, pk=None):
        """Register an F29 declaration officially"""
        declaration = self.get_object()
        serializer = F29RegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            updated_declaration = F29CalculationService.register_declaration(
                declaration.id,
                serializer.validated_data.get("folio_number", ""),
                serializer.validated_data.get("declaration_date"),
                notes=serializer.validated_data.get("notes"),
            )

            result_serializer = self.get_serializer(updated_declaration)
            return Response(result_serializer.data)
        except DjangoValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=["get"])
    def documents(self, request, pk=None):
        from billing.serializers import InvoiceSummarySerializer

        from .selectors import TaxSelectorExt

        queryset = TaxSelectorExt.get_declaration_documents_queryset(self.get_object())
        page = self.paginate_queryset(queryset)
        serializer = InvoiceSummarySerializer(page if page is not None else queryset, many=True)
        if page is not None:
            return self.get_paginated_response(serializer.data)
        return Response(serializer.data)

    @method_decorator(csrf_exempt)
    @action(detail=True, methods=["post"], parser_classes=[MultiPartParser, FormParser])
    def attach_document(self, request, pk=None):
        instance = self.get_object()
        uploaded_file = request.FILES.get("document")

        if not uploaded_file:
            return Response({"error": "No file provided"}, status=status.HTTP_400_BAD_REQUEST)

        instance.document = uploaded_file
        instance.save(update_fields=["document"])
        return Response(self.get_serializer(instance).data)


class F29PaymentViewSet(EditPolicyMixin, viewsets.ModelViewSet):
    pagination_class = StandardResultsSetPagination
    queryset = F29Payment.objects.select_related(
        "declaration__tax_period", "treasury_account", "journal_entry"
    ).all()
    serializer_class = F29PaymentSerializer
    filterset_fields = ["declaration", "payment_date", "payment_method"]
    ordering_fields = ["payment_date", "amount"]
    ordering = ["-payment_date"]
    action_permissions = {
        "annul": "tax.annul_f29payment",
    }

    def create(self, request, *args, **kwargs):
        """Create a new tax payment"""
        serializer = self.get_serializer(data=request.data)
        try:
            serializer.is_valid(raise_exception=True)
            payment = F29PaymentService.register_payment(
                serializer.validated_data["declaration"].id, serializer.validated_data, request.user
            )
            return Response(self.get_serializer(payment).data, status=status.HTTP_201_CREATED)
        except DjangoValidationError as e:
            return Response(
                {"error": getattr(e, "detail", str(e))}, status=status.HTTP_400_BAD_REQUEST
            )
        except exceptions.APIException:
            raise
        except Exception as e:
            return Response(
                {"error": f"Error inesperado: {str(e)}"}, status=status.HTTP_400_BAD_REQUEST
            )

    @action(detail=True, methods=["post"])
    def annul(self, request, pk=None):
        try:
            payment = F29PaymentService.annul_payment(
                self.get_object(), reason=request.data.get("reason", ""), user=request.user
            )
        except DjangoValidationError as e:
            msg = e.messages[0] if getattr(e, "messages", None) else str(e)
            return Response({"error": msg}, status=status.HTTP_400_BAD_REQUEST)
        return Response(self.get_serializer(payment).data)


class AccountingPeriodViewSet(viewsets.ModelViewSet, AuditHistoryMixin):
    queryset = AccountingPeriod.objects.select_related("closed_by", "tax_period").all()
    serializer_class = AccountingPeriodSerializer
    pagination_class = None  # Master data
    filterset_fields = ["year", "month", "status"]
    ordering_fields = ["year", "month", "status"]
    ordering = ["-year", "-month"]
    action_permissions = {
        "close": "tax.can_close_accounting_period",
        "reopen": "tax.can_reopen_accounting_period",
    }

    @action(detail=False, methods=["get"])
    def overview(self, request):
        """Los 12 meses de un ejercicio con sus períodos y borradores (ADR-0216)."""
        query = ClosingOverviewQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        months = ClosingOverviewSelector.for_year(query.validated_data["year"])
        return Response(ClosingOverviewMonthSerializer(months, many=True).data)

    @idempotent_endpoint(scope="tax.period.close")
    @action(detail=True, methods=["post"])
    def close(self, request, pk=None):
        try:
            AccountingPeriodService.validate_can_close(request.user)
            period = self.get_object()
            updated_period = AccountingPeriodService.close_period(
                period.year, period.month, request.user
            )
            serializer = self.get_serializer(updated_period)
            return Response(serializer.data)
        except DjangoValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_403_FORBIDDEN)

    @action(detail=True, methods=["post"])
    def reopen(self, request, pk=None):
        try:
            AccountingPeriodService.validate_can_reopen(request.user)
            period = self.get_object()
            reason = request.data.get("reason", "")
            x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
            ip_address = (
                x_forwarded_for.split(",")[0]
                if x_forwarded_for
                else request.META.get("REMOTE_ADDR")
            )
            updated_period = AccountingPeriodService.reopen_period(
                period.year, period.month, request.user, reason=reason, ip_address=ip_address
            )
            serializer = self.get_serializer(updated_period)
            return Response(serializer.data)
        except DjangoValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_403_FORBIDDEN)

    @action(detail=True, methods=["get"])
    def status_check(self, request, pk=None):
        """Get status and checklist for an accounting period"""
        period = self.get_object()
        status_data = AccountingPeriodService.get_period_status(period.year, period.month)
        return Response(status_data)

    @action(detail=False, methods=["get"], permission_classes=[IsAuthenticated])
    def check_closed(self, request):
        try:
            return Response(
                AccountingPeriodService.parse_and_check_closed(request.query_params.get("date"))
            )
        except Exception as e:
            return Response({"error": str(e)}, status=400)
