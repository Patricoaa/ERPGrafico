"""Pago de una nota con el servicio común de tesorería (el mismo de OC y OV)."""

from decimal import Decimal

from django.core.exceptions import ValidationError

from treasury.models import PaymentMethod, TreasuryAccount, TreasuryMovement
from treasury.orchestrator import PaymentOrchestrator
from treasury.services import TreasuryService

from .pos_checkout_documents import load_payment_methods, payment_method_key

IN, OUT = TreasuryMovement.Type.INBOUND, TreasuryMovement.Type.OUTBOUND
# Diferencia de redondeo admitida entre el total de la pantalla y el del documento.
ROUNDING = Decimal("1")


def register_note_payments(workflow, payment_data: dict, created_by=None) -> None:
    """Registra el pago único o cada parte de ``payment_data["payments"]``.

    La devolución al cliente y el pago al proveedor son egresos; el cobro al cliente y el
    reembolso del proveedor, ingresos. Lo que no se paga queda como saldo de la nota.
    """
    parts = [
        (part, Decimal(str(part.get("amount") or 0)))
        for part in payment_data.get("payments") or [payment_data]
        if part.get("method") not in (None, "", "CREDIT")
    ]
    parts = [(part, amount) for part, amount in parts if amount > 0]
    note = workflow.invoice
    if sum(amount for _, amount in parts) > note.total + ROUNDING:
        raise ValidationError("El pago supera el total de la nota.")

    methods = load_payment_methods([part for part, _ in parts], None)
    is_sale = workflow.sale_order is not None
    movement_type = OUT if is_sale == workflow.is_credit_note else IN
    partner = workflow.sale_order.customer if is_sale else workflow.purchase_order.supplier
    remaining = note.total
    for index, (part, amount) in enumerate(parts):
        amount = min(amount, remaining)
        if amount <= 0:
            continue
        remaining -= amount
        common = {
            "amount": amount,
            "partner": partner,
            "invoice": note,
            "created_by": created_by,
        }
        method = methods.get(payment_method_key(part.get("payment_method_id")))
        if method is None:
            _pay_without_method(part, movement_type, _reference(note), common)
        else:
            _pay_with_method(part, method, movement_type, index, common)


def _reference(note) -> str:
    return f"{note.dte_type[:3]}-{note.number}"


def _pay_with_method(part, method, movement_type, index, common) -> None:
    note = common["invoice"]
    kind = PaymentMethod.Type
    if method.method_type == kind.CREDIT_CARD:
        if movement_type == IN:
            raise ValidationError(
                "La tarjeta de crédito propia no es un medio para recibir dinero."
            )
        installments = _installments(part)
        if installments > 1:
            TreasuryService.create_card_purchase(
                card_account=method.treasury_account,
                installments=installments,
                client_reference=f"NOTE-{note.pk}-{index}",
                **common,
            )
            return
    if method.method_type == kind.CHECK:
        _validate_check(part, method, movement_type)

    PaymentOrchestrator.create_movement(
        payment_method_obj=method,
        movement_type=movement_type,
        reference=_reference(note),
        transaction_number=part.get("transaction_number") or None,
        is_pending_registration=bool(part.get("is_pending", False)),
        check_number=part.get("check_number"),
        check_bank_id=part.get("check_bank_id"),
        check_issue_date=part.get("check_issue_date"),
        check_due_date=part.get("check_due_date"),
        checkbook_id=part.get("checkbook_id"),
        **common,
    )


def _installments(part) -> int:
    try:
        return int(part.get("installments") or 1)
    except (TypeError, ValueError) as err:
        raise ValidationError("La cantidad de cuotas no es válida.") from err


def _validate_check(part, method, movement_type) -> None:
    if not part.get("check_number") and not part.get("checkbook_id"):
        raise ValidationError("Ingrese el número del cheque.")
    account = method.effective_settlement_account
    if movement_type == OUT and (
        account is None or account.account_type != TreasuryAccount.Type.CHECKING
    ):
        raise ValidationError(
            "Para pagar con cheque elija un medio de pago ligado a una cuenta corriente."
        )


def _pay_without_method(part, movement_type, reference, common) -> None:
    """Pago sin ``PaymentMethod``: saldo a favor o cuenta de tesorería directa."""
    if part["method"] == "CHECK":
        raise ValidationError("Seleccione el medio de pago del cheque.")
    account_id = part.get("treasury_account_id")
    account = TreasuryAccount.objects.filter(id=account_id).first() if account_id else None
    TreasuryService.create_movement(
        movement_type=movement_type,
        payment_method=part["method"],
        reference=reference,
        from_account=account if movement_type == OUT else None,
        to_account=account if movement_type == IN else None,
        transaction_number=part.get("transaction_number"),
        is_pending_registration=bool(part.get("is_pending", False)),
        **common,
    )
