"""Pago de una OC al registrarla: un medio o varios."""

import json
from decimal import Decimal

from django.core.exceptions import ValidationError

from treasury.models import Check, PaymentMethod, TreasuryAccount
from treasury.orchestrator import PaymentOrchestrator
from treasury.services import TreasuryService

# Diferencia de redondeo admitida entre el total de la pantalla y el de la orden.
ROUNDING = Decimal("1")


def parse_payments(raw) -> list[dict] | None:
    """Partes de un pago con varios medios, que el asistente envía como JSON."""
    if isinstance(raw, str) and raw:
        try:
            raw = json.loads(raw)
        except json.JSONDecodeError as err:
            raise ValidationError("El detalle de los medios de pago no es válido.") from err
    return raw if isinstance(raw, list) and raw else None


def register_order_payments(order, invoice, parts: list[dict], *, date, user):
    """Registra cada parte con su medio y monto; devuelve el primer movimiento.

    Lo que no se paga queda como deuda con el proveedor.
    """
    parts = [
        {**part, "amount": Decimal(str(part.get("amount") or 0))}
        for part in parts
        if part.get("method") != "CREDIT"
    ]
    parts = [part for part in parts if part["amount"] > 0]
    if len(parts) > 1 and sum(part["amount"] for part in parts) > order.total + ROUNDING:
        raise ValidationError("El pago supera el total de la orden.")

    first = None
    for index, part in enumerate(parts):
        movement = _register(order, invoice, part, index, date=date, user=user)
        first = first or movement
    return first


def _register(order, invoice, part, index, *, date, user):
    common = {
        "amount": part["amount"],
        "partner": order.supplier,
        "invoice": invoice,
        "purchase_order": order,
    }
    method_id = part.get("payment_method_id")
    method = PaymentMethod.objects.filter(id=method_id).first() if method_id else None
    if method is None:
        account_id = part.get("treasury_account_id")
        return TreasuryService.create_movement(
            movement_type="OUTBOUND",
            payment_method=part.get("method"),
            reference=order.display_id,
            from_account=TreasuryAccount.objects.filter(id=account_id).first()
            if account_id
            else None,
            transaction_number=part.get("transaction_number"),
            is_pending_registration=bool(part.get("is_pending", False)),
            **common,
        )

    if index == 0 and order.payment_method_ref_id != method.id:
        order.payment_method_ref = method
        order.save(update_fields=["payment_method_ref"])

    installments = _installments(part)
    if installments > 1 and method.method_type == PaymentMethod.Type.CREDIT_CARD:
        return _register_installments(order, method, installments, index, date, user, common)

    payment = PaymentOrchestrator.create_movement(
        payment_method_obj=method,
        movement_type="OUTBOUND",
        reference=order.display_id,
        date=date,
        created_by=user,
        check_number=part.get("check_number"),
        check_bank_id=part.get("check_bank_id"),
        check_issue_date=part.get("check_issue_date"),
        check_due_date=part.get("check_due_date"),
        checkbook_id=part.get("checkbook_id"),
        **common,
    )
    # Un cheque responde con el propio cheque; el pago es su movimiento.
    return payment.receipt_movement if isinstance(payment, Check) else payment


def _register_installments(order, method, installments, index, date, user, common):
    card_account = method.treasury_account
    if not card_account or card_account.account_type != TreasuryAccount.Type.CREDIT_CARD:
        raise ValidationError(
            "La forma de pago CREDIT_CARD no está asociada a una cuenta de tarjeta de crédito."
        )
    TreasuryService.create_card_purchase(
        card_account=card_account,
        installments=installments,
        monthly_rate=Decimal("0"),
        date=date,
        # La referencia evita duplicar la compra; cada parte necesita la suya.
        client_reference=order.display_id if index == 0 else f"{order.display_id}-{index}",
        created_by=user,
        **common,
    )


def _installments(part) -> int:
    try:
        return int(part.get("installments") or 1)
    except (TypeError, ValueError):
        return 1
