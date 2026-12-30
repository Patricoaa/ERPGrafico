"""Pedido del checkout POS: datos que llegan, creación o reutilización y sus condiciones (#994)."""

import json
from decimal import Decimal

from django.core.exceptions import ValidationError

from accounting.utils import get_default_vat_rate
from core.api.exceptions import flatten_messages
from sales.models import DraftCart, SaleOrder
from treasury.models import POSSession

EXEMPT_DTE_TYPES = ("FACTURA_EXENTA", "BOLETA_EXENTA")


def read_order_data(order_data) -> dict:
    """``order_data`` como dict: en un formulario multipart llega como texto o en una lista."""
    if isinstance(order_data, list):
        order_data = order_data[0]
    if isinstance(order_data, str):
        order_data = json.loads(order_data)
    return order_data


def assert_can_use_session(pos_session_id, user) -> None:
    """Quien cobra debe pertenecer a la caja indicada (#578)."""
    from treasury.pos_service import POSService

    session = POSSession.objects.filter(id=pos_session_id).first() if pos_session_id else None
    if session is not None:
        POSService.assert_can_operate(session, user)


def get_or_create_order(
    data: dict, dte_type: str, payment_method: str, *, line_files=None, pos_session_id=None
) -> tuple[SaleOrder, dict | None]:
    """El pedido, con el IVA de su documento, y los archivos por posición de línea."""
    vat_rate = Decimal("0") if dte_type in EXEMPT_DTE_TYPES else get_default_vat_rate()
    if "id" in data:
        return _reuse_order(data, vat_rate, line_files)
    return _create_order(data, vat_rate, payment_method, pos_session_id), line_files


def _reuse_order(data: dict, vat_rate: Decimal, line_files) -> tuple[SaleOrder, dict | None]:
    from sales.services import SalesService

    order = SaleOrder.objects.get(id=data["id"])
    line_files = SalesService.apply_checkout_line_edits(order, data.get("line_edits"), line_files)

    outdated = [line for line in order.lines.all() if line.tax_rate != vat_rate]
    for line in outdated:
        line.tax_rate = vat_rate
        line.save()
    if outdated:
        order.recalculate_totals()
    return order, line_files


def _create_order(data: dict, vat_rate: Decimal, payment_method: str, pos_session_id) -> SaleOrder:
    from sales.serializers import CreateSaleOrderSerializer

    method = data.get("payment_method", payment_method)
    data = {
        **data,
        # El pedido solo distingue tarjeta; el terminal queda en ``payment_method_id``.
        "payment_method": "CARD" if method == "CARD_TERMINAL" else method,
    }
    if "lines" in data:
        data["lines"] = [{**line, "tax_rate": vat_rate} for line in data["lines"]]

    serializer = CreateSaleOrderSerializer(data=data)
    if not serializer.is_valid():
        raise ValidationError(flatten_messages(serializer.errors))
    session = None
    if pos_session_id:
        session = POSSession.objects.filter(id=pos_session_id, status="OPEN").first()
    return serializer.save(channel=data.get("channel", "POS"), pos_session=session)


def assert_periods_open(document_date) -> None:
    from tax.services import AccountingPeriodService, TaxPeriodService

    if TaxPeriodService.is_period_closed(document_date):
        raise ValidationError(
            f"No se puede registrar la venta con fecha {document_date}. "
            f"El periodo tributario correspondiente (F29) ya se encuentra CERRADO."
        )
    if AccountingPeriodService.is_period_closed(document_date):
        raise ValidationError(
            f"No se puede registrar la venta con fecha {document_date}. "
            f"El periodo CONTABLE correspondiente ya se encuentra CERRADO."
        )


def discard_draft(draft_id) -> None:
    """Borra el borrador del carrito antes de confirmar.

    Mientras existe reserva stock, y la venta competiría consigo misma (ADR-0204: las líneas
    STOCK fabrican lo que falta). Va en la transacción del checkout: si falla, el borrador queda.
    """
    if not draft_id or not str(draft_id).isdigit():
        return
    draft = DraftCart.objects.filter(id=int(draft_id))
    draft.update(has_pending_approval=False)  # con aprobación pendiente no se deja borrar
    draft.delete()
