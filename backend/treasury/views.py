import logging
import os
from decimal import Decimal

import django_filters
from django.core.exceptions import ValidationError
from django.db.models import Count
from django.http import FileResponse
from django_filters.rest_framework import DjangoFilterBackend, FilterSet
from rest_framework import filters as drf_filters
from rest_framework import mixins, status, viewsets
from rest_framework import serializers as drf_serializers
from rest_framework.decorators import action
from rest_framework.exceptions import APIException, NotFound
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from core.api.pagination import OptionalPaginationMixin, StandardResultsSetPagination
from core.api.permissions import require_perms
from core.edit_policy import annotate_edit_usage
from core.idempotency import idempotent_endpoint
from core.mixins import AuditHistoryMixin, EditPolicyMixin, GroupedListMixin
from core.services.grouping import GroupField

from .bank_onboarding_service import BankOnboardingService
from .deletion_service import BankDeletionService
from .difference_service import DifferenceService
from .matching_service import MatchingService
from .models import (
    Bank,
    BankStatement,
    BankStatementLine,
    PaymentMethod,
    PaymentTerminalDevice,
    PaymentTerminalProvider,
    POSSession,
    POSTerminal,
    ReconciliationSettings,
    TerminalBatch,
    TerminalSale,
    TerminalSettlement,
    TerminalSettlementAdjustment,
    TerminalSyncRun,
    TerminalSyncSettings,
    TreasuryAccount,
    TreasuryMovement,
)
from .pos_lock import PosSessionLockMixin
from .reconciliation_service import ReconciliationService
from .selectors import (
    BankStatementSelector,
    annotate_credit_line_usage,
    last_terminal_sync_run,
    payment_methods_for_read,
    pos_terminals_for_read,
    terminal_providers_with_usage,
    terminal_sales_queryset,
    terminal_sales_summary,
    terminal_settlement_adjustments_queryset,
    terminal_settlement_detail_queryset,
    terminal_settlements_queryset,
    terminal_sync_run_sales_queryset,
    terminal_sync_runs_queryset,
    treasury_accounts_for_read,
    unsettled_terminal_sales_queryset,
)
from .serializers import (
    BankLoanSerializer,
    BankLoanWriteSerializer,
    BankOnboardingSerializer,
    BankOptionSerializer,
    BankSerializer,
    BankStatementLineSerializer,
    BankStatementListSerializer,
    BankStatementSerializer,
    CreditCardStatementSerializer,
    CreditCardStatementWriteSerializer,
    CreditLineSerializer,
    CreditLineWriteSerializer,
    DisburseLoanActionSerializer,
    LoanInstallmentSerializer,
    PaymentMethodSerializer,
    PaymentTerminalDeviceSerializer,
    PaymentTerminalProviderSerializer,
    POSSessionAuditSerializer,
    POSSessionListSerializer,
    POSSessionSerializer,
    POSTerminalSerializer,
    PrepayLoanActionSerializer,
    ReconciliationSettingsSerializer,
    TerminalBatchSerializer,
    TerminalManualSyncSerializer,
    TerminalSaleFilterSerializer,
    TerminalSaleListSerializer,
    TerminalSaleSerializer,
    TerminalSettlementAdjustmentDismissSerializer,
    TerminalSettlementAdjustmentFilterSerializer,
    TerminalSettlementAdjustmentResolveSerializer,
    TerminalSettlementAdjustmentSerializer,
    TerminalSettlementCancelSerializer,
    TerminalSettlementConfirmSerializer,
    TerminalSettlementDetailSerializer,
    TerminalSettlementFilterSerializer,
    TerminalSettlementInvoicePeriodSerializer,
    TerminalSettlementInvoicePreviewSerializer,
    TerminalSettlementInvoiceSerializer,
    TerminalSettlementManualSerializer,
    TerminalSettlementReopenSerializer,
    TerminalSettlementSerializer,
    TerminalSyncRunFilterSerializer,
    TerminalSyncRunSaleFilterSerializer,
    TerminalSyncRunSaleSerializer,
    TerminalSyncRunSerializer,
    TerminalSyncSettingsSerializer,
    TreasuryAccountSerializer,
    TreasuryMovementListSerializer,
    TreasuryMovementSerializer,
    TreasuryMovementWriteSerializer,
    UnsettledTerminalSalesFilterSerializer,
)
from .services import BankStatementService, TerminalBatchService, TreasuryService
from .terminal_settlement_service import (
    cancel_settlement,
    confirm_settlement,
    create_commission_invoice_from_request,
    create_manual_settlement,
    dismiss_adjustment,
    invoice_preview,
    reopen_settlement,
    resolve_reversed_sale,
)

logger = logging.getLogger(__name__)


# from .rule_service import RuleService


def apply_archivo_is_active_filter(qs, request, action):
    """Patrón Archivo: en el listado filtra ``is_active=True`` por defecto.

    Acepta ``?is_active=all`` (sin filtro) y ``?is_active=false`` (archivados).
    Fuera del listado (detail/update) no aplica el filtro para permitir
    acceder a registros archivados.
    """
    if action == "list":
        is_active = request.query_params.get("is_active")
        if is_active == "all":
            return qs
        elif is_active == "false":
            return qs.filter(is_active=False)
        return qs.filter(is_active=True)
    return qs


class BankViewSet(viewsets.ModelViewSet, AuditHistoryMixin):
    queryset = Bank.objects.prefetch_related("account_executives").order_by("name")
    serializer_class = BankSerializer
    pagination_class = None  # Master data
    action_permissions = {
        # Edit via POST → change_*
        "archive": "treasury.change_bank",
        "restore": "treasury.change_bank",
        # Crea también cuentas de tesorería (ADR-0213)
        "onboard": ("treasury.add_bank", "treasury.add_treasuryaccount"),
    }

    def _limited_read(self):
        """Lista para un usuario sin ``treasury.view_bank`` (ADR-0124): solo opciones."""
        request = getattr(self, "request", None)
        return (
            self.action == "list"
            and request is not None
            and not request.user.has_perm("treasury.view_bank")
        )

    def get_permissions(self):
        # ADR-0124: el selector «banco del cheque» del cobro necesita el listado.
        if self.action == "list":
            return [IsAuthenticated()]
        return super().get_permissions()

    def get_serializer_class(self):
        if self._limited_read():
            return BankOptionSerializer
        return super().get_serializer_class()

    def get_queryset(self):
        qs = super().get_queryset()
        if self._limited_read():
            qs = qs.prefetch_related(None)  # no se leen los ejecutivos
        return apply_archivo_is_active_filter(qs, self.request, self.action)

    @action(detail=False, methods=["post"])
    def onboard(self, request):
        """Alta de banco con sus cuentas y tarjetas, en una sola transacción (ADR-0213)."""
        payload = BankOnboardingSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        try:
            bank = BankOnboardingService.onboard(payload.validated_data, created_by=request.user)
        except ValidationError as e:
            return Response({"detail": " ".join(e.messages)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(BankSerializer(bank).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["get"])
    def overview(self, request, pk=None):
        """Centro de Bancos: vista unificada por banco (F5.2)."""
        from .selectors import BankSelector

        bank = self.get_object()
        return Response(BankSelector.get_overview(bank))

    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        bank = self.get_object()
        ok, reason = BankDeletionService.can_archive(bank)
        if not ok:
            return Response({"detail": reason}, status=status.HTTP_409_CONFLICT)
        bank.is_active = False
        bank.save(update_fields=["is_active", "updated_at"])
        return Response(BankSerializer(bank).data)

    @action(detail=True, methods=["post"])
    def restore(self, request, pk=None):
        bank = self.get_object()
        bank.is_active = True
        bank.save(update_fields=["is_active", "updated_at"])
        return Response(BankSerializer(bank).data)

    def destroy(self, request, *args, **kwargs):
        # Archivo pattern: hard DELETE not allowed, use POST /archive/ instead
        return Response(
            {"detail": "Hard delete not allowed for Banks. Use POST /archive/ to archive."},
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    def _check_archive_guard(self, instance):
        # D4: un PATCH/PUT directo a is_active=false debe pasar el mismo
        # guard que el endpoint dedicado /archive/.
        val = self.request.data.get("is_active", None)
        going_inactive = val == 0 or (isinstance(val, str) and val.lower() in ("false", "0"))
        if instance.is_active and going_inactive:
            ok, reason = BankDeletionService.can_archive(instance)
            if not ok:
                return Response({"detail": reason}, status=status.HTTP_409_CONFLICT)
        return None

    def update(self, request, *args, **kwargs):
        guard = self._check_archive_guard(self.get_object())
        if guard:
            return guard
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        guard = self._check_archive_guard(self.get_object())
        if guard:
            return guard
        return super().partial_update(request, *args, **kwargs)


class PaymentMethodViewSet(
    PosSessionLockMixin, EditPolicyMixin, viewsets.ModelViewSet, AuditHistoryMixin
):
    queryset = PaymentMethod.objects.all().order_by("name")
    serializer_class = PaymentMethodSerializer
    pagination_class = None  # Master data

    def get_queryset(self):
        qs = payment_methods_for_read(super().get_queryset())
        treasury_account = self.request.query_params.get("treasury_account")
        if treasury_account:
            qs = qs.filter(treasury_account_id=treasury_account)

        for_sales = self.request.query_params.get("for_sales")
        if for_sales == "true":
            qs = qs.filter(allow_for_sales=True)

        for_purchases = self.request.query_params.get("for_purchases")
        if for_purchases == "true":
            qs = qs.filter(allow_for_purchases=True)

        method_type = self.request.query_params.get("method_type")
        if method_type:
            qs = qs.filter(method_type=method_type)

        return apply_archivo_is_active_filter(qs, self.request, self.action)

    def _check_integrated(self, instance):
        if instance.is_integrated:
            return Response(
                {
                    "detail": "Los métodos de pago integrados (CARD_TERMINAL con dispositivo) son gestionados por el sistema. Modifique el dispositivo o proveedor en su lugar."
                },
                status=status.HTTP_403_FORBIDDEN,
            )

    def update(self, request, *args, **kwargs):
        err = self._check_integrated(self.get_object())
        if err:
            return err
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        err = self._check_integrated(self.get_object())
        if err:
            return err
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        # Archivo pattern: hard DELETE not allowed, use PATCH is_active=false to archive
        return Response(
            {
                "detail": (
                    "Hard delete not allowed for PaymentMethods. "
                    "Use PATCH is_active=false to archive."
                )
            },
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )


class TreasuryAccountFilterSet(FilterSet):
    name = django_filters.CharFilter(field_name="name", lookup_expr="icontains")
    account_type = django_filters.CharFilter(field_name="account_type", lookup_expr="exact")
    bank_id = django_filters.NumberFilter(field_name="bank__id", lookup_expr="exact")

    class Meta:
        model = TreasuryAccount
        fields = ["name", "account_type", "bank_id"]


class TreasuryAccountViewSet(
    PosSessionLockMixin,
    OptionalPaginationMixin,
    EditPolicyMixin,
    viewsets.ModelViewSet,
    AuditHistoryMixin,
):
    queryset = TreasuryAccount.objects.all().order_by("account_type", "name")
    serializer_class = TreasuryAccountSerializer
    pagination_class = StandardResultsSetPagination  # Master data, opt-in (ADR-0112)
    filter_backends = [DjangoFilterBackend, drf_filters.SearchFilter]
    filterset_class = TreasuryAccountFilterSet
    search_fields = ["name"]
    action_permissions = {
        # Creation → None (add_* by method is correct)
        "provision": None,
    }

    def get_queryset(self):
        qs = annotate_edit_usage(super().get_queryset().select_related("bank", "account"))
        if self.action in {"list", "retrieve"}:
            qs = treasury_accounts_for_read(qs)
        exclude_id = self.request.query_params.get("exclude_id")
        if exclude_id:
            qs = qs.exclude(id=exclude_id)
        return apply_archivo_is_active_filter(qs, self.request, self.action)

    def destroy(self, request, *args, **kwargs):
        # Archivo pattern: hard DELETE not allowed, use PATCH is_active=false to archive
        err = self._check_system_managed(self.get_object())
        if err:
            return err
        return Response(
            {
                "detail": (
                    "Hard delete not allowed for TreasuryAccounts. "
                    "Use PATCH is_active=false to archive."
                )
            },
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    def _check_system_managed(self, instance):
        if instance.account_type in TreasuryAccount._NON_CASH_EQUIVALENT_TYPES:
            return Response(
                {
                    "detail": f"Las cuentas de tipo {instance.get_account_type_display()} son gestionadas por el sistema (vinculadas a un proveedor de terminal de cobro). Modifique el proveedor en su lugar."
                },
                status=status.HTTP_403_FORBIDDEN,
            )

    def update(self, request, *args, **kwargs):
        err = self._check_system_managed(self.get_object())
        if err:
            return err
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        err = self._check_system_managed(self.get_object())
        if err:
            return err
        return super().partial_update(request, *args, **kwargs)

    @action(detail=False, methods=["post"])
    def provision(self, request):
        """Asistente de alta: crea una cuenta + sus métodos de pago (auto-provisión)."""
        from .provisioning_service import TreasuryProvisioningService

        try:
            account, _methods = TreasuryProvisioningService.provision_from_payload(
                request.data, created_by=request.user
            )
        except ValidationError as e:
            return Response({"detail": e.messages}, status=status.HTTP_400_BAD_REQUEST)
        return Response(self.get_serializer(account).data, status=status.HTTP_201_CREATED)


class PaymentTerminalProviderViewSet(viewsets.ModelViewSet, AuditHistoryMixin):
    queryset = PaymentTerminalProvider.objects.select_related(
        "supplier",
        "receivable_account",
        "commission_expense_account",
        "commission_iva_account",
        "bank_treasury_account",
        "default_deposit_account",
    ).order_by("name")
    serializer_class = PaymentTerminalProviderSerializer
    pagination_class = None  # Master data
    action_permissions = {
        # Edit via DELETE → change_*, not delete_*
        "remove_api_key": "treasury.change_paymentterminalprovider",
    }

    @action(detail=True, methods=["delete"], url_path="api-key")
    def remove_api_key(self, request, pk=None):
        """Borra la API key cifrada. El tipo no cambia: sin key no se sincroniza (ADR-0198)."""
        provider = self.get_object()
        provider.set_api_key("")
        provider.save(update_fields=["gateway_config", "updated_at"])
        return Response(self.get_serializer(provider).data)

    def get_queryset(self):
        qs = terminal_providers_with_usage(super().get_queryset())
        return apply_archivo_is_active_filter(qs, self.request, self.action)

    def destroy(self, request, *args, **kwargs):
        return Response(
            {
                "detail": (
                    "Hard delete not allowed for PaymentTerminalProviders. "
                    "Use PATCH is_active=false to archive."
                )
            },
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )


class PaymentTerminalDeviceViewSet(viewsets.ModelViewSet, AuditHistoryMixin):
    queryset = PaymentTerminalDevice.objects.select_related("provider").order_by("name")
    serializer_class = PaymentTerminalDeviceSerializer
    pagination_class = None  # Master data
    filterset_fields = ["provider", "status"]


class POSTerminalViewSet(PosSessionLockMixin, viewsets.ModelViewSet, AuditHistoryMixin):
    """
    ViewSet for managing POS Terminals.
    Supports filtering by active status via `?is_active=true/false/all` query param.
    """

    queryset = POSTerminal.objects.all()
    serializer_class = POSTerminalSerializer
    pagination_class = None  # Master data

    def get_permissions(self):
        # ADR-0123: el listado de cajas y sus métodos de pago permitidos alimentan el
        # POS (apertura de sesión y cobro); cualquier usuario autenticado puede leerlos.
        # Detalle, otras acciones y escrituras: RBAC estándar.
        if self.action in ("list", "allowed_payment_methods"):
            return [IsAuthenticated()]
        return super().get_permissions()

    def get_queryset(self):
        qs = super().get_queryset()

        # Filter by is_active (default: true; allow ?is_active=all/false). Only the list is
        # filtered: an archived terminal must still open and be reactivated by id.
        is_active = self.request.query_params.get("is_active")
        if self.action in ("retrieve", "update", "partial_update", "history") or is_active == "all":
            pass  # no filter
        elif is_active == "false":
            qs = qs.filter(is_active=False)
        else:
            qs = qs.filter(is_active=True)

        if self.action in {"list", "retrieve"}:
            qs = pos_terminals_for_read(qs)
        else:
            qs = qs.select_related("default_treasury_account").prefetch_related(
                "allowed_treasury_accounts"
            )
        return qs.order_by("code")

    def destroy(self, request, *args, **kwargs):
        """
        Archivo pattern: hard DELETE not allowed, use PATCH is_active=false to archive.
        """
        return Response(
            {
                "detail": (
                    "Hard delete not allowed for POSTerminals. "
                    "Use PATCH is_active=false to archive."
                )
            },
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    @action(detail=True, methods=["get"])
    def available_accounts(self, request, pk=None):
        terminal = self.get_object()
        pm = request.query_params.get("payment_method")
        accounts = (
            terminal.get_accounts_for_method(pm) if pm else terminal.allowed_treasury_accounts.all()
        )
        return Response(TreasuryAccountSerializer(accounts, many=True).data)

    @action(detail=True, methods=["get"], url_path="allowed_payment_methods")
    def allowed_payment_methods(self, request, pk=None):
        from .selectors import POSSelector
        from .serializers import PaymentMethodSerializer

        terminal = self.get_object()
        operation = request.query_params.get("operation")
        methods = POSSelector.get_payment_methods_for_terminal(terminal, operation=operation)
        serializer = PaymentMethodSerializer(methods, many=True)
        return Response(serializer.data)


class TreasuryMovementViewSet(
    EditPolicyMixin, GroupedListMixin, viewsets.ModelViewSet, AuditHistoryMixin
):
    queryset = TreasuryMovement.objects.all().order_by("-date", "-created_at")
    serializer_class = TreasuryMovementSerializer
    # ADR-0158 §7: groups/ (the selector reads the same params as the list).
    group_fields = {
        "date": GroupField("date"),
        "movement_type": GroupField("movement_type"),
        "payment_method": GroupField("payment_method_new__method_type", param="payment_method"),
    }
    group_ordering = ["-date"]
    pagination_class = StandardResultsSetPagination
    filter_backends = [DjangoFilterBackend]
    action_permissions = {
        "cancel": "treasury.cancel_treasurymovement",
        "annul": "treasury.annul_treasurymovement",
        # Edit via POST → change_*
        "allocate": "treasury.change_treasurymovement",
        # Creation → None (add_* by method is correct)
        "register_movement": None,
        "card_purchase": None,
        "register_return": None,
    }

    def get_serializer_class(self):
        if self.action == "list":
            return TreasuryMovementListSerializer
        if self.action in ["create", "update", "partial_update"]:
            return TreasuryMovementWriteSerializer
        return TreasuryMovementSerializer

    def get_queryset(self):
        from .selectors import TreasuryMovementSelector

        return TreasuryMovementSelector.list_treasury_movements(
            self.queryset, self.request.query_params
        )

    @action(detail=False, methods=["get"])
    def analytics(self, request):
        from .analytics import TreasuryMovementAnalyticsService

        return Response(TreasuryMovementAnalyticsService.from_request_params(request.query_params))

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if not request.user.has_perm("treasury.purge_treasurymovement"):
            return Response(
                {"error": "Solo administradores pueden purgar documentos cancelados."},
                status=status.HTTP_403_FORBIDDEN,
            )
        try:
            TreasuryService.validate_purge(instance)
        except ValidationError as e:
            msg = e.messages[0] if getattr(e, "messages", None) else str(e)
            return Response({"error": msg}, status=status.HTTP_400_BAD_REQUEST)
        return super().destroy(request, *args, **kwargs)

    def perform_update(self, serializer):
        super().perform_update(serializer)
        TreasuryService.update_related_document_status(serializer.instance)

    @idempotent_endpoint(scope="treasury.movement.create")
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            from .services import TreasuryService

            instance = TreasuryService.create_movement_from_request(
                request, serializer.validated_data
            )
            return Response(
                TreasuryMovementSerializer(instance).data, status=status.HTTP_201_CREATED
            )
        except ValidationError as e:
            return Response({"error": str(e)}, status=400)
        except Exception as e:
            return Response({"error": str(e)}, status=500)

    @idempotent_endpoint(scope="treasury.movement.register")
    @action(detail=False, methods=["post"])
    def register_movement(self, request):
        try:
            movement = TreasuryService.create_movement_from_payload(
                request.data, created_by=request.user
            )
            return Response(
                TreasuryMovementSerializer(movement).data, status=status.HTTP_201_CREATED
            )
        except ValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            import traceback

            traceback.print_exc()
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @idempotent_endpoint(scope="treasury.card.purchase")
    @action(detail=False, methods=["post"], url_path="card-purchase")
    def card_purchase(self, request):
        """
        Crea una compra con tarjeta en N cuotas con interés
        explícito opcional (Onda dos, ADR-43).
        """
        try:
            result = TreasuryService.process_card_purchase_request(request.data, request.user)
            return Response(result, status=status.HTTP_201_CREATED)
        except ValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            import traceback

            traceback.print_exc()
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        movement = self.get_object()
        reason = request.data.get("reason", "")
        try:
            movement = TreasuryService.cancel_movement(movement, user=request.user, reason=reason)
            return Response(TreasuryMovementSerializer(movement).data)
        except ValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=True, methods=["get"])
    def cancel_impact(self, request, pk=None):
        from .selectors import TreasuryMovementSelector

        movement = self.get_object()
        return Response(TreasuryMovementSelector.get_cancel_impact(movement))

    @action(detail=True, methods=["post"])
    def annul(self, request, pk=None):
        movement = self.get_object()
        reason = request.data.get("reason", "")
        treasury_account_id = request.data.get("treasury_account_id")
        amount = request.data.get("amount")
        try:
            amount_dec = Decimal(str(amount)) if amount else None
            movement = TreasuryService.annul_movement(
                movement,
                user=request.user,
                reason=reason,
                treasury_account_id=treasury_account_id,
                amount=amount_dec,
            )
            return Response(TreasuryMovementSerializer(movement).data)
        except ValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=True, methods=["post"])
    def register_return(self, request, pk=None):
        try:
            from treasury.return_services import TreasuryReturnService

            payment = self.get_object()
            rp = TreasuryReturnService.register_payment_return_from_request(request, payment)
            return Response(
                {
                    "message": "Devolución de pago registrada exitosamente",
                    "return_payment_id": rp.id,
                    "return_payment": TreasuryMovementSerializer(rp).data,
                },
                status=201,
            )
        except Exception as e:
            return Response({"error": str(e)}, status=400)

    @action(detail=True, methods=["get"])
    def suggestions(self, request, pk=None):
        """Get bank statement line suggestions for this payment"""
        try:
            suggestions = MatchingService.suggest_lines_for_payment(pk)
            return Response({"suggestions": suggestions})
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @idempotent_endpoint(scope="treasury.allocation.create")
    @action(detail=True, methods=["post"])
    def allocate(self, request, pk=None):
        """S5.2: Set partial allocations for a payment"""
        movement = self.get_object()

        try:
            from treasury.allocation_service import AllocationService

            from .serializers import PaymentAllocationSerializer

            created = AllocationService.allocate_from_request(request, movement)
            return Response(
                PaymentAllocationSerializer(created, many=True).data, status=status.HTTP_201_CREATED
            )
        except ValidationError as e:
            err = e.message if hasattr(e, "message") else str(e)
            return Response({"error": err}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=True, methods=["get"])
    def allocations(self, request, pk=None):
        """S5.2: Get allocations for a payment"""
        try:
            from treasury.allocation_service import AllocationService

            from .serializers import PaymentAllocationSerializer

            allocs = AllocationService.get_allocations(pk)
            return Response(PaymentAllocationSerializer(allocs, many=True).data)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class BankStatementViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
    AuditHistoryMixin,
):
    """Cartolas bancarias. Sin edición (PUT/PATCH): el archivo y sus saldos vienen del import.
    Borrado solo de borradores sin trabajo de conciliación (ADR-0112)."""

    pagination_class = StandardResultsSetPagination

    queryset = BankStatement.objects.all().select_related("treasury_account", "imported_by")
    filterset_fields = ["status", "treasury_account"]
    action_permissions = {
        "confirm": "treasury.confirm_bankstatement",
        # Read-like POSTs → view_*
        "dry_run": "treasury.view_bankstatement",
        "preview": "treasury.view_bankstatement",
        # Edit via POST → change_*
        "auto_match": "treasury.change_bankstatementline",
        # Creation → None (add_* by method is correct)
        "import_statement": None,
    }

    def get_queryset(self):
        return BankStatementSelector.list_bank_statements(self.queryset, self.request.query_params)

    def get_serializer_class(self):
        if self.action == "list":
            return BankStatementListSerializer
        return BankStatementSerializer

    def perform_destroy(self, instance):
        try:
            BankStatementService.delete_draft(statement=instance)
        except ValueError as exc:
            raise drf_serializers.ValidationError({"detail": str(exc)}) from exc

    @action(detail=True, methods=["get"])
    def download(self, request, pk=None):
        """Archivo original importado. El permiso de ver la cartola se aplica vía get_object."""
        statement = self.get_object()
        if not statement.file:
            raise NotFound("La cartola no tiene archivo original.")
        return FileResponse(
            statement.file.open("rb"),
            as_attachment=True,
            filename=os.path.basename(statement.file.name),
        )

    @action(detail=False, methods=["post"])
    def import_statement(self, request):
        try:
            result = ReconciliationService.import_statement_from_request(request)
            return Response(
                {
                    "message": "Cartola importada exitosamente",
                    "statement": BankStatementSerializer(result["statement"]).data,
                    "total_lines": result["total_lines"],
                    "warnings": result["warnings"],
                },
                status=status.HTTP_201_CREATED,
            )
        except ValueError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response(
                {"error": f"Error al importar cartola: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    @action(detail=False, methods=["post"])
    def dry_run(self, request):
        """
        Validate and parse a bank statement without persisting.
        """
        try:
            result = ReconciliationService.dry_run_from_request(request)
            return Response(result)
        except ValueError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            import traceback

            traceback.print_exc()
            return Response(
                {"error": f"Error al validar cartola: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    @action(detail=False, methods=["post"])
    def preview(self, request):
        """
        Generate file preview for column mapping
        """
        file = request.FILES.get("file")
        if not file:
            return Response({"error": "Archivo es requerido"}, status=status.HTTP_400_BAD_REQUEST)

        try:
            data = ReconciliationService.generate_preview(file)
            return Response(data)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=["get"])
    def summary(self, request, pk=None):
        """Get summary statistics for a statement"""
        try:
            summary = ReconciliationService.get_statement_summary(pk)
            return Response(summary)
        except ValueError as e:
            return Response({"error": str(e)}, status=status.HTTP_404_NOT_FOUND)

    @action(detail=False, methods=["get"])
    def formats(self, request):
        """Get available bank formats"""
        formats = ReconciliationService.get_available_bank_formats()
        return Response({"formats": formats})

    @action(detail=True, methods=["post"])
    def auto_match(self, request, pk=None):
        from .reconciliation_service import ReconciliationService

        try:
            threshold = float(request.data.get("confidence_threshold", 90.0))
            task_id = ReconciliationService.kickoff_auto_match(int(pk), threshold, request.user.id)
            return Response({"task_id": task_id, "status": "PENDING"})
        except ValueError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=True, methods=["get"])
    def auto_match_status(self, request, pk=None):
        task_id = request.query_params.get("task_id")
        if not task_id:
            return Response({"error": "task_id requerido"}, status=status.HTTP_400_BAD_REQUEST)
        from .reconciliation_service import ReconciliationService

        data, http_status = ReconciliationService.get_task_status_data(task_id)
        return Response(data, status=http_status)

    @action(detail=True, methods=["post"])
    def confirm(self, request, pk=None):
        try:
            from .services import BankStatementService

            stmt = self.get_object()
            BankStatementService.confirm_from_request(request, stmt)
            return Response(BankStatementSerializer(stmt).data)
        except ValueError as e:
            return Response({"error": str(e)}, status=400)
        except ValidationError as e:
            return Response({"error": " ".join(e.messages)}, status=400)
        except Exception as e:
            return Response({"error": str(e)}, status=500)


class BankStatementLineViewSet(EditPolicyMixin, viewsets.ModelViewSet):
    """ViewSet for bank statement lines"""

    action_permissions = {
        "confirm": "treasury.confirm_bankstatement",
        # Edit via POST → change_*
        "match": "treasury.change_bankstatementline",
        "match_group": "treasury.change_bankstatementline",
        "unmatch": "treasury.change_bankstatementline",
        "bulk_exclude": "treasury.change_bankstatementline",
        "bulk_restore": "treasury.change_bankstatementline",
    }

    queryset = (
        BankStatementLine.objects.all()
        .select_related(
            "statement",
            "reconciled_by",
            "reconciliation_match",
            "reconciliation_match__difference_journal_entry",
        )
        .prefetch_related(
            "reconciliation_match__movements__terminal_batch",
            "reconciliation_match__movements__contact",
            "reconciliation_match__movements__invoice__contact",
            "reconciliation_match__movements__invoice__sale_order__customer",
            "reconciliation_match__movements__invoice__purchase_order__supplier",
            "reconciliation_match__movements__sale_order__customer",
            "reconciliation_match__movements__purchase_order__supplier",
            "reconciliation_match__movements__journal_entry",
            "reconciliation_match__movements__account",
            "reconciliation_match__movements__from_account__account",
            "reconciliation_match__movements__to_account__account",
            "reconciliation_match__movements__payment_method_new",
            "reconciliation_match__movements__reconciled_by",
            "reconciliation_match__movements__created_by",
            "reconciliation_match__movements__bank_statement_line__statement",
            "reconciliation_match__movements__card_purchase_group__partner",
            "matched_movements__terminal_batch",
            "matched_movements__contact",
            "matched_movements__invoice__contact",
            "matched_movements__invoice__sale_order__customer",
            "matched_movements__invoice__purchase_order__supplier",
            "matched_movements__sale_order__customer",
            "matched_movements__purchase_order__supplier",
            "matched_movements__journal_entry",
            "matched_movements__account",
            "matched_movements__from_account__account",
            "matched_movements__to_account__account",
            "matched_movements__payment_method_new",
            "matched_movements__reconciled_by",
            "matched_movements__created_by",
            "matched_movements__bank_statement_line__statement",
            "matched_movements__card_purchase_group__partner",
        )
    )
    serializer_class = BankStatementLineSerializer
    pagination_class = StandardResultsSetPagination

    def get_queryset(self):
        from .selectors import BankStatementSelector

        return BankStatementSelector.list_statement_lines(
            super().get_queryset(), self.request.query_params
        )

    @idempotent_endpoint(scope="treasury.reconciliation.match")
    @action(detail=False, methods=["post"])
    def match_group(self, request):
        try:
            from .matching_service import MatchingService

            group = MatchingService.create_match_group_from_request(request)
            return Response({"message": "Grupo creado", "group_id": group.id})
        except ValueError as e:
            return Response({"error": str(e)}, status=400)
        except Exception as e:
            return Response({"error": str(e)}, status=500)

    @action(detail=False, methods=["post"])
    def bulk_restore(self, request):
        """Vuelve a incluir en la conciliación las líneas excluidas de la selección."""
        try:
            from treasury.services import BankStatementService

            count = BankStatementService.bulk_restore_from_request(request)
            return Response({"message": f"{count} movimientos incluidos"})
        except ValueError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=False, methods=["post"])
    def bulk_exclude(self, request):
        """Exclude multiple lines from reconciliation"""
        try:
            from treasury.services import BankStatementService

            count = BankStatementService.bulk_exclude_from_request(request)
            return Response({"message": f"{count} movimientos excluidos"})
        except ValueError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=True, methods=["get"])
    def suggestions(self, request, pk=None):
        """Get payment matching suggestions for this line"""
        try:
            limit = int(request.query_params.get("limit", 5))
            suggestions = MatchingService.suggest_matches(pk, limit)
            return Response({"suggestions": suggestions})
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=True, methods=["post"])
    def match(self, request, pk=None):
        """Manually match line with payment"""
        try:
            payment_id = request.data.get("payment_id")
            if not payment_id:
                return Response(
                    {"error": "payment_id requerido"}, status=status.HTTP_400_BAD_REQUEST
                )

            # Wrapper sets up a 1:1 group
            matched_line = MatchingService.manual_match(pk, payment_id, request.user)
            return Response(BankStatementLineSerializer(matched_line).data)

        except ValueError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=True, methods=["post"])
    def confirm(self, request, pk=None):
        try:
            from .matching_service import MatchingService

            confirmed_line = MatchingService.confirm_match_from_request(request, self.get_object())
            return Response(BankStatementLineSerializer(confirmed_line).data)
        except ValueError as e:
            return Response({"error": str(e)}, status=400)
        except Exception as e:
            return Response({"error": str(e)}, status=500)

    @action(detail=True, methods=["post"])
    def unmatch(self, request, pk=None):
        """Remove match from line"""
        try:
            unmatched_line = MatchingService.unmatch(pk)
            return Response(BankStatementLineSerializer(unmatched_line).data)

        except ValueError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=True, methods=["get"])
    def suggested_difference(self, request, pk=None):
        """Get suggested difference type for this line"""
        try:
            line = self.get_object()
            suggestion = DifferenceService.suggest_difference_type(line)
            return Response({"suggestion": suggestion})
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class ReconciliationSettingsViewSet(viewsets.ModelViewSet):
    """ViewSet for reconciliation settings"""

    queryset = ReconciliationSettings.objects.all().select_related("treasury_account")
    serializer_class = ReconciliationSettingsSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        account_id = self.request.query_params.get("treasury_account")
        if account_id:
            qs = qs.filter(treasury_account_id=account_id)
        return qs

    @action(detail=False, methods=["get"])
    def for_account(self, request):
        from .services import TreasuryService

        settings = TreasuryService.get_or_create_reconciliation_settings()
        return Response(ReconciliationSettingsSerializer(settings).data)


class POSSessionViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [IsAuthenticated]
    pagination_class = StandardResultsSetPagination
    """ViewSet for POS Session Management (apertura/cierre de sesión de POS)"""
    action_permissions = {
        # ADR-0194: sin permiso de rol; cierra quien abrió o un superusuario, y lo decide el servicio.
        "close_session": None,
        # ADR-0189: operar la caja exige poder registrar movimientos de tesorería.
        "open_session": "treasury.add_treasurymovement",
        "register_manual_movement": "treasury.add_treasurymovement",
        "join_session": "treasury.add_treasurymovement",
        "identify_operator": "treasury.add_treasurymovement",
        "release_operator": "treasury.add_treasurymovement",
        # Lectura de los operadores disponibles: ver CanReadPOSSessions en get_permissions.
        "operators": None,
        # ADR-0128: motivos y cuentas para justificar diferencias de efectivo (apertura y cierre)
        "justify_options": None,
    }

    def get_permissions(self):
        from treasury.api.permissions import CanReadPOSSessions, IsPOSSessionActive

        permissions = [IsAuthenticated()]
        # ADR-0191: `current` (solo la propia) y `justify_options` (ADR-0128) quedan abiertas.
        if self.action in ("list", "retrieve", "summary", "overview", "activity", "operators"):
            permissions.append(CanReadPOSSessions())
        required = self.action_permissions.get(self.action)
        if required:
            permissions.append(require_perms(required)())
        # current(), open_session() y justify_options() no requieren sesión activa
        if self.action not in ("current", "open_session", "justify_options"):
            permissions.append(IsPOSSessionActive())
        return permissions

    queryset = POSSession.objects.all()
    serializer_class = POSSessionSerializer
    filterset_fields = ["status", "treasury_account", "user"]

    def get_serializer_class(self):
        # ADR-0196: el listado no lleva los movimientos de cada sesión.
        return POSSessionListSerializer if self.action == "list" else POSSessionSerializer

    def get_queryset(self):
        from django.utils.dateparse import parse_date

        from .selectors import POSSelector

        qs = POSSelector.with_session_relations(super().get_queryset(), self.request.user)
        if self.action != "list":
            qs = POSSelector.with_movements(qs)
        if raw := self.request.query_params.get("date_from"):
            if d := parse_date(raw):
                qs = qs.filter(opened_at__date__gte=d)
        if raw := self.request.query_params.get("date_to"):
            if d := parse_date(raw):
                qs = qs.filter(opened_at__date__lte=d)
        return qs

    @action(detail=False, methods=["get"])
    def current(self, request):
        from .selectors import POSSelector

        session = POSSelector.get_current_session(request.user)
        if session:
            return Response(POSSessionSerializer(session, context={"request": request}).data)
        return Response({"session": None})

    @action(detail=False, methods=["get"])
    def justify_options(self, request):
        from .selectors import POSSelector

        return Response(POSSelector.get_justify_options())

    @action(detail=True, methods=["post"])
    def join_session(self, request, pk=None):
        """El dispositivo se une a la sesión y hereda el modo de caja de quien la abrió."""
        from .pos_service import POSService

        try:
            session = POSService.join_session(session=self.get_object(), user=request.user)
        except ValidationError as e:
            return Response({"error": "; ".join(e.messages)}, status=400)
        session.__dict__.pop("my_devices", None)  # precarga previa al cambio de modo: ya no vale
        return Response(POSSessionSerializer(session, context={"request": request}).data)

    @action(detail=True, methods=["get"])
    def operators(self, request, pk=None):
        from .selectors import POSSelector
        from .serializers import POSOperatorSerializer

        operators = POSSelector.list_operators(
            session=self.get_object(), purpose=request.query_params.get("purpose", "")
        )
        return Response(POSOperatorSerializer(operators, many=True).data)

    @action(detail=True, methods=["post"])
    def identify_operator(self, request, pk=None):
        from .pos_operator_service import POSOperatorService
        from .serializers import IdentifyOperatorSerializer, operator_pass_payload

        session = self.get_object()
        ser = IdentifyOperatorSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            op_pass, token = POSOperatorService.identify(
                session=session, device_user=request.user, **ser.validated_data
            )
        except ValidationError as e:
            return Response({"error": "; ".join(e.messages)}, status=400)
        return Response(operator_pass_payload(op_pass, token), status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def release_operator(self, request, pk=None):
        from .pos_operator_service import POSOperatorService

        POSOperatorService.release_from_request(request, self.get_object())
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=["post"])
    def open_session(self, request):
        try:
            from .pos_service import POSService

            session = POSService.open_session_from_request(request)
            return Response(
                POSSessionSerializer(session, context={"request": request}).data,
                status=status.HTTP_201_CREATED,
            )
        except ValidationError as e:
            return Response({"error": str(getattr(e, "message", e))}, status=400)
        except Exception as e:
            return Response({"error": str(e)}, status=500)

    @action(detail=True, methods=["post"])
    def close_session(self, request, pk=None):
        try:
            from .pos_service import POSService

            session, audit = POSService.close_session_from_request(request, self.get_object())
            return Response(
                {
                    "session": POSSessionSerializer(session, context={"request": request}).data,
                    "audit": POSSessionAuditSerializer(audit).data,
                    "message": "Sesión de POS cerrada correctamente",
                }
            )
        except APIException:
            raise
        except ValidationError as e:
            return Response({"error": str(getattr(e, "message", e))}, status=400)
        except Exception as e:
            return Response({"error": str(e)}, status=500)

    @action(detail=True, methods=["get"])
    def summary(self, request, pk=None):
        """Get detailed summary of sales in this session (X/Z Report data)"""
        try:
            from .selectors import POSSelector

            session = self.get_object()
            data = POSSelector.get_summary(session)
            return Response(data)
        except Exception as e:
            import traceback

            traceback.print_exc()
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=True, methods=["get"])
    def overview(self, request, pk=None):
        """Resumen, ventas, cobros netos y cierre de la sesión (ficha de la sesión POS)."""
        from .pos_session_overview import build_overview

        return Response(build_overview(self.get_object()))

    @action(detail=True, methods=["get"])
    def activity(self, request, pk=None):
        """Línea de tiempo de la sesión, más reciente primero (solo lectura)."""
        from .pos_session_overview import build_activity

        return Response(build_activity(self.get_object()))

    @action(detail=True, methods=["post"])
    def register_manual_movement(self, request, pk=None):
        try:
            from .pos_service import POSService

            session = self.get_object()
            POSService.register_manual_movement_from_request(request, session)
            return Response(
                {
                    "session": POSSessionSerializer(session, context={"request": request}).data,
                    "message": "Movimiento registrado correctamente",
                }
            )
        except APIException:
            raise
        except Exception as e:
            return Response({"error": str(e)}, status=500)


class CheckViewSet(EditPolicyMixin, viewsets.ModelViewSet, AuditHistoryMixin):
    pagination_class = StandardResultsSetPagination
    """CRUD + transiciones de estado para cheques recibidos."""

    from .filters import CheckFilter
    from .models import Check as CheckModel
    from .serializers import CheckSerializer

    serializer_class = CheckSerializer
    action_permissions = {
        "bounce": "treasury.annul_check",
        "void": "treasury.annul_check",
        # Edit via POST → change_*
        "deposit": "treasury.change_check",
        "clear": "treasury.change_check",
    }
    filter_backends = [DjangoFilterBackend, drf_filters.SearchFilter]
    filterset_class = CheckFilter
    search_fields = ["check_number", "drawer_name", "counterparty__name", "bank__name"]

    def get_queryset(self):
        from .models import Check as CheckModel

        qs = CheckModel.objects.select_related(
            "bank", "counterparty", "portfolio_account", "deposit_account", "sale_order"
        )
        return qs.order_by("due_date", "-id")

    def perform_create(self, serializer):
        from .check_service import CheckService

        data = self.request.data
        check = CheckService.receive(
            bank_id=data["bank"],
            check_number=data["check_number"],
            amount=data["amount"],
            issue_date=data["issue_date"],
            due_date=data["due_date"],
            counterparty_id=data.get("counterparty"),
            drawer_name=data.get("drawer_name", ""),
            notes=data.get("notes", ""),
            invoice_id=data.get("invoice"),
            sale_order_id=data.get("sale_order"),
            created_by=self.request.user,
        )
        serializer.instance = check

    @action(detail=True, methods=["post"])
    def deposit(self, request, pk=None):
        from .check_service import CheckService

        check = self.get_object()
        try:
            check = CheckService.deposit(
                check, request.data["deposit_account"], created_by=request.user
            )
        except (ValidationError, TreasuryAccount.DoesNotExist, KeyError) as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(self.get_serializer(check).data)

    @action(detail=True, methods=["post"])
    def clear(self, request, pk=None):
        from .check_service import CheckService

        check = self.get_object()
        try:
            check = CheckService.clear(check)
        except ValidationError as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(self.get_serializer(check).data)

    @action(detail=True, methods=["post"])
    def bounce(self, request, pk=None):
        from .check_service import CheckService

        check = self.get_object()
        try:
            check = CheckService.bounce(
                check, notes=request.data.get("notes", ""), created_by=request.user
            )
        except ValidationError as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(self.get_serializer(check).data)

    @action(detail=True, methods=["post"])
    def void(self, request, pk=None):
        from .check_service import CheckService

        check = self.get_object()
        try:
            check = CheckService.void(check, notes=request.data.get("notes", ""))
        except ValidationError as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(self.get_serializer(check).data)

    @action(detail=False, methods=["get"])
    def portfolio(self, request):
        from .check_service import CheckService

        bank_id = request.query_params.get("bank")
        summary = CheckService.get_portfolio_summary(bank_id=bank_id)
        data = self.get_serializer(summary["checks"], many=True).data
        return Response({"checks": data, "total": summary["total"]})

    @action(detail=False, methods=["get"])
    def in_transit(self, request):
        from .check_service import CheckService

        bank_id = request.query_params.get("bank")
        summary = CheckService.get_in_transit_summary(bank_id=bank_id)
        data = self.get_serializer(summary["checks"], many=True).data
        return Response({"checks": data, "total": summary["total"]})


class TreasuryDashboardViewSet(viewsets.ViewSet):
    """
    Vista consolidada de flujos de efectivo y gestión de tesorería.
    Combina Payments y CashMovements en una sola vista filtrable y provee balances consolidados.
    """

    action_permissions = {
        # get_permissions() overrides this for register_transfer dynamically;
        # the entry is declared here so the coverage test is satisfied (ADR-0104).
        "register_transfer": "treasury.add_treasurymovement",
    }

    def get_permissions(self):
        perm = (
            "treasury.add_treasurymovement"
            if self.action == "register_transfer"
            else "treasury.view_dashboard_treasury"
        )
        return [require_perms(perm)()]

    @action(detail=False, methods=["get"])
    def stats(self, request):
        from .selectors import TreasuryDashboardSelector

        return Response(TreasuryDashboardSelector.get_stats())

    @action(detail=False, methods=["get"])
    def accounts(self, request):
        from .selectors import TreasuryDashboardSelector

        return Response(TreasuryDashboardSelector.list_dashboard_accounts())

    @action(detail=False, methods=["get"])
    def future_maturities(self, request):
        """
        Vencimientos futuros para proyección de flujo de caja (F5.3).
        Query params: days_ahead (default 90), treasury_account (optional).
        """
        from .selectors import TreasuryDashboardSelector

        days = int(request.query_params.get("days_ahead", 90))
        treasury_account_id = request.query_params.get("treasury_account")

        data = TreasuryDashboardSelector.get_future_maturities(
            days=days, treasury_account_id=treasury_account_id
        )
        return Response(data)

    def list(self, request):
        from datetime import date as _date

        from .selectors import TreasuryDashboardSelector
        from .serializers import CashFlowSerializer

        ft = request.query_params.get("flow_type", "all")
        df_str = request.query_params.get("date_from")
        dt_str = request.query_params.get("date_to")
        acc_id = request.query_params.get("treasury_account")
        df = _date.fromisoformat(df_str) if df_str else None
        dt = _date.fromisoformat(dt_str) if dt_str else None
        res = TreasuryDashboardSelector.get_cash_flows(ft, df, dt, acc_id)
        return Response(CashFlowSerializer(res, many=True).data)

    @idempotent_endpoint(scope="treasury.transfer.register")
    @action(detail=False, methods=["post"])
    def register_transfer(self, request):
        try:
            from .services import TreasuryService

            movement = TreasuryService.register_internal_transfer_from_request(request)
            return Response({"message": "Traspaso registrado correctamente", "id": movement.id})
        except Exception as e:
            return Response({"error": str(e)}, status=400)


class TerminalBatchViewSet(EditPolicyMixin, viewsets.ModelViewSet, AuditHistoryMixin):
    pagination_class = StandardResultsSetPagination
    """
    ViewSet for managing Terminal Batches (Settlements).
    """
    action_permissions = {
        "generate_invoice": "billing.add_invoice",
    }

    queryset = (
        TerminalBatch.objects.select_related(
            "provider",
            "settlement_journal_entry",
            "bank_statement_line__statement",
            "supplier_invoice",
        )
        .annotate(payment_count_agg=Count("payments"))
        .order_by("-sales_date", "-created_at")
    )
    serializer_class = TerminalBatchSerializer
    filterset_fields = ["status", "provider", "sales_date"]

    def get_queryset(self):
        qs = super().get_queryset()

        from django.utils.dateparse import parse_date

        if raw := self.request.query_params.get("date_from"):
            if d := parse_date(raw):
                qs = qs.filter(sales_date__gte=d)
        if raw := self.request.query_params.get("date_to"):
            if d := parse_date(raw):
                qs = qs.filter(sales_date__lte=d)
        if self.action in {"list", "retrieve"}:
            # The settlement entry is serialized whole inside each batch.
            qs = qs.prefetch_related(
                "settlement_journal_entry__items__account",
                "settlement_journal_entry__items__partner",
                "settlement_journal_entry__reversal_of",
                "settlement_journal_entry__source_content_type",
                "settlement_journal_entry__source_document",
            )
        return qs

    def create(self, request, *args, **kwargs):
        """
        Custom create to use TerminalBatchService.
        """
        try:
            batch = TerminalBatchService.create_batch_from_request(request)
            return Response(TerminalBatchSerializer(batch).data, status=status.HTTP_201_CREATED)

        except ValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            import traceback

            traceback.print_exc()
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=False, methods=["post"])
    def generate_invoice(self, request):
        try:
            from .services import TerminalBatchService

            invoice = TerminalBatchService.generate_monthly_invoice_from_request(request)
            if not invoice:
                return Response({"message": "No hay lotes para facturar."}, status=404)
            return Response(
                {"message": "Factura generada", "invoice_id": invoice.id, "number": invoice.number},
                status=201,
            )
        except Exception as e:
            return Response({"error": str(e)}, status=400)


# ── F2.11: Créditos bancarios (BankLoan + LoanInstallment) ──────────────────


class BankLoanViewSet(EditPolicyMixin, viewsets.ModelViewSet, AuditHistoryMixin):
    pagination_class = StandardResultsSetPagination
    """CRUD + acciones de lifecycle para créditos bancarios (Fase 2).

    Acciones custom:
      - POST /loans/{id}/disburse/  -> desembolsar (idempotente si ya ACTIVE).
      - POST /loans/{id}/prepay/    -> pago total anticipado.
      - POST /loans/{id}/refinance/ -> marca REFINANCED (no paga, sólo cierra).
      - GET  /loans/{id}/schedule/  -> preview de tabla de amortización sin
        persistir (útil al registrar el crédito).
      - GET  /loans/{id}/amortization_table/ -> tabla persistida con cuotas.
    """
    action_permissions = {
        "disburse": "treasury.post_bankloan",
        "prepay": "treasury.pay_loaninstallment",
    }

    from .models import BankLoan
    from .serializers import BankLoanSerializer as _BLRead

    serializer_class = BankLoanSerializer
    filterset_fields = ["status", "currency", "lender", "amortization_system"]

    def get_queryset(self):
        from .models import BankLoan

        return (
            BankLoan.objects.select_related(
                "lender",
                "disbursement_account",
                "liability_account__account",
                "created_by",
            )
            .prefetch_related("installments")
            .order_by("-start_date", "-id")
        )

    def get_serializer_class(self):
        from .serializers import BankLoanSerializer

        if self.action in ("create", "update", "partial_update"):
            return BankLoanWriteSerializer
        return BankLoanSerializer

    def perform_create(self, serializer):
        from django.core.exceptions import ValidationError as DjangoValidationError
        from rest_framework.exceptions import ValidationError

        from .loan_service import LoanService

        try:
            self._just_created = LoanService.create_loan_from_request(
                self.request.user, serializer.validated_data
            )
        except DjangoValidationError as e:
            raise ValidationError(
                e.message_dict if hasattr(e, "message_dict") else e.messages
            ) from e

    def create(self, request, *args, **kwargs):
        write_serializer = self.get_serializer(data=request.data)
        write_serializer.is_valid(raise_exception=True)
        self.perform_create(write_serializer)
        read_serializer = BankLoanSerializer(self._just_created, context={"request": request})
        return Response(read_serializer.data, status=status.HTTP_201_CREATED)

    def perform_update(self, serializer):
        from django.core.exceptions import ValidationError as DjangoValidationError

        try:
            super().perform_update(serializer)
        except DjangoValidationError as e:
            raise drf_serializers.ValidationError(
                e.message_dict if hasattr(e, "message_dict") else e.messages
            ) from e

    @action(detail=True, methods=["post"])
    def disburse(self, request, pk=None):
        from .loan_service import LoanService

        payload = DisburseLoanActionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        try:
            loan = LoanService.disburse_from_request(
                request, self.get_object(), payload.validated_data
            )
            loan = self.get_queryset().get(pk=loan.pk)
            return Response(self.get_serializer(loan).data)
        except ValidationError as e:
            return Response({"detail": str(e)}, status=400)

    @action(detail=True, methods=["post"])
    def prepay(self, request, pk=None):
        from .loan_service import LoanService

        payload = PrepayLoanActionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        try:
            loan = LoanService.prepay_from_request(
                request, self.get_object(), payload.validated_data
            )
            loan = self.get_queryset().get(pk=loan.pk)
            return Response(self.get_serializer(loan).data)
        except ValidationError as e:
            return Response({"detail": str(e)}, status=400)

    @action(detail=True, methods=["get"])
    def schedule(self, request, pk=None):
        from .loan_service import LoanService

        loan = self.get_object()
        data = LoanService.preview_schedule(loan=loan)
        return Response(data)

    @action(detail=True, methods=["get"])
    def amortization_table(self, request, pk=None):
        loan = self.get_object()
        return Response(self.get_serializer(loan).data)


class CreditLineViewSet(viewsets.ModelViewSet, AuditHistoryMixin):
    pagination_class = StandardResultsSetPagination
    """
    CRUD para Líneas de Crédito (sobregiro) asociadas a cuentas corrientes.

    `used_amount` se calcula desde los TreasuryMovements tipo
    CREDIT_LINE_DRAW/CREDIT_LINE_REPAY.
    """

    from .models import CreditLine as CreditLineModel

    queryset = CreditLineModel.objects.select_related("treasury_account", "created_by").all()
    filterset_fields = ["status", "currency", "treasury_account"]
    search_fields = ["code", "treasury_account__name"]
    ordering_fields = ["credit_limit", "valid_from", "valid_until"]

    def get_queryset(self):
        qs = super().get_queryset()
        if self.action in {"list", "retrieve"}:
            qs = annotate_credit_line_usage(qs)
        qs = apply_archivo_is_active_filter(qs, self.request, self.action)
        treasury_account_id = self.request.query_params.get("treasury_account_id")
        if treasury_account_id:
            qs = qs.filter(treasury_account_id=treasury_account_id)
        bank_id = self.request.query_params.get("bank_id")
        if bank_id:
            qs = qs.filter(treasury_account__bank_id=bank_id)
        return qs

    def destroy(self, request, *args, **kwargs):
        # Archivo pattern: hard DELETE not allowed, use PATCH is_active=false to archive
        return Response(
            {
                "detail": (
                    "Hard delete not allowed for CreditLines. Use PATCH is_active=false to archive."
                )
            },
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return CreditLineWriteSerializer
        return CreditLineSerializer

    @action(detail=True, methods=["get"])
    def overview(self, request, pk=None):
        """Detalle enriquecido con movimientos CREDIT_LINE_DRAW/REPAY asociados."""
        credit_line = self.get_object()
        from .serializers import TreasuryMovementSerializer

        movements = credit_line.movements.select_related(
            "from_account",
            "to_account",
            "credit_line",
        ).order_by("-date")[:50]
        return Response(
            {
                "credit_line": CreditLineSerializer(credit_line, context={"request": request}).data,
                "movements": TreasuryMovementSerializer(
                    movements, many=True, context={"request": request}
                ).data,
            }
        )


class LoanInstallmentViewSet(EditPolicyMixin, viewsets.ModelViewSet):
    pagination_class = StandardResultsSetPagination
    """Listado y pago de cuotas. Creación/edición no expuestas (se generan
    vía `BankLoan.generate_schedule` y se cierran vía acciones de pago)."""
    action_permissions = {
        "pay": "treasury.pay_loaninstallment",
    }

    from .models import LoanInstallment

    serializer_class = LoanInstallmentSerializer
    filterset_fields = ["status", "loan"]
    http_method_names = ["get", "post", "head", "options"]  # sin PUT/DELETE

    def get_queryset(self):
        from .models import LoanInstallment

        return LoanInstallment.objects.select_related(
            "loan", "loan__lender", "payment_movement"
        ).order_by("loan", "number")

    @action(detail=True, methods=["post"])
    def pay(self, request, pk=None):
        from .loan_service import LoanService

        try:
            inst = LoanService.pay_installment_from_request(request, self.get_object())
            return Response(self.get_serializer(inst).data)
        except ValidationError as e:
            return Response({"detail": str(e)}, status=400)


# ── F3.5: Tarjeta de crédito propia — estados de cuenta ─────────────────────


class CreditCardStatementViewSet(EditPolicyMixin, viewsets.ModelViewSet, AuditHistoryMixin):
    pagination_class = StandardResultsSetPagination
    """CRUD + acciones de lifecycle para estados de cuenta de tarjeta de crédito propia.

    Acciones custom:
      - POST /card-statements/{id}/pay/          -> pagar desde una cuenta bancaria.
      - POST /card-statements/{id}/apply-charges/ -> imputar interés/comisiones.
      - POST /card-statements/{id}/cancel/       -> anular un statement OPEN.
    """
    action_permissions = {
        "pay": "treasury.pay_creditcardstatement",
        "cancel": "treasury.cancel_creditcardstatement",
        "reverse": "treasury.reverse_creditcardstatement",
        # Edit via POST → change_*
        "apply_charges": "treasury.change_creditcardstatement",
        "reapply_charges": "treasury.change_creditcardstatement",
        "recalculate": "treasury.change_creditcardstatement",
        "add_charge": "treasury.change_creditcardstatement",
        "update_charge": "treasury.change_creditcardstatement",
        "delete_charge": "treasury.change_creditcardstatement",
        "bill_charges": "treasury.change_creditcardstatement",
    }

    from .models import CreditCardStatement

    serializer_class = CreditCardStatementSerializer
    filterset_fields = ["status", "card_account", "period_year", "period_month"]

    def get_queryset(self):
        from .models import CreditCardStatement

        qs = CreditCardStatement.objects.select_related(
            "card_account", "payment_account", "payment_movement", "created_by"
        ).order_by("-period_year", "-period_month", "-id")
        bank_id = self.request.query_params.get("bank")
        if bank_id:
            qs = qs.filter(card_account__bank_id=bank_id)
        return qs

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return CreditCardStatementWriteSerializer
        return CreditCardStatementSerializer

    def perform_create(self, serializer):
        from django.core.exceptions import ValidationError as DjangoValidationError

        try:
            stmt = serializer.save(created_by=self.request.user)
        except DjangoValidationError as e:
            raise drf_serializers.ValidationError(
                e.message_dict if hasattr(e, "message_dict") else e.messages
            ) from e
        self._just_created = stmt

    def create(self, request, *args, **kwargs):
        write_serializer = self.get_serializer(data=request.data)
        write_serializer.is_valid(raise_exception=True)
        self.perform_create(write_serializer)
        read_serializer = CreditCardStatementSerializer(
            self._just_created, context={"request": request}
        )
        return Response(read_serializer.data, status=status.HTTP_201_CREATED)

    def perform_update(self, serializer):
        from django.core.exceptions import ValidationError as DjangoValidationError

        try:
            super().perform_update(serializer)
        except DjangoValidationError as e:
            raise drf_serializers.ValidationError(
                e.message_dict if hasattr(e, "message_dict") else e.messages
            ) from e

    @action(detail=True, methods=["post"])
    def pay(self, request, pk=None):
        from .card_service import CardService

        try:
            stmt = CardService.pay_statement_from_request(request, self.get_object())
            return Response(self.get_serializer(stmt).data)
        except ValidationError as e:
            return Response({"detail": str(e)}, status=400)

    @action(detail=True, methods=["post"], url_path="apply-charges")
    def apply_charges(self, request, pk=None):
        from .card_service import CardService

        try:
            stmt = CardService.apply_charges_from_request(request, self.get_object())
            return Response(self.get_serializer(stmt).data)
        except ValidationError as e:
            return Response({"detail": str(e)}, status=400)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        from .card_service import CardService

        stmt = self.get_object()
        notes = request.data.get("notes", "")
        try:
            stmt = CardService.cancel_statement(stmt, notes=notes)
        except ValidationError as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        stmt.refresh_from_db()
        return Response(self.get_serializer(stmt).data)

    @action(detail=True, methods=["post"], url_path="recalculate")
    def recalculate(self, request, pk=None):
        """Recalcula `billed_amount` agregando los OUTBOUND del período (Gap 1.2)."""
        from .card_service import CardService

        stmt = self.get_object()
        try:
            CardService.recalculate_billed_amount(stmt)
        except ValidationError as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        stmt.refresh_from_db()
        return Response(self.get_serializer(stmt).data)

    @action(detail=True, methods=["post"], url_path="reapply-charges")
    def reapply_charges(self, request, pk=None):
        from .card_service import CardService

        try:
            stmt = CardService.reapply_charges_from_request(request, self.get_object())
            return Response(self.get_serializer(stmt).data)
        except ValidationError as e:
            return Response({"detail": str(e)}, status=400)

    @action(detail=False, methods=["get"], url_path="unbilled-charges")
    def unbilled_charges(self, request):
        from datetime import date as _date

        from .selectors import CardSelector

        acc_id = request.query_params.get("card_account")
        bank_id = request.query_params.get("bank")
        c_date_str = request.query_params.get("cut_off_date")
        c_date = _date.fromisoformat(c_date_str) if c_date_str else None
        return Response(
            CardSelector.get_unbilled_charges_data(
                int(acc_id) if acc_id else None,
                c_date,
                bank_id=int(bank_id) if bank_id else None,
            )
        )

    @action(detail=False, methods=["post"], url_path="add-charge")
    def add_charge(self, request):
        """Agrega un cargo no facturado a una tarjeta de crédito."""
        from .card_service import CardService

        try:
            data = CardService.add_unbilled_charge_from_payload(request.data, request.user)
            return Response(data, status=status.HTTP_201_CREATED)
        except ValidationError as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=False, methods=["post"], url_path="update-charge")
    def update_charge(self, request):
        from .card_service import CardService

        try:
            data = CardService.update_charge_from_request(request)
            return Response(
                {
                    "id": data["id"],
                    "amount": str(data["amount"]),
                    "date": data["date"],
                    "charge_type": data["charge_type"],
                    "charge_type_display": data["charge_type_display"],
                    "description": data.get("description", ""),
                    "reference": "",
                    "source": "pending",
                    "from_account_name": None,
                    "partner_name": None,
                }
            )
        except ValidationError as e:
            return Response({"detail": str(e)}, status=400)

    @action(detail=False, methods=["post"], url_path="delete-charge")
    def delete_charge(self, request):
        from .card_service import CardService

        try:
            CardService.delete_charge_from_request(request)
            return Response(status=204)
        except ValidationError as e:
            return Response({"detail": str(e)}, status=400)

    @action(detail=False, methods=["post"], url_path="bill-charges")
    def bill_charges(self, request):
        """Factura los cargos no facturados de una tarjeta de crédito."""
        from .card_service import CardService

        try:
            result = CardService.bill_charges_from_payload(request.data, request.user)
            return Response(result, status=status.HTTP_201_CREATED)
        except ValidationError as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=False, methods=["get"])
    def analytics(self, request):
        from .card_analytics import CardAnalyticsService

        acc_id = request.query_params.get("card_account")
        months = int(request.query_params.get("months", "12"))
        gran = request.query_params.get("granularity", "month")
        return Response(CardAnalyticsService.get_consolidated_hub_data(acc_id, months, gran))

    @action(detail=True, methods=["get"], url_path="charges")
    def charges(self, request, pk=None):
        from .selectors import CardSelector

        return Response(CardSelector.get_statement_charges(self.get_object()))

    @action(detail=True, methods=["post"], url_path="reverse")
    def reverse(self, request, pk=None):
        # Reversa contablemente cargos + pago y anula el statement (Gap 1.6, ADR-37). Equivalente a cancel con limpieza contable transaccional. Refresca saldos de la tarjeta y banco.
        from .card_service import CardService

        stmt = self.get_object()
        notes = request.data.get("notes", "") or ""
        try:
            stmt = CardService.reverse_statement(stmt, notes=notes)
        except ValidationError as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        stmt.refresh_from_db()
        return Response(self.get_serializer(stmt).data)


class TerminalSyncSettingsViewSet(viewsets.GenericViewSet):
    """Configuración singleton de la sincronización de ventas de terminal (solo ``current``)."""

    queryset = TerminalSyncSettings.objects.all()
    serializer_class = TerminalSyncSettingsSerializer
    action_permissions = {"current": None}

    def get_permissions(self):
        if self.action == "current":
            verb = "view" if self.request.method in ("GET", "HEAD", "OPTIONS") else "change"
            return [require_perms(f"treasury.{verb}_terminalsyncsettings")()]
        return super().get_permissions()

    @action(detail=False, methods=["get", "put", "patch"])
    def current(self, request):
        settings = TerminalSyncSettings.get_settings()
        context = {**self.get_serializer_context(), "last_run": last_terminal_sync_run()}
        if request.method == "GET":
            return Response(TerminalSyncSettingsSerializer(settings, context=context).data)
        serializer = TerminalSyncSettingsSerializer(
            settings, data=request.data, partial=request.method == "PATCH", context=context
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class TerminalSaleViewSet(viewsets.ReadOnlyModelViewSet):
    """Ventas de terminal sincronizadas (solo lectura)."""

    pagination_class = StandardResultsSetPagination
    queryset = TerminalSale.objects.none()  # permisos por modelo; datos en get_queryset

    def get_queryset(self):
        if self.action == "retrieve":
            return terminal_sales_queryset({})
        filters = TerminalSaleFilterSerializer(data=self.request.query_params)
        filters.is_valid(raise_exception=True)
        return terminal_sales_queryset(filters.validated_data)

    def get_serializer_class(self):
        return TerminalSaleSerializer if self.action == "retrieve" else TerminalSaleListSerializer

    @action(detail=False, methods=["get"])
    def summary(self, request):
        return Response(terminal_sales_summary(self.get_queryset()))


class TerminalSyncRunViewSet(
    mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    """Historial de ejecuciones de sincronización y disparo manual."""

    pagination_class = StandardResultsSetPagination
    queryset = TerminalSyncRun.objects.none()
    serializer_class = TerminalSyncRunSerializer
    action_permissions = {
        "sync": "treasury.add_terminalsyncrun",
        "sales": ("treasury.view_terminalsyncrun", "treasury.view_terminalsale"),
    }

    def get_queryset(self):
        if self.action != "list":
            return terminal_sync_runs_queryset({})
        filters = TerminalSyncRunFilterSerializer(data=self.request.query_params)
        filters.is_valid(raise_exception=True)
        return terminal_sync_runs_queryset(filters.validated_data)

    @action(detail=True, methods=["get"])
    def sales(self, request, pk=None):
        """Ventas que trajo esta importación: nuevas, actualizadas o sin cambios."""
        filters = TerminalSyncRunSaleFilterSerializer(data=request.query_params)
        filters.is_valid(raise_exception=True)
        rows = terminal_sync_run_sales_queryset(self.get_object(), filters.validated_data)
        page = self.paginate_queryset(rows)
        return self.get_paginated_response(TerminalSyncRunSaleSerializer(page, many=True).data)

    @idempotent_endpoint(scope="treasury.terminal_sync.manual")
    @action(detail=False, methods=["post"])
    def sync(self, request):
        from . import terminal_sync_service
        from .tasks import sync_terminal_run

        body = TerminalManualSyncSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            runs = terminal_sync_service.start_manual_runs(
                request.user,
                body.validated_data.get("start_date"),
                body.validated_data.get("end_date"),
            )
        except ValidationError as e:
            return Response({"detail": " ".join(e.messages)}, status=status.HTTP_400_BAD_REQUEST)
        terminal_sync_service.enqueue_runs(runs, sync_terminal_run.delay)
        return Response(self.get_serializer(runs, many=True).data, status=status.HTTP_202_ACCEPTED)


class TerminalSettlementViewSet(viewsets.ReadOnlyModelViewSet):
    """Abonos de terminal agrupados por ID de abono (ADR-0224).

    Se arman solos tras cada sincronización; aquí se confirman, anulan o registran a mano.
    """

    pagination_class = StandardResultsSetPagination
    queryset = TerminalSettlement.objects.none()  # permisos por modelo; datos en get_queryset
    action_permissions = {
        "confirm": "treasury.confirm_terminalsettlement",
        "cancel": "treasury.cancel_terminalsettlement",
        "reopen": "treasury.reopen_terminalsettlement",
        "manual": "treasury.add_terminalsettlement",
        "invoice_preview": ("treasury.view_terminalsettlement",),
        "invoice": "billing.add_invoice",
        "unsettled_sales": ("treasury.view_terminalsettlement", "treasury.view_terminalsale"),
    }

    def get_queryset(self):
        if self.action == "list":
            filters = TerminalSettlementFilterSerializer(data=self.request.query_params)
            filters.is_valid(raise_exception=True)
            return terminal_settlements_queryset(filters.validated_data)
        return terminal_settlement_detail_queryset()

    def get_serializer_class(self):
        if self.action == "list":
            return TerminalSettlementSerializer
        return TerminalSettlementDetailSerializer

    def _detail(self, settlement):
        fresh = terminal_settlement_detail_queryset().get(pk=settlement.pk)
        return Response(TerminalSettlementDetailSerializer(fresh).data)

    @action(detail=True, methods=["post"])
    def confirm(self, request, pk=None):
        data = TerminalSettlementConfirmSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        settlement = confirm_settlement(
            self.get_object(), request.user, data.validated_data.get("payment_method")
        )
        return self._detail(settlement)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        data = TerminalSettlementCancelSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        reason = data.validated_data.get("reason", "")
        return self._detail(cancel_settlement(self.get_object(), request.user, reason))

    @action(detail=True, methods=["post"])
    def reopen(self, request, pk=None):
        """Revierte la confirmación y recalcula el abono (pagos tardíos, ventas anuladas)."""
        data = TerminalSettlementReopenSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        settlement = reopen_settlement(
            self.get_object(), request.user, data.validated_data["reason"]
        )
        return self._detail(settlement)

    @action(detail=False, methods=["post"])
    def manual(self, request):
        data = TerminalSettlementManualSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        v = data.validated_data
        settlement = create_manual_settlement(
            v["provider"],
            v["settlement_date"],
            v["sales"],
            request.user,
            commission_amount=v.get("commission_amount"),
            notes=v.get("notes", ""),
        )
        return Response(self._detail(settlement).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=["get"], url_path="invoice-preview")
    def invoice_preview(self, request):
        """Totales del mes (por fecha de abono) para cuadrar contra el DTE de comisiones."""
        period = TerminalSettlementInvoicePeriodSerializer(data=request.query_params)
        period.is_valid(raise_exception=True)
        p = period.validated_data
        totals = invoice_preview(p["provider"], p["year"], p["month"])
        return Response(TerminalSettlementInvoicePreviewSerializer(totals).data)

    @action(detail=False, methods=["post"])
    def invoice(self, request):
        """Registra el DTE mensual de comisiones y cancela la puente de los abonos del mes."""
        data = TerminalSettlementInvoiceSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        v = data.validated_data
        result = create_commission_invoice_from_request(v, request.user)
        return Response(result, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=["get"], url_path="unsettled-sales")
    def unsettled_sales(self, request):
        """Ventas con tarjeta que no están en ningún abono vigente (para el registro manual)."""
        filters = UnsettledTerminalSalesFilterSerializer(data=request.query_params)
        filters.is_valid(raise_exception=True)
        f = filters.validated_data
        qs = unsettled_terminal_sales_queryset(f["provider"], f.get("date_from"), f.get("date_to"))
        page = self.paginate_queryset(qs)
        return self.get_paginated_response(TerminalSaleListSerializer(page, many=True).data)


class TerminalSettlementAdjustmentViewSet(viewsets.ReadOnlyModelViewSet):
    """Mesa de ajustes de abonos (ADR-0224, fase 3): incidencias de abonos confirmados.

    Las abre el recálculo de abonos; aquí se resuelven (venta anulada descontada por TUU)
    o se descartan con motivo. Un pago tardío se resuelve reabriendo su abono.
    """

    pagination_class = StandardResultsSetPagination
    queryset = TerminalSettlementAdjustment.objects.none()
    action_permissions = {
        "resolve": "treasury.resolve_terminalsettlementadjustment",
        "dismiss": "treasury.resolve_terminalsettlementadjustment",
    }

    def get_queryset(self):
        filters = TerminalSettlementAdjustmentFilterSerializer(data=self.request.query_params)
        filters.is_valid(raise_exception=True)
        return terminal_settlement_adjustments_queryset(
            filters.validated_data if self.action == "list" else {}
        )

    def get_serializer_class(self):
        return TerminalSettlementAdjustmentSerializer

    def _detail(self, adjustment):
        fresh = terminal_settlement_adjustments_queryset({}).get(pk=adjustment.pk)
        return Response(TerminalSettlementAdjustmentSerializer(fresh).data)

    @action(detail=True, methods=["post"])
    def resolve(self, request, pk=None):
        """La venta anulada se descontó en un abono posterior: registra asiento y egreso."""
        data = TerminalSettlementAdjustmentResolveSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        v = data.validated_data
        adjustment = resolve_reversed_sale(
            self.get_object(),
            request.user,
            v["applied_settlement"],
            amount=v.get("amount"),
            notes=v.get("notes", ""),
        )
        return self._detail(adjustment)

    @action(detail=True, methods=["post"])
    def dismiss(self, request, pk=None):
        data = TerminalSettlementAdjustmentDismissSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        adjustment = dismiss_adjustment(
            self.get_object(), request.user, data.validated_data["notes"]
        )
        return self._detail(adjustment)
