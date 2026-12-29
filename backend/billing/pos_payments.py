"""Cobro del checkout POS: un movimiento por cada pago (#994)."""

from dataclasses import dataclass, replace
from decimal import Decimal

from django.core.exceptions import ValidationError

from treasury.models import PaymentMethod, TreasuryAccount, TreasuryMovement
from treasury.orchestrator import PaymentOrchestrator
from treasury.services import TreasuryService

from .pos_checkout_documents import payment_method_key


@dataclass(frozen=True)
class SalePayment:
    """Un pago de la venta. ``index`` es su lugar en la lista; ``None`` si es el pago único."""

    method: str
    amount: Decimal
    index: int | None = None
    payment_method_id: int | str | None = None
    treasury_account_id: int | str | None = None
    transaction_number: str | None = None
    is_pending: bool = False
    check_number: str | None = None
    check_bank_id: int | None = None
    check_issue_date: str | None = None
    check_due_date: str | None = None
    checkbook_id: int | None = None


# Lo que un pago de la lista hereda de los datos generales si no lo trae. El medio de pago no:
# sin uno propio, el pago va directo a la cuenta de tesorería.
_INHERITED = (
    "treasury_account_id",
    "transaction_number",
    "check_number",
    "check_bank_id",
    "check_issue_date",
    "check_due_date",
    "checkbook_id",
)


def sale_payments(payments: list[dict] | None, single: SalePayment) -> list[SalePayment]:
    """Los pagos de la lista, completados con los datos de ``single``; sin lista, ``single``."""
    if not payments:
        return [single]
    return [
        replace(
            single,
            index=index,
            method=part.get("method", single.method),
            amount=Decimal(str(part.get("amount", 0))),
            payment_method_id=part.get("payment_method_id"),
            is_pending=part.get("is_pending", single.is_pending),
            **{name: part.get(name) or getattr(single, name) for name in _INHERITED},
        )
        for index, part in enumerate(payments)
    ]


def register_sale_payments(
    order,
    payments: list[SalePayment],
    *,
    methods: dict,
    invoice,
    invoice_by_payment: dict,
    movement_type: str,
    date,
    pos_session_id,
    user,
) -> None:
    """Registra cada pago, con tope en el total de la venta. Lo que va a crédito no se cobra."""
    for payment in payments:
        if payment.method == "CREDIT":
            continue
        common = {
            "amount": min(payment.amount, order.total),
            "partner": order.customer,
            # Un pago sin documento propio (p. ej. sobrepago) va al principal.
            "invoice": invoice_by_payment.get(payment.index, invoice),
            "date": date,
            "sale_order": order,
            "is_pending_registration": payment.is_pending,
            "pos_session_id": pos_session_id,
            "created_by": user,
        }
        method = methods.get(payment_method_key(payment.payment_method_id))
        if payment.method == "CREDIT_BALANCE":
            _consume_customer_balance(payment, common)
        elif method is not None:
            _collect_with_method(payment, method, movement_type, common)
        else:
            _collect_in_account(payment, movement_type, common)


def _consume_customer_balance(payment: SalePayment, common: dict) -> None:
    available, required = common["partner"].credit_balance, common["amount"]
    if available < required:
        raise ValidationError(
            f"Saldo a favor insuficiente. Disponible: ${available:,.0f}, "
            f"Requerido: ${required:,.0f}"
        )
    TreasuryService.create_movement(
        movement_type=TreasuryMovement.Type.INBOUND,
        payment_method=TreasuryMovement.Method.CREDIT_BALANCE,
        reference=f"Consumo Saldo {common['sale_order'].display_id}",
        transaction_number=payment.transaction_number,
        **common,
    )


def _collect_with_method(
    payment: SalePayment, method: PaymentMethod, movement_type: str, common: dict
) -> None:
    if (
        method.method_type == PaymentMethod.Type.CREDIT_CARD
        and movement_type == TreasuryMovement.Type.INBOUND
    ):
        raise ValidationError(
            "La tarjeta de crédito propia no es un medio de cobro de ventas. "
            "Para cobros con tarjeta use un medio de tipo Tarjeta o terminal."
        )
    PaymentOrchestrator.create_movement(
        payment_method_obj=method,
        movement_type=movement_type,
        reference=common["sale_order"].display_id,
        transaction_number=payment.transaction_number or None,
        check_number=payment.check_number,
        check_bank_id=payment.check_bank_id,
        check_issue_date=payment.check_issue_date,
        check_due_date=payment.check_due_date,
        checkbook_id=payment.checkbook_id,
        **common,
    )


def _collect_in_account(payment: SalePayment, movement_type: str, common: dict) -> None:
    """Sin ``PaymentMethod``: directo a la cuenta de tesorería indicada."""
    account_id = payment.treasury_account_id
    account = TreasuryAccount.objects.filter(id=account_id).first() if account_id else None
    inbound = movement_type == TreasuryMovement.Type.INBOUND
    TreasuryService.create_movement(
        movement_type=movement_type,
        payment_method=payment.method,
        reference=common["sale_order"].display_id,
        from_account=None if inbound else account,
        to_account=account if inbound else None,
        transaction_number=payment.transaction_number,
        **common,
    )
