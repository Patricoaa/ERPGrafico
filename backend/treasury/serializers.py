from decimal import Decimal

from django.utils.functional import cached_property
from rest_framework import serializers

from accounting.models import Account
from core.crypto import CryptoError
from core.fiscal_match import FiscalMatchStatus
from core.serializers.fiscal_match import FiscalMatchRefSerializer
from core.serializers.mixins import EditLockDetailMixin, FrozenFieldsField, IsEditableField

from .models import (
    Bank,
    BankStatement,
    BankStatementLine,
    Check,
    PaymentMethod,
    PaymentTerminalDevice,
    PaymentTerminalProvider,
    POSSessionAudit,
    POSTerminal,
    ReconciliationSettings,
    TerminalSale,
    TerminalSalePayout,
    TerminalSettlement,
    TerminalSettlementAdjustment,
    TerminalSyncRun,
    TerminalSyncRunSale,
    TerminalSyncSettings,
    TreasuryAccount,
    TreasuryMovement,
)
from .pos_lock import PosSessionLockedField
from .terminal_sync_service import find_provider_with_same_key

# Remove top-level import to avoid circular dependency
# from accounting.serializers import JournalEntrySerializer


class BankSerializer(EditLockDetailMixin, serializers.ModelSerializer):
    account_executives_details = serializers.SerializerMethodField()

    class Meta:
        model = Bank
        fields = [
            "id",
            "name",
            "code",
            "swift_code",
            "is_active",
            "account_executives",
            "account_executives_details",
            "created_at",
            "updated_at",
        ]

    def get_account_executives_details(self, obj):
        from contacts.serializers import ContactTinySerializer

        return ContactTinySerializer(obj.account_executives.all(), many=True).data


class BankOptionSerializer(serializers.ModelSerializer):
    """Banco como opción de selector (ADR-0124): sin ejecutivos ni datos de contacto."""

    class Meta:
        model = Bank
        fields = ["id", "name", "code", "is_active"]
        read_only_fields = fields


class _OnboardingItemSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    currency = serializers.CharField(max_length=3, default="CLP")
    account = serializers.PrimaryKeyRelatedField(queryset=Account.objects.all())


class OnboardingAccountSerializer(_OnboardingItemSerializer):
    account_number = serializers.CharField(max_length=50)
    tenders = serializers.ListField(
        child=serializers.ChoiceField(choices=["TRANSFER", "CHECK", "DEBIT_CARD"]),
        required=False,
    )


class OnboardingCardSerializer(_OnboardingItemSerializer):
    card_number = serializers.CharField(max_length=50)
    credit_limit = serializers.DecimalField(
        max_digits=18, decimal_places=2, min_value=Decimal("0"), required=False, allow_null=True
    )


class BankOnboardingSerializer(serializers.Serializer):
    """Banco nuevo con sus cuentas corrientes y tarjetas, para crearlo de una vez (ADR-0213)."""

    name = serializers.CharField(max_length=100)
    code = serializers.CharField(max_length=20, required=False, allow_blank=True)
    swift_code = serializers.CharField(max_length=11, required=False, allow_blank=True)
    accounts = OnboardingAccountSerializer(many=True, required=False)
    cards = OnboardingCardSerializer(many=True, required=False)


class PaymentMethodSerializer(EditLockDetailMixin, serializers.ModelSerializer):
    frozen_fields = FrozenFieldsField()
    pos_session_locked = PosSessionLockedField()
    method_type_display = serializers.CharField(source="get_method_type_display", read_only=True)
    treasury_account_name = serializers.CharField(source="treasury_account.name", read_only=True)

    # Ensure it's writable as ID
    treasury_account = serializers.PrimaryKeyRelatedField(
        queryset=TreasuryAccount.objects.all(), required=True
    )

    # Computed: true solo para CARD_TERMINAL con device vinculado — activa flujo TUU automatizado en POS
    is_terminal_integration = serializers.SerializerMethodField()
    settlement_account_name = serializers.CharField(
        source="effective_settlement_account.name", read_only=True, allow_null=True
    )

    def get_is_terminal_integration(self, obj):
        return obj.is_integrated

    class Meta:
        model = PaymentMethod
        fields = "__all__"


class TreasuryAccountSerializer(EditLockDetailMixin, serializers.ModelSerializer):
    frozen_fields = FrozenFieldsField()
    pos_session_locked = PosSessionLockedField()
    account_name = serializers.CharField(source="account.name", read_only=True)
    account_code = serializers.CharField(source="account.code", read_only=True)
    bank_name = serializers.CharField(source="bank.name", read_only=True, allow_null=True)
    account_type_display = serializers.CharField(source="get_account_type_display", read_only=True)
    is_system_managed = serializers.SerializerMethodField()

    current_balance = serializers.DecimalField(max_digits=20, decimal_places=0, read_only=True)
    available_liquidity = serializers.DecimalField(max_digits=20, decimal_places=0, read_only=True)
    credit_limit = serializers.DecimalField(
        max_digits=18, decimal_places=2, required=False, allow_null=True
    )
    available_credit = serializers.SerializerMethodField(read_only=True)
    payment_methods = PaymentMethodSerializer(many=True, read_only=True)

    def get_available_credit(self, obj):
        val = obj.available_credit
        return float(val) if val is not None else None

    terminal_providers = serializers.SerializerMethodField()

    def get_is_system_managed(self, obj):
        return obj.account_type in TreasuryAccount._NON_CASH_EQUIVALENT_TYPES

    def get_terminal_providers(self, obj):
        return [
            {
                "id": p.id,
                "name": p.name,
                "provider_type": p.provider_type,
                "provider_type_display": p.get_provider_type_display(),
                "supplier": p.supplier_id,
                "receivable_account": p.receivable_account_id,
                "commission_expense_account": p.commission_expense_account_id,
                "commission_iva_account": p.commission_iva_account_id,
                "bank_treasury_account": p.bank_treasury_account_id,
                "bank_treasury_account_name": p.bank_treasury_account.name
                if p.bank_treasury_account_id
                else None,
            }
            for p in obj.terminal_providers.all()
        ]

    reconciliation_settings = serializers.SerializerMethodField()

    @cached_property
    def _reconciliation_settings_data(self):
        # One global configuration for every account: read and serialized once per response.
        from .models import ReconciliationSettings

        return ReconciliationSettingsSerializer(ReconciliationSettings.get_for_account()).data

    def get_reconciliation_settings(self, obj):
        return self._reconciliation_settings_data

    class Meta:
        model = TreasuryAccount
        fields = [
            "frozen_fields",
            "pos_session_locked",
            "id",
            "name",
            "code",
            "currency",
            "account",
            "account_name",
            "account_code",
            "account_type",
            "account_type_display",
            "bank",
            "bank_name",
            "account_number",
            "card_number",
            "credit_limit",
            "available_credit",
            "allows_cash",
            "allows_card",
            "allows_transfer",
            "allows_check",
            "is_system_managed",
            "current_balance",
            "available_liquidity",
            "payment_methods",
            "default_bank_format",
            "reconciliation_settings",
            "terminal_providers",
            "is_active",
        ]


class POSTerminalSerializer(EditLockDetailMixin, serializers.ModelSerializer):
    pos_session_locked = PosSessionLockedField()
    # Computed field (read-only)
    allowed_payment_method_types = serializers.SerializerMethodField()

    # Nested serialization for reading (detailed account info)
    allowed_treasury_accounts = TreasuryAccountSerializer(many=True, read_only=True)

    # Write field (just IDs)
    allowed_treasury_account_ids = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=TreasuryAccount.objects.all(),
        source="allowed_treasury_accounts",
        required=False,
        write_only=True,
    )

    # New Granular Payment Methods
    allowed_payment_methods = PaymentMethodSerializer(many=True, read_only=True)
    allowed_payment_method_ids = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=PaymentMethod.objects.all(),
        source="allowed_payment_methods",
        required=False,
        write_only=True,
    )

    # Support for default account
    default_treasury_account = serializers.PrimaryKeyRelatedField(
        queryset=TreasuryAccount.objects.all(), required=False, allow_null=True
    )

    default_treasury_account_name = serializers.CharField(
        source="default_treasury_account.name", read_only=True, allow_null=True
    )
    default_treasury_account_code = serializers.CharField(
        source="default_treasury_account.code", read_only=True, allow_null=True
    )
    default_treasury_account_balance = serializers.DecimalField(
        source="default_treasury_account.current_balance",
        max_digits=20,
        decimal_places=0,
        read_only=True,
        allow_null=True,
    )

    payment_terminal_device_name = serializers.CharField(
        source="payment_terminal_device.name", read_only=True, allow_null=True
    )

    class Meta:
        model = POSTerminal
        fields = [
            "pos_session_locked",
            "id",
            "name",
            "code",
            "location",
            "is_active",
            "default_treasury_account",
            "default_treasury_account_name",
            "default_treasury_account_code",
            "default_treasury_account_balance",
            "allowed_treasury_accounts",  # Read (full objects)
            "allowed_treasury_account_ids",  # Write (only IDs)
            "allowed_payment_methods",  # Read (full objects)
            "allowed_payment_method_ids",  # Write (only IDs)
            "allowed_payment_method_types",  # Computed types
            "payment_terminal_device",
            "payment_terminal_device_name",
            "serial_number",
            "ip_address",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]

    def get_allowed_payment_method_types(self, obj):
        """
        Returns the computed list of allowed payment method TYPES.
        """
        return obj.allowed_payment_method_types

    def validate(self, attrs):
        from .validators import TerminalValidator

        return TerminalValidator.validate_pos_terminal(self.instance, attrs)


class PaymentAllocationSerializer(serializers.ModelSerializer):
    invoice_display_id = serializers.CharField(
        source="invoice.display_id", read_only=True, allow_null=True
    )
    sale_order_display_id = serializers.CharField(
        source="sale_order.display_id", read_only=True, allow_null=True
    )
    purchase_order_display_id = serializers.CharField(
        source="purchase_order.display_id", read_only=True, allow_null=True
    )
    bank_statement_line_display = serializers.CharField(
        source="bank_statement_line.description", read_only=True, allow_null=True
    )
    created_by_name = serializers.CharField(
        source="created_by.username", read_only=True, allow_null=True
    )

    class Meta:
        from .models import PaymentAllocation

        model = PaymentAllocation
        fields = [
            "id",
            "treasury_movement",
            "amount",
            "notes",
            "invoice",
            "invoice_display_id",
            "sale_order",
            "sale_order_display_id",
            "purchase_order",
            "purchase_order_display_id",
            "bank_statement_line",
            "bank_statement_line_display",
            "created_at",
            "created_by",
            "created_by_name",
        ]
        read_only_fields = ["created_at", "created_by"]


def _movement_partner(obj):
    """Counterparty of a movement: explicit contact, else the related document's contact."""
    if obj.contact:
        return obj.contact
    if obj.invoice:
        if obj.invoice.contact:
            return obj.invoice.contact
        if obj.invoice.sale_order_id and obj.invoice.sale_order.customer:
            return obj.invoice.sale_order.customer
        if obj.invoice.purchase_order_id and obj.invoice.purchase_order.supplier:
            return obj.invoice.purchase_order.supplier
    if obj.sale_order_id and obj.sale_order.customer:
        return obj.sale_order.customer
    if obj.purchase_order_id and obj.purchase_order.supplier:
        return obj.purchase_order.supplier
    return None


def _movement_partner_name(obj) -> str:
    if obj.terminal_batch:
        contact_prefix = obj.contact.name if obj.contact else "Liquidación"
        return f"{contact_prefix} (Lote: {obj.terminal_batch.display_id})"
    partner = _movement_partner(obj)
    return partner.name if partner else "Particular"


def _movement_partner_id(obj):
    if obj.terminal_batch:
        return obj.contact_id
    partner = _movement_partner(obj)
    return partner.id if partner else None


class TreasuryMovementListSerializer(serializers.ModelSerializer):
    """Optimized serializer for Treasury Movement list views.

    Includes the treasury-account path and counterparty because the list card/table render
    origin → destination (ADR-0087); without them the UI fell back to generic labels.
    """

    account_name = serializers.CharField(source="account.name", read_only=True)
    from_account_name = serializers.CharField(
        source="from_account.name", read_only=True, allow_null=True
    )
    to_account_name = serializers.CharField(
        source="to_account.name", read_only=True, allow_null=True
    )
    payment_method_display = serializers.CharField(
        source="get_payment_method_display", read_only=True
    )
    movement_type_display = serializers.CharField(
        source="get_movement_type_display", read_only=True
    )
    partner_name = serializers.SerializerMethodField()
    partner_id = serializers.SerializerMethodField()
    display_id = serializers.CharField(read_only=True)
    status = serializers.SerializerMethodField()

    def get_status(self, obj):
        if obj.is_reconciled:
            return "RECONCILED"
        if obj.is_pending_registration:
            return "PENDING"
        return "POSTED"

    def get_partner_name(self, obj):
        return _movement_partner_name(obj)

    def get_partner_id(self, obj):
        return _movement_partner_id(obj)

    class Meta:
        model = TreasuryMovement
        fields = [
            "id",
            "display_id",
            "account",
            "account_name",
            "amount",
            "date",
            "movement_type",
            "movement_type_display",
            "payment_method",
            "payment_method_display",
            "status",
            "is_reconciled",
            "is_pending_registration",
            "created_at",
            "from_account",
            "from_account_name",
            "to_account",
            "to_account_name",
            "partner_name",
            "partner_id",
        ]


class TreasuryMovementWriteSerializer(serializers.ModelSerializer):
    """Optimized serializer for create and update views."""

    class Meta:
        model = TreasuryMovement
        fields = [
            "id",
            "account",
            "from_account",
            "to_account",
            "amount",
            "date",
            "movement_type",
            "payment_method",
            "payment_method_new",
            "contact",
            "invoice",
            "sale_order",
            "purchase_order",
            "justify_reason",
            "notes",
            "terminal_batch",
            "card_purchase_group",
            "bank_statement_line",
            "is_reconciled",
            "is_pending_registration",
        ]
        read_only_fields = ["is_reconciled", "is_pending_registration"]


class TreasuryMovementSerializer(serializers.ModelSerializer):
    is_editable = IsEditableField()
    partner_name = serializers.SerializerMethodField()
    partner_id = serializers.SerializerMethodField()
    account_name = serializers.CharField(source="account.name", read_only=True)
    payment_method_display = serializers.CharField(
        source="get_payment_method_display", read_only=True
    )
    movement_type_display = serializers.CharField(
        source="get_movement_type_display", read_only=True
    )
    payment_type = serializers.CharField(source="movement_type", read_only=True)
    # Helper to distinguish direction in transfers
    is_inbound = serializers.SerializerMethodField()
    # Account Names
    from_account_name = serializers.CharField(
        source="from_account.name", read_only=True, allow_null=True
    )
    from_account_account_id = serializers.IntegerField(
        source="from_account.account.id", read_only=True, allow_null=True
    )
    from_account_code = serializers.CharField(
        source="from_account.account.code", read_only=True, allow_null=True
    )
    to_account_name = serializers.CharField(
        source="to_account.name", read_only=True, allow_null=True
    )
    to_account_account_id = serializers.IntegerField(
        source="to_account.account.id", read_only=True, allow_null=True
    )
    to_account_code = serializers.CharField(
        source="to_account.account.code", read_only=True, allow_null=True
    )

    payment_method_new_name = serializers.CharField(
        source="payment_method_new.name", read_only=True, allow_null=True
    )
    payment_method_new_method_type = serializers.CharField(
        source="payment_method_new.method_type", read_only=True, allow_null=True
    )

    # Legacy/Display fields for frontend compatibility
    journal_name = serializers.SerializerMethodField()

    code = serializers.SerializerMethodField()
    display_id = serializers.CharField(read_only=True)
    document_info = serializers.SerializerMethodField()

    # Reconciliation data
    reconciled_by_name = serializers.CharField(
        source="reconciled_by.username", read_only=True, allow_null=True
    )
    bank_statement_info = serializers.SerializerMethodField()

    # Additional Context
    justify_reason_display = serializers.SerializerMethodField()
    created_by_name = serializers.CharField(source="created_by.username", read_only=True)
    terminal_batch_id = serializers.IntegerField(read_only=True, allow_null=True)
    terminal_batch_display = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()

    def get_status(self, obj):
        if obj.is_reconciled:
            return "RECONCILED"
        if obj.is_pending_registration:
            return "PENDING"
        return "POSTED"

    def get_is_inbound(self, obj):
        # Determine if it's an inflow to the account being considered
        # Since we don't have the context account here, we use a heuristic:
        # If it's INBOUND, it's inbound.
        # If it's TRANSFER, it could be either.
        # But for the purpose of the ReconciliationPanel (which SELECTS logically),
        # we can just return the movement_type and let the frontend decide based on the treasuryAccountId it has.
        return obj.movement_type == "INBOUND"

    invoice_display_id = serializers.SerializerMethodField()
    sale_order_display_id = serializers.SerializerMethodField()
    purchase_order_display_id = serializers.SerializerMethodField()
    journal_entry_display_id = serializers.SerializerMethodField()
    card_purchase_group_detail = serializers.SerializerMethodField()

    class Meta:
        model = TreasuryMovement
        fields = "__all__"
        read_only_fields = [
            "created_by",
            "created_at",
            "history",
            "is_pending_registration",
            # ADR-0109: los fija el servicio (anulación / guard de caja POS), nunca la API
            "cancelled_at",
            "pos_external_reason",
        ]

    def get_invoice_display_id(self, obj):
        return obj.invoice.display_id if obj.invoice else None

    def get_sale_order_display_id(self, obj):
        return obj.sale_order.display_id if obj.sale_order else None

    def get_purchase_order_display_id(self, obj):
        return obj.purchase_order.display_id if obj.purchase_order else None

    def get_journal_entry_display_id(self, obj):
        return obj.journal_entry.display_id if obj.journal_entry else None

    def get_card_purchase_group_detail(self, obj):
        if not obj.card_purchase_group:
            return None
        group = obj.card_purchase_group
        return {
            "id": group.id,
            "uuid": str(group.uuid),
            "total_amount": str(group.total_amount),
            "installments": group.installments,
            "monthly_rate": str(group.monthly_rate),
            "principal_per_installment": str(group.principal_per_installment),
            "first_installment_date": group.first_installment_date.isoformat()
            if group.first_installment_date
            else None,
            "partner_name": group.partner.name if group.partner else None,
            "partner_id": group.partner.id if group.partner else None,
            "client_reference": group.client_reference,
            "notes": group.notes,
        }

    def get_journal_name(self, obj):
        # Return the name of the primary treasury account involved
        if obj.treasury_account:
            return obj.treasury_account.name
        return None

    def get_partner_name(self, obj):
        return _movement_partner_name(obj)

    def get_partner_id(self, obj):
        return _movement_partner_id(obj)

    def get_journal_entry(self, obj):
        if obj.journal_entry:
            je = obj.journal_entry
            return {
                "id": je.id,
                "display_id": je.display_id,
                "date": str(je.date) if je.date else None,
                "status": je.status,
            }
        return None

    def get_code(self, obj):
        return obj.display_id

    def get_justify_reason_display(self, obj):
        if not obj.justify_reason:
            return None
        # Robust check to avoid AttributeError during migrations/refactors
        if hasattr(obj, "get_justify_reason_display"):
            return obj.get_justify_reason_display()
        return obj.justify_reason

    def get_document_info(self, obj):
        info = {"type": None, "id": None, "number": None, "label": None, "display_id": None}
        if obj.invoice:
            info.update(
                {
                    "type": "invoice",
                    "id": obj.invoice.id,
                    "number": obj.invoice.number,
                    "display_id": obj.invoice.display_id,
                    "label": obj.invoice.display_id,
                }
            )
        elif obj.purchase_order:
            info.update(
                {
                    "type": "purchase_order",
                    "id": obj.purchase_order.id,
                    "number": obj.purchase_order.number,
                    "display_id": obj.purchase_order.display_id,
                    "label": obj.purchase_order.display_id,
                }
            )
        elif obj.sale_order:
            info.update(
                {
                    "type": "sale_order",
                    "id": obj.sale_order.id,
                    "number": obj.sale_order.number,
                    "display_id": obj.sale_order.display_id,
                    "label": obj.sale_order.display_id,
                }
            )
        elif obj.journal_entry:
            info.update(
                {
                    "type": "journal_entry",
                    "id": obj.journal_entry.id,
                    "number": obj.journal_entry.number,
                    "display_id": obj.journal_entry.display_id,
                    "label": obj.journal_entry.display_id,
                }
            )
        return info if info["type"] else None

    def get_bank_statement_info(self, obj):
        if obj.bank_statement_line:
            return {
                "line_id": obj.bank_statement_line.id,
                "statement_id": obj.bank_statement_line.statement.id,
                "statement_display_id": obj.bank_statement_line.statement.display_id,
            }
        return None

    def get_terminal_batch_display(self, obj):
        if obj.terminal_batch:
            return obj.terminal_batch.display_id
        return None


class CardPendingChargeSerializer(serializers.ModelSerializer):
    charge_type_display = serializers.CharField(
        source="get_charge_type_display",
        read_only=True,
    )

    class Meta:
        from .models import CardPendingCharge

        model = CardPendingCharge
        fields = [
            "id",
            "card_account",
            "amount",
            "charge_type",
            "charge_type_display",
            "description",
            "date",
            "is_billed",
            "billed_in_statement",
            "journal_entry",
            "created_by",
            "created_at",
        ]


class POSSessionTerminalSerializer(serializers.ModelSerializer):
    """La caja dentro de una sesión: solo lo que se muestra o usa el cobro (ADR-0196)."""

    payment_terminal_device_name = serializers.CharField(
        source="payment_terminal_device.name", read_only=True, allow_null=True
    )

    class Meta:
        model = POSTerminal
        fields = [
            "id",
            "name",
            "code",
            "location",
            "is_active",
            "payment_terminal_device",
            "payment_terminal_device_name",
        ]
        read_only_fields = fields


class POSSessionSerializer(serializers.ModelSerializer):
    """Serializer for POS Sessions"""

    from .models import POSSession

    user_name = serializers.SerializerMethodField()
    terminal_name = serializers.CharField(source="terminal.name", read_only=True, allow_null=True)
    terminal_details = POSSessionTerminalSerializer(source="terminal", read_only=True)
    treasury_account_name = serializers.SerializerMethodField()
    treasury_account = serializers.PrimaryKeyRelatedField(read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    expected_cash = serializers.DecimalField(read_only=True, max_digits=12, decimal_places=2)
    closed_by_name = serializers.SerializerMethodField()
    cash_movements = TreasuryMovementSerializer(source="movements", many=True, read_only=True)
    my_mode = serializers.SerializerMethodField()
    opener_mode = serializers.SerializerMethodField()

    class Meta:
        from .models import POSSession

        model = POSSession
        fields = "__all__"

    def get_opener_mode(self, obj):
        """Modo de caja de quien abrió: el que hereda quien se une (ADR-0195)."""
        cached = getattr(
            obj, "opener_devices", None
        )  # precargado por la vista (sin consulta por fila)
        if cached is not None:
            return cached[0].mode if cached else obj.Mode.SINGLE
        return obj.mode_for(obj.user)

    def get_my_mode(self, obj):
        """Modo de caja del dispositivo que consulta (cada dispositivo tiene el suyo)."""
        user = getattr(self.context.get("request"), "user", None)
        if user is None or not user.is_authenticated:
            return None
        cached = getattr(obj, "my_devices", None)  # precargado por la vista (sin consulta por fila)
        if cached is not None:
            return cached[0].mode if cached else obj.Mode.SINGLE
        return obj.mode_for(user)

    def get_user_name(self, obj):
        return obj.user.get_full_name() or obj.user.username

    def get_closed_by_name(self, obj):
        closer = obj.closed_by
        return (closer.get_full_name() or closer.username) if closer else None

    def get_treasury_account_name(self, obj):
        from treasury.pos_service import _get_session_treasury

        treasury = _get_session_treasury(obj)
        return treasury.name if treasury else None


class POSSessionListSerializer(POSSessionSerializer):
    """Fila del listado: sin los movimientos, que solo muestra la ficha (ADR-0196)."""

    cash_movements = None


def _operator_full_name(user) -> str:
    return user.get_full_name() or user.username


class POSOperatorSerializer(serializers.Serializer):
    """Operador elegible para una caja multiusuario (solo lectura)."""

    id = serializers.IntegerField()
    username = serializers.CharField()
    full_name = serializers.SerializerMethodField()
    initials = serializers.SerializerMethodField()

    def get_full_name(self, obj):
        return _operator_full_name(obj)

    def get_initials(self, obj):
        letters = [p[0] for p in (obj.first_name, obj.last_name) if p]
        return ("".join(letters) or obj.username[:2]).upper()


class IdentifyOperatorSerializer(serializers.Serializer):
    operator_id = serializers.IntegerField()
    tab_key = serializers.CharField(max_length=64)
    purpose = serializers.ChoiceField(
        choices=["DRAFT", "CASH_MOVEMENT", "SESSION_CLOSE", "PARTNER_WITHDRAWAL", "DOCUMENT_EDIT"]
    )
    target_type = serializers.CharField(
        max_length=100, required=False, allow_blank=True, default=""
    )
    target_id = serializers.IntegerField(required=False, allow_null=True, default=None)
    # Primera edición: se acepta y se ignora. PIN/tarjeta se validan en una edición posterior.
    credential = serializers.DictField(required=False, allow_null=True, default=None)


def operator_pass_payload(op_pass, token: str) -> dict:
    """Respuesta de identify: el token en claro solo se entrega aquí."""
    return {
        "token": token,
        "pass_id": op_pass.pk,
        "operator": {"id": op_pass.operator_id, "full_name": _operator_full_name(op_pass.operator)},
        "purpose": op_pass.purpose,
        "expires_at": op_pass.expires_at.isoformat() if op_pass.expires_at else None,
    }


class POSSessionAuditSerializer(serializers.ModelSerializer):
    """Serializer for POS Session Audits (Arqueos)"""

    class Meta:
        model = POSSessionAudit
        fields = "__all__"


class CashFlowSerializer(serializers.Serializer):
    """
    Serializer unificado para vista de flujo de efectivo.
    Combina Payments y CashMovements relevantes.
    """

    id = serializers.IntegerField()
    source = serializers.ChoiceField(choices=["PAYMENT", "CASH_MOVEMENT"])
    type = serializers.CharField()  # payment_type o movement_type
    date = serializers.DateField()
    amount = serializers.DecimalField(max_digits=12, decimal_places=2)
    description = serializers.CharField()
    treasury_account_name = serializers.CharField()
    partner_name = serializers.CharField(allow_null=True)
    reference = serializers.CharField()
    is_internal = serializers.BooleanField()  # True para traspasos


class BankStatementLineSerializer(serializers.ModelSerializer):
    reconciled_by_name = serializers.CharField(
        source="reconciled_by.username", read_only=True, allow_null=True
    )
    amount = serializers.DecimalField(max_digits=20, decimal_places=2, read_only=True)
    reconciliation_state = serializers.CharField(source="reconciliation_status", read_only=True)
    reconciliation_state_display = serializers.CharField(
        source="get_reconciliation_status_display", read_only=True
    )
    reconciliation_group_data = serializers.SerializerMethodField()

    def get_reconciliation_group_data(self, obj):
        from .selectors import ReconciliationMatchSelector

        return ReconciliationMatchSelector.get_group_data(obj)

    class Meta:
        model = BankStatementLine
        fields = "__all__"
        read_only_fields = [
            "statement",
            "line_number",
            "reconciliation_match",
            "reconciled_at",
            "reconciled_by",
            "has_warning",
            "warning_message",
        ]

    # Matching/reconciling go through their actions; PATCH only excludes or restores.
    PATCHABLE_STATUSES = ("UNRECONCILED", "EXCLUDED")

    def validate_reconciliation_status(self, value):
        current = getattr(self.instance, "reconciliation_status", None)
        if value != current and value not in self.PATCHABLE_STATUSES:
            raise serializers.ValidationError(
                "Use las acciones de conciliación para cambiar a este estado."
            )
        return value


def _statement_file_name(obj: "BankStatement") -> str | None:
    """Nombre del archivo original (sin ruta). Nunca la URL firmada del storage privado."""
    import os

    return os.path.basename(obj.file.name) if obj.file else None


class BankStatementSerializer(serializers.ModelSerializer):
    treasury_account_name = serializers.CharField(source="treasury_account.name", read_only=True)
    imported_by_name = serializers.CharField(source="imported_by.username", read_only=True)
    reconciliation_progress = serializers.FloatField(read_only=True)
    display_id = serializers.CharField(read_only=True)
    state = serializers.CharField(read_only=True)
    state_display = serializers.CharField(source="get_status_display", read_only=True)
    has_file = serializers.SerializerMethodField()
    file_name = serializers.SerializerMethodField()
    reconciled_lines = serializers.IntegerField(read_only=True)
    excluded_lines = serializers.IntegerField(read_only=True)
    lines = BankStatementLineSerializer(many=True, read_only=True)

    def get_has_file(self, obj: BankStatement) -> bool:
        # Nunca la URL firmada del storage privado: el original se descarga por /download/.
        return bool(obj.file)

    def get_file_name(self, obj: BankStatement) -> str | None:
        return _statement_file_name(obj)

    class Meta:
        model = BankStatement
        exclude = ["file"]
        read_only_fields = ["id", "status"]


class BankStatementListSerializer(serializers.ModelSerializer):
    treasury_account_name = serializers.CharField(source="treasury_account.name", read_only=True)
    imported_by_name = serializers.CharField(source="imported_by.username", read_only=True)
    reconciliation_progress = serializers.SerializerMethodField()
    display_id = serializers.CharField(read_only=True)
    reconciled_lines = serializers.SerializerMethodField()
    excluded_lines = serializers.SerializerMethodField()
    touched_lines = serializers.SerializerMethodField()
    has_file = serializers.SerializerMethodField()
    file_name = serializers.SerializerMethodField()
    state = serializers.CharField(read_only=True)
    state_display = serializers.CharField(source="get_status_display", read_only=True)

    # Counts come annotated by `selectors.list_bank_statements`; the model properties query per row.
    def get_reconciled_lines(self, obj: BankStatement) -> int:
        count = getattr(obj, "reconciled_lines_count", None)
        return obj.reconciled_lines if count is None else count

    def get_excluded_lines(self, obj: BankStatement) -> int:
        count = getattr(obj, "excluded_lines_count", None)
        return obj.excluded_lines if count is None else count

    def get_reconciliation_progress(self, obj: BankStatement) -> float:
        return float(
            BankStatement.progress_percentage(
                obj.total_lines, self.get_reconciled_lines(obj), self.get_excluded_lines(obj)
            )
        )

    def get_has_file(self, obj: BankStatement) -> bool:
        return bool(obj.file)

    def get_file_name(self, obj: BankStatement) -> str | None:
        return _statement_file_name(obj)

    def get_touched_lines(self, obj: BankStatement) -> int:
        # El listado anota touched_lines_count (selectors.list_bank_statements); el fallback
        # solo corre para instancias sueltas, nunca dentro de una lista.
        count = getattr(obj, "touched_lines_count", None)
        if count is None:
            count = obj.lines.exclude(reconciliation_status="UNRECONCILED").count()
        return count

    class Meta:
        model = BankStatement
        fields = [
            "id",
            "display_id",
            "treasury_account",
            "treasury_account_name",
            "statement_date",
            "opening_balance",
            "closing_balance",
            "status",
            "state",
            "state_display",
            "touched_lines",
            "has_file",
            "file_name",
            "total_lines",
            "reconciled_lines",
            "excluded_lines",
            "reconciliation_progress",
            "imported_at",
            "imported_by_name",
        ]


class ReconciliationSettingsSerializer(serializers.ModelSerializer):
    treasury_account_name = serializers.CharField(source="treasury_account.name", read_only=True)

    class Meta:
        model = ReconciliationSettings
        fields = "__all__"


class PaymentTerminalProviderSerializer(EditLockDetailMixin, serializers.ModelSerializer):
    supplier_name = serializers.CharField(source="supplier.name", read_only=True)
    receivable_account_name = serializers.CharField(
        source="receivable_account.name", read_only=True
    )
    commission_expense_account_name = serializers.CharField(
        source="commission_expense_account.name", read_only=True
    )
    commission_iva_account_name = serializers.CharField(
        source="commission_iva_account.name", read_only=True
    )
    bank_treasury_account_name = serializers.CharField(
        source="bank_treasury_account.name", read_only=True
    )
    default_deposit_account_name = serializers.CharField(
        source="default_deposit_account.name", read_only=True
    )
    provider_type_display = serializers.CharField(
        source="get_provider_type_display", read_only=True
    )

    # La API key es solo escritura: gateway_config (con el token cifrado) nunca se expone.
    api_key = serializers.CharField(
        write_only=True, required=False, allow_blank=True, trim_whitespace=True
    )
    has_api_key = serializers.SerializerMethodField()
    masked_key = serializers.SerializerMethodField()
    # Anotado por `terminal_providers_with_usage`; un proveedor recién creado no lo trae.
    used_this_month = serializers.SerializerMethodField()

    class Meta:
        model = PaymentTerminalProvider
        fields = (
            "id",
            "name",
            "provider_type",
            "supplier",
            "is_active",
            "notes",
            "receivable_account",
            "commission_expense_account",
            "commission_iva_account",
            "commission_product",
            "bank_treasury_account",
            "default_deposit_account",
            "created_at",
            "updated_at",
            "supplier_name",
            "receivable_account_name",
            "commission_expense_account_name",
            "commission_iva_account_name",
            "bank_treasury_account_name",
            "default_deposit_account_name",
            "provider_type_display",
            "api_key",
            "has_api_key",
            "masked_key",
            "used_this_month",
        )
        read_only_fields = ("bank_treasury_account",)

    def get_has_api_key(self, obj) -> bool:
        return bool((obj.gateway_config or {}).get(PaymentTerminalProvider._API_KEY_FIELD))

    def get_masked_key(self, obj) -> str | None:
        """Últimos 4 caracteres; ``None`` sin key o si no se puede descifrar."""
        try:
            api_key = obj.get_api_key()
        except CryptoError:
            return None
        return "••••-" + api_key[-4:] if api_key else None

    def get_used_this_month(self, obj) -> int:
        return getattr(obj, "used_this_month", 0)

    def validate(self, attrs):
        attrs = super().validate(attrs)
        instance = self.instance
        provider_type = attrs.get("provider_type", instance.provider_type if instance else None)
        is_active = attrs.get("is_active", instance.is_active if instance else True)
        if provider_type == PaymentTerminalProvider.ProviderType.TUU and is_active:
            api_key = attrs.get("api_key") or ""
            if not api_key and instance:
                try:
                    api_key = instance.get_api_key()
                except CryptoError:
                    api_key = ""
            other = find_provider_with_same_key(api_key, instance.pk if instance else None)
            if other:
                raise serializers.ValidationError(
                    {"api_key": f"Esta API key ya está asignada al proveedor {other.name}."}
                )
        return attrs

    def create(self, validated_data):
        api_key = validated_data.pop("api_key", "")
        instance = PaymentTerminalProvider(**validated_data)
        if api_key:
            instance.set_api_key(api_key)
        instance.save()
        return instance

    def update(self, instance, validated_data):
        api_key = validated_data.pop("api_key", "")
        if api_key:
            instance.set_api_key(api_key)
        return super().update(instance, validated_data)

    def validate_default_deposit_account(self, value):
        if value and value.account_type in ("BRIDGE", "CHECK_PORTFOLIO", "ISSUED_CHECKS"):
            from rest_framework import serializers as rf_serializers

            raise rf_serializers.ValidationError(
                "La cuenta de tesorería por defecto no puede ser de tipo puente (BRIDGE). "
                "Seleccione una cuenta bancaria (CHECKING) o de caja (CASH)."
            )
        return value


_TERMINAL_CODE_TO_TYPE = {1: "CREDIT_CARD", 2: "DEBIT_CARD"}


class PaymentTerminalDeviceSerializer(EditLockDetailMixin, serializers.ModelSerializer):
    provider_name = serializers.CharField(source="provider.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    # TC-067: translate integer codes to stable method_type strings so the frontend
    # never needs a pk-based magic mapping.
    supported_payment_method_types = serializers.SerializerMethodField()

    def get_supported_payment_method_types(self, obj) -> list[str]:
        codes = obj.supported_payment_methods or []
        return [_TERMINAL_CODE_TO_TYPE[c] for c in codes if c in _TERMINAL_CODE_TO_TYPE]

    class Meta:
        model = PaymentTerminalDevice
        fields = "__all__"


class TerminalBatchSerializer(serializers.ModelSerializer):
    """Serializer for Terminal Batch settlement information"""

    # Display fields
    provider_name = serializers.CharField(source="provider.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    display_id = serializers.CharField(read_only=True)
    payment_count = serializers.IntegerField(source="payment_count_agg", read_only=True)

    # Nested objects for detailed view
    settlement_journal_entry_data = serializers.SerializerMethodField()
    bank_statement_line_data = serializers.SerializerMethodField()
    supplier_invoice_data = serializers.SerializerMethodField()

    # Writable fields
    provider = serializers.PrimaryKeyRelatedField(queryset=PaymentTerminalProvider.objects.all())

    class Meta:
        from .models import TerminalBatch

        model = TerminalBatch
        fields = [
            "id",
            "display_id",
            "provider",
            "provider_name",
            "sales_date",
            "sales_date_end",
            "settlement_date",
            "deposit_date",
            "gross_amount",
            "commission_base",
            "commission_tax",
            "commission_total",
            "net_amount",
            "terminal_reference",
            "status",
            "status_display",
            "payment_count",
            "settlement_journal_entry",
            "settlement_journal_entry_data",
            "bank_statement_line",
            "bank_statement_line_data",
            "supplier_invoice",
            "supplier_invoice_data",
            "notes",
            "created_at",
            "created_by",
        ]
        read_only_fields = [
            "created_at",
            "created_by",
            "status",
            "settlement_journal_entry",
            "settlement_movement",
            "reconciliation_match",
            "bank_statement_line",
            "supplier_invoice",
        ]

    def get_settlement_journal_entry_data(self, obj):
        if obj.settlement_journal_entry:
            from accounting.serializers import JournalEntrySerializer

            return JournalEntrySerializer(obj.settlement_journal_entry).data
        return None

    def get_bank_statement_line_data(self, obj):
        if obj.bank_statement_line:
            return {
                "id": obj.bank_statement_line.id,
                "statement_id": obj.bank_statement_line.statement.id,
                "statement_display_id": obj.bank_statement_line.statement.display_id,
                "transaction_date": obj.bank_statement_line.transaction_date,
                "description": obj.bank_statement_line.description,
                "amount": obj.bank_statement_line.credit or obj.bank_statement_line.debit,
            }
        return None

    def get_supplier_invoice_data(self, obj):
        if obj.supplier_invoice:
            return {
                "id": obj.supplier_invoice.id,
                "number": obj.supplier_invoice.number,
                "total": obj.supplier_invoice.total,
                "status": obj.supplier_invoice.status,
            }
        return None


class CheckSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    direction_display = serializers.CharField(source="get_direction_display", read_only=True)
    display_id = serializers.CharField(read_only=True)
    is_overdue = serializers.BooleanField(read_only=True)
    bank_name = serializers.CharField(source="bank.name", read_only=True)
    counterparty_name = serializers.SerializerMethodField()
    sale_order_display = serializers.SerializerMethodField()
    sale_order_document = serializers.SerializerMethodField()

    def get_counterparty_name(self, obj):
        if obj.counterparty:
            return obj.counterparty.name
        return obj.drawer_name or None

    def get_sale_order_display(self, obj):
        if obj.sale_order:
            return {
                "id": obj.sale_order.id,
                "number": obj.sale_order.number,
            }
        return None

    def get_sale_order_document(self, obj):
        if not obj.sale_order_id:
            return None
        from core.documents import build_ref

        user = getattr(self.context.get("request"), "user", None)
        return build_ref(obj.sale_order, user, "sales.saleorder", navigational=True)

    class Meta:
        model = Check
        fields = [
            "id",
            "display_id",
            "direction",
            "direction_display",
            "status",
            "status_display",
            "is_overdue",
            "bank",
            "bank_name",
            "check_number",
            "amount",
            "issue_date",
            "due_date",
            "counterparty",
            "counterparty_name",
            "drawer_name",
            "portfolio_account",
            "deposit_account",
            "receipt_movement",
            "settlement_movement",
            "invoice",
            "sale_order",
            "sale_order_display",
            "sale_order_document",
            "notes",
            "deposited_at",
            "cleared_at",
            "bounced_at",
            "created_at",
            "created_by",
        ]
        read_only_fields = [
            "display_id",
            "direction",
            "status",
            "is_overdue",
            "portfolio_account",
            "deposit_account",
            "receipt_movement",
            "settlement_movement",
            "deposited_at",
            "cleared_at",
            "bounced_at",
            "created_at",
            "created_by",
        ]


# ── F2.11: Créditos bancarios (BankLoan + LoanInstallment) ──────────────────


class LoanInstallmentSerializer(serializers.ModelSerializer):
    """Serializer para `LoanInstallment` (cuota individual)."""

    display_id = serializers.CharField(read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    loan_display_id = serializers.CharField(source="loan.display_id", read_only=True)
    is_overdue = serializers.BooleanField(read_only=True)

    class Meta:
        from .models import LoanInstallment

        model = LoanInstallment
        fields = [
            "id",
            "display_id",
            "loan",
            "loan_display_id",
            "number",
            "due_date",
            "principal_amount",
            "interest_amount",
            "insurance_amount",
            "total_amount",
            "outstanding_balance",
            "status",
            "status_display",
            "is_overdue",
            "paid_at",
            "payment_movement",
            "uf_value_used",
            "clp_amount_paid",
            "penalty_paid",
            "notes",
        ]
        read_only_fields = [
            "display_id",
            "status",
            "is_overdue",
            "outstanding_balance",
            "paid_at",
            "payment_movement",
            "uf_value_used",
            "clp_amount_paid",
            "penalty_paid",
        ]


class BankLoanSerializer(serializers.ModelSerializer):
    """Serializer para `BankLoan` (crédito bancario).

    Incluye campos derivados (display_id, status_display), referencias a
    entidades relacionadas (nombres legibles) y la lista anidada de cuotas.
    Para escribir se usan IDs (FK). Validación de `liability_account` se
    delega al `clean()` del modelo (LIABILITY en taxonomía = CREDIT_CARD).
    """

    display_id = serializers.CharField(read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    currency_display = serializers.CharField(source="get_currency_display", read_only=True)
    rate_basis_display = serializers.CharField(source="get_rate_basis_display", read_only=True)
    amortization_system_display = serializers.CharField(
        source="get_amortization_system_display",
        read_only=True,
    )

    lender_name = serializers.CharField(source="lender.name", read_only=True)
    disbursement_account_name = serializers.CharField(
        source="disbursement_account.name",
        read_only=True,
    )
    # La FK del modelo apunta a la TreasuryAccount wrapper (tipo LOAN), pero el
    # contrato de API expone la **cuenta contable** (Account) — consistente con
    # el write serializer, que recibe el ID de la cuenta contable de pasivo.
    liability_account = serializers.PrimaryKeyRelatedField(
        source="liability_account.account",
        read_only=True,
    )
    liability_account_name = serializers.CharField(
        source="liability_account.account.name",
        read_only=True,
    )
    created_by_name = serializers.CharField(
        source="created_by.username",
        read_only=True,
        allow_null=True,
    )

    # Indicadores agregados útiles para UI.
    outstanding_balance = serializers.SerializerMethodField()
    next_due_date = serializers.SerializerMethodField()
    next_installment_amount = serializers.SerializerMethodField()
    installments_count = serializers.SerializerMethodField()
    paid_installments_count = serializers.SerializerMethodField()

    installments = LoanInstallmentSerializer(many=True, read_only=True)

    def _get_aggregates(self, obj):
        if not hasattr(obj, "_loan_aggregates_cache"):
            from decimal import Decimal

            from .models import LoanInstallment

            installments = list(obj.installments.all())
            paid_principal = Decimal("0")
            paid_count = 0
            pending_sorted = []

            for inst in installments:
                if inst.status == LoanInstallment.Status.PAID:
                    paid_principal += inst.principal_amount or Decimal("0")
                    paid_count += 1
                elif inst.status == LoanInstallment.Status.PENDING:
                    pending_sorted.append(inst)

            pending_sorted.sort(key=lambda x: x.due_date)

            obj._loan_aggregates_cache = {
                "installments_count": len(installments),
                "paid_installments_count": paid_count,
                "outstanding_balance": str(
                    (obj.principal - paid_principal).quantize(Decimal("0.01"))
                ),
                "next_due_date": str(pending_sorted[0].due_date) if pending_sorted else None,
                "next_installment_amount": pending_sorted[0].total_amount
                if pending_sorted
                else None,
            }
        return obj._loan_aggregates_cache

    def get_outstanding_balance(self, obj):
        return self._get_aggregates(obj)["outstanding_balance"]

    def get_next_due_date(self, obj):
        return self._get_aggregates(obj)["next_due_date"]

    def get_next_installment_amount(self, obj):
        return self._get_aggregates(obj)["next_installment_amount"]

    def get_installments_count(self, obj):
        return self._get_aggregates(obj)["installments_count"]

    def get_paid_installments_count(self, obj):
        return self._get_aggregates(obj)["paid_installments_count"]

    total_disbursed = serializers.SerializerMethodField()

    def get_total_disbursed(self, obj):
        from decimal import Decimal

        from .models import LoanInstallment

        result = sum(
            (inst.total_amount or Decimal("0"))
            for inst in obj.installments.all()
            if inst.status == LoanInstallment.Status.PAID
        )
        return (result or Decimal("0")).quantize(Decimal("0.01"))

    class Meta:
        from .models import BankLoan

        model = BankLoan
        fields = [
            "id",
            "display_id",
            "lender",
            "lender_name",
            "loan_number",
            "currency",
            "currency_display",
            "principal",
            "interest_rate",
            "rate_basis",
            "rate_basis_display",
            "amortization_system",
            "amortization_system_display",
            "term_months",
            "start_date",
            "first_due_date",
            "insurance_monthly",
            "opening_fee",
            "stamp_tax",
            "penalty_rate",
            "disbursement_account",
            "disbursement_account_name",
            "liability_account",
            "liability_account_name",
            "status",
            "status_display",
            "notes",
            "collateral_notes",
            "outstanding_balance",
            "next_due_date",
            "next_installment_amount",
            "installments_count",
            "paid_installments_count",
            "total_disbursed",
            "installments",
            "created_at",
            "updated_at",
            "created_by",
            "created_by_name",
        ]
        read_only_fields = [
            "display_id",
            "status",
            "created_at",
            "updated_at",
            "created_by",
        ]


class BankLoanWriteSerializer(serializers.ModelSerializer):
    """
    Serializer de escritura más liviano (omite campos derivados).

    `liability_account` recibe el ID de una **cuenta contable** (Account)
    de tipo LIABILITY, NO de una TreasuryAccount. El backend resuelve
    (o crea) la TreasuryAccount tipo LOAN correspondiente en
    `BankLoanViewSet.perform_create`, vía
    `loan_provisioning.get_or_create_loan_treasury_account`. Esto evita que
    el operador tenga que crear manualmente el wrapper de tesorería para el
    pasivo del préstamo (ADR-0041).
    """

    class Meta:
        from accounting.models import Account

        from .models import BankLoan

        model = BankLoan
        fields = [
            "lender",
            "loan_number",
            "currency",
            "principal",
            "interest_rate",
            "rate_basis",
            "amortization_system",
            "term_months",
            "start_date",
            "first_due_date",
            "insurance_monthly",
            "opening_fee",
            "stamp_tax",
            "penalty_rate",
            "disbursement_account",
            "liability_account",
            "notes",
            "collateral_notes",
        ]
        extra_kwargs = {
            # Truco: la FK del modelo apunta a TreasuryAccount, pero acá
            # sobreescribimos el queryset para que el campo acepte el ID
            # de la `Account` contable. En `BankLoanViewSet.perform_create`
            # extraemos `validated_data['liability_account']` (un Account)
            # y lo reemplazamos por la TreasuryAccount resuelta ANTES del
            # save, para satisfacer la FK del modelo.
            "liability_account": {
                "queryset": Account.objects.all(),
                "help_text": (
                    "ID de la cuenta contable de PASIVO (Account.account_type=LIABILITY, "
                    "hoja) que materializa la deuda. El backend crea/vincula la "
                    "TreasuryAccount tipo LOAN correspondiente."
                ),
            },
        }

    def validate_liability_account(self, value):
        """Valida que la cuenta contable de pasivo sea apta."""
        from accounting.models import AccountType

        if value.account_type != AccountType.LIABILITY:
            raise serializers.ValidationError(
                "La cuenta contable debe ser de tipo PASIVO (LIABILITY)."
            )
        if not getattr(value, "is_selectable", True):
            raise serializers.ValidationError(
                "La cuenta contable debe ser una cuenta auxiliar (hoja)."
            )
        return value

    def validate(self, attrs):
        from .validators import LoanValidator

        return LoanValidator.validate_bank_loan(attrs)


class CreditLineSerializer(serializers.ModelSerializer):
    """Serializer de lectura para CreditLine."""

    status_display = serializers.CharField(source="get_status_display", read_only=True)
    account_name = serializers.CharField(source="treasury_account.name", read_only=True)
    used_amount = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    available_amount = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    utilization_rate = serializers.SerializerMethodField()

    class Meta:
        from .models import CreditLine

        model = CreditLine
        fields = [
            "id",
            "treasury_account",
            "account_name",
            "code",
            "currency",
            "credit_limit",
            "used_amount",
            "available_amount",
            "utilization_rate",
            "interest_rate",
            "rate_basis",
            "spread",
            "commitment_fee",
            "valid_from",
            "valid_until",
            "auto_renewal",
            "renewal_term_months",
            "collateral_notes",
            "notes",
            "status",
            "status_display",
            "is_active",
            "created_at",
            "updated_at",
            "created_by",
        ]
        read_only_fields = ["id", "created_at", "updated_at", "created_by"]

    def get_utilization_rate(self, obj):
        from decimal import Decimal

        rate = obj.utilization_rate
        if rate is None:
            return None
        return rate.quantize(Decimal("0.01"))


class CreditLineWriteSerializer(serializers.ModelSerializer):
    """Serializer de escritura para CreditLine (campos planos, sin derivados)."""

    class Meta:
        from .models import CreditLine

        model = CreditLine
        fields = [
            "id",
            "treasury_account",
            "code",
            "currency",
            "credit_limit",
            "interest_rate",
            "rate_basis",
            "spread",
            "commitment_fee",
            "valid_from",
            "valid_until",
            "auto_renewal",
            "renewal_term_months",
            "collateral_notes",
            "notes",
            "status",
            "is_active",
        ]


class PayInstallmentActionSerializer(serializers.Serializer):
    """Payload para la acción `pay` de LoanInstallmentViewSet."""

    payment_account = serializers.IntegerField(
        help_text="ID de la TreasuryAccount desde donde se paga.",
    )
    date = serializers.DateField(required=False)
    principal_amount = serializers.DecimalField(
        max_digits=18,
        decimal_places=2,
        required=False,
        help_text="Monto de capital a pagar (default: monto de la cuota).",
    )
    interest_amount = serializers.DecimalField(
        max_digits=18,
        decimal_places=2,
        required=False,
        help_text="Monto de interés a pagar (default: monto de la cuota).",
    )
    insurance_amount = serializers.DecimalField(
        max_digits=18,
        decimal_places=2,
        required=False,
        help_text="Monto de seguro a pagar (default: monto de la cuota).",
    )
    tax_amount = serializers.DecimalField(
        max_digits=18,
        decimal_places=2,
        required=False,
        help_text="Monto de impuestos pagados (default: 0).",
    )
    penalty_amount = serializers.DecimalField(
        max_digits=18,
        decimal_places=2,
        required=False,
        help_text="Monto de multa por mora pagada (default: cálculo automático si aplica).",
    )
    interest_expense_account = serializers.IntegerField(required=False, allow_null=True)
    insurance_expense_account = serializers.IntegerField(required=False, allow_null=True)


class PrepayLoanActionSerializer(serializers.Serializer):
    """Payload para la acción `prepay` de BankLoanViewSet."""

    payment_account = serializers.IntegerField()
    date = serializers.DateField(required=False)
    insurance_amount = serializers.DecimalField(
        max_digits=18,
        decimal_places=2,
        required=False,
        help_text="Monto total de seguro a pagar (default: suma de seguro de cuotas pendientes).",
    )
    tax_amount = serializers.DecimalField(
        max_digits=18,
        decimal_places=2,
        required=False,
        help_text="Monto total de impuestos pagados (default: 0).",
    )
    penalty_amount = serializers.DecimalField(
        max_digits=18,
        decimal_places=2,
        required=False,
        help_text="Monto total de multa por mora pagada (default: cálculo automático).",
    )
    interest_expense_account = serializers.IntegerField(required=False, allow_null=True)
    insurance_expense_account = serializers.IntegerField(required=False, allow_null=True)


class DisburseLoanActionSerializer(serializers.Serializer):
    """
    Payload para la acción `disburse` de BankLoanViewSet.

    Los cargos (`opening_fee`, `stamp_tax`) son **overrides one-shot**: el
    `BankLoan` conserva los valores del contrato tal como fueron registrados
    originalmente. Los overrides se usan exclusivamente para construir el
    asiento del desembolso. La diferencia (si la hay) se documenta en las
    `notes` del `TreasuryMovement` para trazabilidad contable.

    Las cuentas de gasto (`commission_expense_account`, `stamp_tax_expense_account`)
    son **overrides opcionales** del `AccountingSettings`. Si vienen en el
    payload, ganan sobre los settings; si no, caen a:
      - `settings.loan_commission_expense_account`
      - `settings.loan_stamp_tax_expense_account`

    Esto permite al operador configurar el asiento "in-line" cuando los
    settings no están definidos a nivel empresa (escape híbrido).
    """

    from accounting.models import Account

    date = serializers.DateField(required=False)
    opening_fee = serializers.DecimalField(
        max_digits=18,
        decimal_places=2,
        required=False,
        allow_null=True,
        min_value=0,
    )
    stamp_tax = serializers.DecimalField(
        max_digits=18,
        decimal_places=2,
        required=False,
        allow_null=True,
        min_value=0,
    )
    commission_expense_account = serializers.PrimaryKeyRelatedField(
        queryset=Account.objects.all(),
        required=False,
        allow_null=True,
    )
    stamp_tax_expense_account = serializers.PrimaryKeyRelatedField(
        queryset=Account.objects.all(),
        required=False,
        allow_null=True,
    )

    def validate_commission_expense_account(self, value):
        from accounting.models import AccountType

        if value is None:
            return value
        if value.account_type != AccountType.EXPENSE:
            raise serializers.ValidationError(
                "La cuenta de gasto por comisión debe ser de tipo GASTO (EXPENSE)."
            )
        return value

    def validate_stamp_tax_expense_account(self, value):
        from accounting.models import AccountType

        if value is None:
            return value
        if value.account_type != AccountType.EXPENSE:
            raise serializers.ValidationError(
                "La cuenta de gasto por ITE debe ser de tipo GASTO (EXPENSE)."
            )
        return value


# ── F3.5: Tarjeta de crédito — estados de cuenta ────────────────────────────


class CreditCardStatementSerializer(serializers.ModelSerializer):
    """Serializer de lectura para `CreditCardStatement`."""

    display_id = serializers.CharField(read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    card_account_name = serializers.CharField(
        source="card_account.name",
        read_only=True,
    )
    card_account_bank = serializers.PrimaryKeyRelatedField(
        source="card_account.bank",
        read_only=True,
    )
    payment_movement_id = serializers.PrimaryKeyRelatedField(
        source="payment_movement",
        read_only=True,
    )
    payment_account_name = serializers.CharField(
        source="payment_account.name",
        read_only=True,
        allow_null=True,
    )
    charges_movement_id = serializers.PrimaryKeyRelatedField(
        source="charges_movement",
        read_only=True,
    )
    created_by_name = serializers.CharField(
        source="created_by.username",
        read_only=True,
        allow_null=True,
    )
    total_to_pay = serializers.SerializerMethodField()
    is_overdue = serializers.BooleanField(read_only=True)
    # Onda 3 (ADR-0044): campos de pagos parciales.
    amount_paid = serializers.DecimalField(
        max_digits=14,
        decimal_places=2,
        read_only=True,
    )
    outstanding_balance = serializers.SerializerMethodField()

    def get_total_to_pay(self, obj):
        return str(obj.total_to_pay)

    def get_outstanding_balance(self, obj):
        return str(obj.outstanding_balance)

    class Meta:
        from .models import CreditCardStatement

        model = CreditCardStatement
        fields = [
            "id",
            "display_id",
            "card_account",
            "card_account_name",
            "card_account_bank",
            "period_year",
            "period_month",
            "cut_off_date",
            "due_date",
            "billed_amount",
            "minimum_payment",
            "interest_charged",
            "fees_charged",
            "credit_limit",
            "status",
            "status_display",
            "is_overdue",
            "total_to_pay",
            "amount_paid",
            "outstanding_balance",
            "paid_at",
            "payment_movement",
            "payment_movement_id",
            "payment_account",
            "payment_account_name",
            "charges_movement",
            "charges_movement_id",
            "notes",
            "created_at",
            "updated_at",
            "created_by",
            "created_by_name",
        ]
        read_only_fields = [
            "display_id",
            "status",
            "is_overdue",
            "total_to_pay",
            "amount_paid",
            "outstanding_balance",
            "paid_at",
            "payment_movement",
            "payment_account",
            "charges_movement",
            "created_at",
            "updated_at",
            "created_by",
        ]


class CreditCardStatementWriteSerializer(serializers.ModelSerializer):
    """Serializer de escritura para `CreditCardStatement`."""

    class Meta:
        from .models import CreditCardStatement

        model = CreditCardStatement
        fields = [
            "card_account",
            "period_year",
            "period_month",
            "cut_off_date",
            "due_date",
            "billed_amount",
            "minimum_payment",
            "interest_charged",
            "fees_charged",
            "credit_limit",
            "notes",
        ]

    def validate(self, attrs):
        card_account = attrs.get("card_account")
        if card_account and card_account.account_type != TreasuryAccount.Type.CREDIT_CARD:
            raise serializers.ValidationError(
                {
                    "card_account": "La cuenta debe ser de tipo Tarjeta de Crédito (CREDIT_CARD).",
                }
            )
        due_date = attrs.get("due_date")
        cut_off = attrs.get("cut_off_date")
        if due_date and cut_off and due_date < cut_off:
            raise serializers.ValidationError(
                {
                    "due_date": "La fecha de vencimiento no puede ser anterior al cierre.",
                }
            )
        return attrs


class PayStatementActionSerializer(serializers.Serializer):
    """Payload para la acción `pay` de CreditCardStatementViewSet."""

    payment_account = serializers.IntegerField(
        help_text="ID de la TreasuryAccount bancaria desde donde se paga.",
    )
    date = serializers.DateField(required=False)
    # Onda 3 (ADR-0044): pago parcial opcional. Si se omite o es
    # >= outstanding_balance, se paga el total.
    amount = serializers.DecimalField(
        max_digits=14,
        decimal_places=2,
        required=False,
        allow_null=True,
        help_text=(
            "Monto a pagar. Si se omite o es >= outstanding_balance, "
            "se paga el total. Para pago parcial, enviar el monto deseado."
        ),
    )


class ApplyChargesActionSerializer(serializers.Serializer):
    """Payload para la acción `apply_charges` de CreditCardStatementViewSet."""

    interest_expense_account = serializers.IntegerField(required=False, allow_null=True)
    fees_expense_account = serializers.IntegerField(required=False, allow_null=True)


class TerminalSyncLastRunSerializer(serializers.ModelSerializer):
    provider_name = serializers.CharField(source="provider.name", read_only=True)

    class Meta:
        model = TerminalSyncRun
        fields = [
            "id",
            "provider_name",
            "status",
            "started_at",
            "finished_at",
            "error_message",
            "warnings",
        ]
        read_only_fields = fields


MIN_SYNC_INTERVAL_MINUTES = 5


class TerminalSyncSettingsSerializer(serializers.ModelSerializer):
    last_run = serializers.SerializerMethodField()

    class Meta:
        model = TerminalSyncSettings
        fields = [
            "id",
            "enabled",
            "run_hour",
            "interval_value",
            "interval_unit",
            "lookback_days",
            "history_start_date",
            "max_retries",
            "retry_delay_minutes",
            "last_run",
        ]
        read_only_fields = ["id", "last_run"]

    def validate(self, attrs):
        unit = attrs.get("interval_unit", getattr(self.instance, "interval_unit", None))
        value = attrs.get("interval_value", getattr(self.instance, "interval_value", None))
        is_minutes = unit == TerminalSyncSettings.IntervalUnit.MINUTES
        if is_minutes and value is not None and value < MIN_SYNC_INTERVAL_MINUTES:
            raise serializers.ValidationError(
                {
                    "interval_value": (
                        f"El intervalo mínimo en minutos es {MIN_SYNC_INTERVAL_MINUTES}."
                    )
                }
            )
        return attrs

    def get_last_run(self, obj):
        run = self.context.get("last_run")
        return TerminalSyncLastRunSerializer(run).data if run else None


class TerminalSyncRunSerializer(serializers.ModelSerializer):
    provider_name = serializers.CharField(source="provider.name", read_only=True)
    triggered_by_name = serializers.SerializerMethodField()

    class Meta:
        model = TerminalSyncRun
        fields = [
            "id",
            "display_id",
            "provider",
            "provider_name",
            "trigger",
            "status",
            "start_date",
            "end_date",
            "attempts",
            "started_at",
            "finished_at",
            "error_message",
            "warnings",
            "fetched_count",
            "created_count",
            "updated_count",
            "triggered_by",
            "triggered_by_name",
        ]
        read_only_fields = fields

    def get_triggered_by_name(self, obj) -> str | None:
        user = obj.triggered_by
        return (user.get_full_name() or user.username) if user else None


class TerminalSyncRunSaleSerializer(serializers.ModelSerializer):
    """Fila de «Detalle» de una importación. ``id`` es el de la venta, que es lo que se abre."""

    id = serializers.IntegerField(source="sale_id", read_only=True)
    display_id = serializers.CharField(source="sale.display_id", read_only=True)
    transaction_at = serializers.DateTimeField(source="sale.transaction_at", read_only=True)
    total_amount = serializers.DecimalField(
        source="sale.total_amount", max_digits=14, decimal_places=0, read_only=True
    )

    class Meta:
        model = TerminalSyncRunSale
        fields = ["id", "display_id", "transaction_at", "total_amount", "outcome"]
        read_only_fields = fields


class TerminalSyncRunSaleFilterSerializer(serializers.Serializer):
    outcome = serializers.ChoiceField(choices=TerminalSyncRunSale.Outcome.choices, required=False)


class TerminalSaleListSerializer(serializers.ModelSerializer):
    provider_name = serializers.CharField(source="provider.name", read_only=True)
    device_name = serializers.CharField(source="device.name", read_only=True, default=None)
    document_type_label = serializers.CharField(read_only=True)
    dte_type = serializers.CharField(read_only=True, allow_null=True)
    fiscal_match = FiscalMatchRefSerializer(read_only=True, allow_null=True)

    class Meta:
        model = TerminalSale
        fields = [
            "id",
            "display_id",
            "provider",
            "provider_name",
            "device",
            "device_name",
            "serial_number",
            "sale_id",
            "sequence_number",
            "location_id",
            "transaction_at",
            "status",
            "raw_status",
            "payment_type",
            "document_type",
            "document_type_label",
            "dte_type",
            "instance",
            "card_brand",
            "card_issuer",
            "card_type",
            "installment_count",
            "currency",
            "sale_amount",
            "tip_amount",
            "cashback_amount",
            "total_amount",
            "commission_amount",
            "commission_net",
            "commission_vat",
            "net_amount",
            "settlement_date",
            "settlement_id",
            "settlement_amount",
            "fiscal_match",
        ]
        read_only_fields = fields


class TerminalSaleSerializer(TerminalSaleListSerializer):
    class Meta(TerminalSaleListSerializer.Meta):
        fields = TerminalSaleListSerializer.Meta.fields + [
            "natural_key",
            "card_bin",
            "card_origin",
            "installment_type",
            "acquirer_id",
            "reconciliations",
            "items",
            "raw",
            "sources",
            "first_seen_run",
            "last_seen_run",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class TerminalManualSyncSerializer(serializers.Serializer):
    start_date = serializers.DateField(required=False)
    end_date = serializers.DateField(required=False)


class TerminalSaleFilterSerializer(serializers.Serializer):
    """Valida los query params de ventas de terminal (400 ante valores malformados)."""

    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)
    provider = serializers.IntegerField(required=False, min_value=1)
    device = serializers.IntegerField(required=False, min_value=1)
    document_type = serializers.IntegerField(required=False, min_value=0)
    payment_type = serializers.ChoiceField(choices=TerminalSale.PaymentType.choices, required=False)
    status = serializers.ChoiceField(choices=TerminalSale.Status.choices, required=False)
    settled = serializers.ChoiceField(choices=["true", "false"], required=False)
    fiscal_match_status = serializers.ChoiceField(choices=FiscalMatchStatus.choices, required=False)


class TerminalSyncRunFilterSerializer(serializers.Serializer):
    provider = serializers.IntegerField(required=False, min_value=1)
    status = serializers.ChoiceField(choices=TerminalSyncRun.Status.choices, required=False)
    trigger = serializers.ChoiceField(choices=TerminalSyncRun.Trigger.choices, required=False)


class TerminalSettlementFilterSerializer(serializers.Serializer):
    provider = serializers.IntegerField(required=False)
    status = serializers.ChoiceField(choices=TerminalSettlement.Status.choices, required=False)
    source = serializers.ChoiceField(choices=TerminalSettlement.Source.choices, required=False)
    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)


class TerminalSettlementSerializer(serializers.ModelSerializer):
    provider_name = serializers.CharField(source="provider.name", read_only=True)

    class Meta:
        model = TerminalSettlement
        fields = [
            "id",
            "display_id",
            "provider",
            "provider_name",
            "external_id",
            "source",
            "status",
            "settlement_date",
            "gross_amount",
            "commission_amount",
            "commission_net",
            "commission_vat",
            "net_amount",
            "sales_count",
            "is_complete",
            "has_installments",
            "notes",
            "confirmed_at",
            "cancelled_at",
            "open_adjustments",
            "supplier_invoice",
            "supplier_invoice_number",
        ]
        read_only_fields = fields

    # Anotado por el selector (incidencias abiertas en la mesa de ajustes).
    open_adjustments = serializers.IntegerField(read_only=True, default=0)
    supplier_invoice_number = serializers.CharField(
        source="supplier_invoice.number", read_only=True, default=None
    )


class TerminalSalePayoutSerializer(serializers.ModelSerializer):
    sale_display_id = serializers.CharField(source="sale.display_id", read_only=True)
    transaction_at = serializers.DateTimeField(source="sale.transaction_at", read_only=True)
    payment_type = serializers.CharField(source="sale.payment_type", read_only=True)
    sale_total = serializers.DecimalField(
        source="sale.total_amount", max_digits=14, decimal_places=0, read_only=True
    )

    class Meta:
        model = TerminalSalePayout
        fields = [
            "id",
            "sale",
            "sale_display_id",
            "transaction_at",
            "payment_type",
            "sale_total",
            "external_id",
            "installment_number",
            "payment_date",
            "amount",
            "commission",
            "is_late",
        ]
        read_only_fields = fields


class TerminalSettlementDetailSerializer(TerminalSettlementSerializer):
    payouts = TerminalSalePayoutSerializer(many=True, read_only=True)
    payment_method_name = serializers.CharField(
        source="payment_method.name", read_only=True, default=None
    )
    confirmed_by_name = serializers.SerializerMethodField()
    cancelled_by_name = serializers.SerializerMethodField()
    movement_reconciled = serializers.SerializerMethodField()

    class Meta(TerminalSettlementSerializer.Meta):
        fields = [
            *TerminalSettlementSerializer.Meta.fields,
            "movement_reconciled",
            "payouts",
            "payment_method",
            "payment_method_name",
            "journal_entry",
            "movement",
            "confirmed_by_name",
            "cancelled_by_name",
        ]
        read_only_fields = fields

    @staticmethod
    def _name(user) -> str | None:
        return (user.get_full_name() or user.username) if user else None

    def get_confirmed_by_name(self, obj) -> str | None:
        return self._name(obj.confirmed_by)

    def get_cancelled_by_name(self, obj) -> str | None:
        return self._name(obj.cancelled_by)

    def get_movement_reconciled(self, obj) -> bool:
        m = obj.movement
        return bool(m and (m.reconciliation_match_id or m.is_reconciled))


class TerminalSettlementConfirmSerializer(serializers.Serializer):
    payment_method = serializers.PrimaryKeyRelatedField(
        queryset=PaymentMethod.objects.filter(is_active=True), required=False, allow_null=True
    )


class TerminalSettlementCancelSerializer(serializers.Serializer):
    reason = serializers.CharField(required=False, allow_blank=True, max_length=500)


class TerminalSettlementReopenSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=500)


class TerminalSettlementInvoicePeriodSerializer(serializers.Serializer):
    provider = serializers.PrimaryKeyRelatedField(queryset=PaymentTerminalProvider.objects.all())
    year = serializers.IntegerField(min_value=2000, max_value=2100)
    month = serializers.IntegerField(min_value=1, max_value=12)


class TerminalSettlementInvoicePreviewSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    commission = serializers.DecimalField(max_digits=14, decimal_places=0)
    commission_net = serializers.DecimalField(max_digits=14, decimal_places=0)
    commission_vat = serializers.DecimalField(max_digits=14, decimal_places=0)


class TerminalSettlementInvoiceSerializer(TerminalSettlementInvoicePeriodSerializer):
    """DTE mensual de comisiones: el neto y el IVA se copian del documento."""

    number = serializers.CharField(max_length=50)
    date = serializers.DateField()
    total_net = serializers.DecimalField(max_digits=14, decimal_places=0, min_value=1)
    total_tax = serializers.DecimalField(max_digits=14, decimal_places=0, min_value=0)
    document_attachment = serializers.FileField(required=False, allow_null=True)


class TerminalSettlementManualSerializer(serializers.Serializer):
    provider = serializers.PrimaryKeyRelatedField(queryset=PaymentTerminalProvider.objects.all())
    settlement_date = serializers.DateField()
    sales = serializers.ListField(child=serializers.IntegerField(min_value=1), min_length=1)
    commission_amount = serializers.DecimalField(
        max_digits=14, decimal_places=0, required=False, allow_null=True, min_value=0
    )
    notes = serializers.CharField(required=False, allow_blank=True, max_length=2000)


class UnsettledTerminalSalesFilterSerializer(serializers.Serializer):
    provider = serializers.IntegerField()
    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)


# ── Mesa de ajustes de abonos (ADR-0224, fase 3) ─────────────────────────────


class TerminalSettlementAdjustmentFilterSerializer(serializers.Serializer):
    provider = serializers.IntegerField(required=False)
    status = serializers.ChoiceField(
        choices=TerminalSettlementAdjustment.Status.choices, required=False
    )
    kind = serializers.ChoiceField(
        choices=TerminalSettlementAdjustment.Kind.choices, required=False
    )
    settlement = serializers.IntegerField(required=False)


class TerminalSettlementAdjustmentSerializer(serializers.ModelSerializer):
    provider_name = serializers.CharField(source="provider.name", read_only=True)
    settlement_display_id = serializers.CharField(source="settlement.display_id", read_only=True)
    settlement_external_id = serializers.CharField(source="settlement.external_id", read_only=True)
    settlement_status = serializers.CharField(source="settlement.status", read_only=True)
    sale = serializers.IntegerField(source="payout.sale_id", read_only=True)
    sale_display_id = serializers.CharField(source="payout.sale.display_id", read_only=True)
    transaction_at = serializers.DateTimeField(source="payout.sale.transaction_at", read_only=True)
    installment_number = serializers.IntegerField(
        source="payout.installment_number", read_only=True
    )
    applied_settlement_display_id = serializers.CharField(
        source="applied_settlement.display_id", read_only=True, default=None
    )
    resolved_by_name = serializers.SerializerMethodField()

    class Meta:
        model = TerminalSettlementAdjustment
        fields = [
            "id",
            "display_id",
            "kind",
            "status",
            "provider",
            "provider_name",
            "settlement",
            "settlement_display_id",
            "settlement_external_id",
            "settlement_status",
            "sale",
            "sale_display_id",
            "transaction_at",
            "installment_number",
            "amount",
            "applied_settlement",
            "applied_settlement_display_id",
            "applied_amount",
            "journal_entry",
            "movement",
            "notes",
            "created_at",
            "resolved_at",
            "resolved_by_name",
        ]
        read_only_fields = fields

    def get_resolved_by_name(self, obj) -> str | None:
        user = obj.resolved_by
        return (user.get_full_name() or user.username) if user else None


class TerminalSettlementAdjustmentResolveSerializer(serializers.Serializer):
    applied_settlement = serializers.PrimaryKeyRelatedField(
        queryset=TerminalSettlement.objects.all()
    )
    amount = serializers.DecimalField(
        max_digits=14, decimal_places=0, required=False, allow_null=True, min_value=1
    )
    notes = serializers.CharField(required=False, allow_blank=True, max_length=2000)


class TerminalSettlementAdjustmentDismissSerializer(serializers.Serializer):
    notes = serializers.CharField(max_length=2000)
