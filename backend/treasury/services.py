import logging
from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import TYPE_CHECKING

from dateutil.relativedelta import relativedelta
from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models.deletion import ProtectedError
from django.utils import timezone
from django.utils.translation import gettext as _

from accounting.glosa_builder import GlosaBuilder, Roles
from accounting.models import AccountingSettings, JournalEntry, JournalItem
from accounting.services import JournalEntryService
from core.prefix_registry import EntityPrefix

from .check_service import CheckService
from .models import (
    BankStatement,
    CreditLine,
    PaymentMethod,
    TerminalBatch,
    TreasuryAccount,
    TreasuryMovement,
)

if TYPE_CHECKING:
    from .models import CardPurchaseGroup

logger = logging.getLogger(__name__)


class TreasuryService:
    @classmethod
    def create_movement_from_request(cls, request, data):
        from .models import TreasuryMovement

        return cls.create_movement(
            movement_type=data.get("movement_type"),
            amount=data.get("amount"),
            created_by=request.user,
            date=data.get("date"),
            from_account=data.get("from_account"),
            to_account=data.get("to_account"),
            payment_method=data.get("payment_method", TreasuryMovement.Method.CASH),
            payment_method_new=data.get("payment_method_new"),
            reference=data.get("reference", ""),
            notes=data.get("notes", ""),
            justify_reason=data.get("justify_reason"),
            partner=data.get("contact"),
            invoice=data.get("invoice"),
            sale_order=data.get("sale_order"),
            purchase_order=data.get("purchase_order"),
            pos_session=data.get("pos_session"),
            transaction_number=data.get("transaction_number"),
            is_pending_registration=data.get("is_pending_registration", False),
        )

    @classmethod
    def register_internal_transfer_from_request(cls, request):
        from datetime import datetime
        from decimal import Decimal

        from .models import TreasuryAccount

        fa = TreasuryAccount.objects.get(pk=request.data["from_account_id"])
        ta = TreasuryAccount.objects.get(pk=request.data["to_account_id"])
        am = Decimal(str(request.data.get("amount", 0)))
        if am <= 0:
            raise ValueError("Invalid amount")
        ds = request.data.get("date")
        return cls.register_internal_transfer(
            fa,
            ta,
            am,
            request.user,
            notes=request.data.get("notes", ""),
            date=datetime.fromisoformat(ds).date() if ds else None,
        )

    @staticmethod
    @transaction.atomic
    def register_internal_transfer(
        from_account, to_account, amount, created_by, notes="", date=None
    ):
        """
        Traspaso entre dos cuentas de tesorería (INT-16: el método se había eliminado
        en un refactor y el endpoint `register_transfer` fallaba con AttributeError).
        Genera un TreasuryMovement TRANSFER con su asiento (Cr origen / Dr destino).
        """
        if from_account.pk == to_account.pk:
            raise ValidationError("La cuenta de origen y destino no pueden ser la misma.")
        return TreasuryService.create_movement(
            amount=amount,
            movement_type=TreasuryMovement.Type.TRANSFER,
            from_account=from_account,
            to_account=to_account,
            created_by=created_by,
            notes=notes,
            date=date,
        )

    @staticmethod
    def get_or_create_reconciliation_settings():
        from .models import ReconciliationSettings

        settings, _ = ReconciliationSettings.objects.get_or_create(treasury_account=None)
        return settings

    @staticmethod
    @transaction.atomic
    def create_movement(
        amount,
        movement_type,
        payment_method=TreasuryMovement.Method.CASH,
        date=None,
        created_by=None,
        from_account=None,
        to_account=None,
        partner=None,
        invoice=None,
        sale_order=None,
        purchase_order=None,
        payroll=None,
        payroll_payment_type=None,
        pos_session=None,
        pos_session_id=None,
        reference="",
        notes="",
        justify_reason=None,
        transaction_number=None,
        is_pending_registration=False,
        payment_method_new=None,
        is_reconciled=False,
        counterpart_account=None,
    ):
        """
        Unified method to create a TreasuryMovement.
        ``counterpart_account`` fixes the non-treasury side of the journal entry
        (e.g. VAT payable for an F29 payment) when the owner document knows it.
        Handles:
        1. Validation (Funds, Accounts)
        2. Creation of TreasuryMovement record
        3. Accounting Journal Entry creation (in real-time)
        4. Updating Business Documents (Invoices, Orders)
        5. Updating POS Session totals
        """
        if amount is not None:
            amount = Decimal(str(amount))

        if amount <= 0:
            raise ValidationError("El monto debe ser mayor a cero.")

        if not date:
            date = timezone.localdate()

        # 1. Account Logic Resolution
        # Ensure we have valid accounts for the movement type (except for CREDIT_BALANCE)
        if (
            not from_account
            and not to_account
            and payment_method != TreasuryMovement.Method.CREDIT_BALANCE
        ):
            raise ValidationError(
                "Debe especificar al menos una cuenta de tesorería (Origen o Destino)."
            )

        # Validation: Insufficient Funds for Outbound from Cash
        if from_account and from_account.account_type == TreasuryAccount.Type.CASH:
            # Refresh balance check
            if amount > from_account.current_balance:
                # We allow it but with a warning? strict?
                # Current logic was strict for transfers.
                if movement_type in [
                    TreasuryMovement.Type.TRANSFER,
                    TreasuryMovement.Type.OUTBOUND,
                ]:
                    pass  # Keeping strict logic might block business. Let's rely on frontend warning, or strict.
                    # raise ValidationError(f"Fondos insuficientes en {from_account.name}.")

        # ── Auto-draw desde línea de crédito (CHECKING accounts) ─────────
        credit_line_draw_amount = Decimal("0")
        credit_line = None
        funds_balance = (
            from_account.fresh_balance()
            if from_account
            and from_account.account_type == TreasuryAccount.Type.CHECKING
            and movement_type in (TreasuryMovement.Type.OUTBOUND, TreasuryMovement.Type.TRANSFER)
            else None
        )
        if funds_balance is not None and amount > funds_balance:
            try:
                cl = from_account.credit_line
                if cl and cl.status == CreditLine.Status.ACTIVE:
                    excess = amount - funds_balance
                    if excess > cl.available_amount:
                        raise ValidationError(
                            _(
                                "El pago de $%(amount)s excede la liquidez disponible "
                                "(saldo $%(balance)s + cupo línea $%(available)s). "
                                "Cubra el excedente o solicite un aumento de línea."
                            )
                            % {
                                "amount": amount,
                                "balance": funds_balance,
                                "available": cl.available_amount,
                            }
                        )
                    credit_line_draw_amount = excess
                    credit_line = cl
            except CreditLine.DoesNotExist:
                pass

        # 1.5 Resolve POS Session
        if not pos_session and pos_session_id:
            from .models import POSSession

            pos_session = POSSession.objects.filter(id=pos_session_id).first()

        # 1.5b Caja POS con sesión abierta tocada desde fuera de ella (ADR-0109)
        from .pos_external_guard import resolve_pos_external_reason

        pos_external_reason = resolve_pos_external_reason(
            from_account=from_account,
            to_account=to_account,
            pos_session=pos_session,
            is_pending_registration=is_pending_registration,
        )

        # 1.6 Resolve Terminal Fields from Payment Method
        terminal_device = None
        terminal_provider = None
        if (
            payment_method_new
            and payment_method_new.method_type == PaymentMethod.Type.CARD_TERMINAL
        ):
            terminal_device = payment_method_new.linked_terminal_device
            if terminal_device:
                terminal_provider = terminal_device.provider

        # 2. Create TreasuryMovement
        movement = TreasuryMovement.objects.create(
            terminal_device=terminal_device,
            terminal_provider=terminal_provider,
            movement_type=movement_type,
            payment_method=payment_method,
            payment_method_new=payment_method_new,
            amount=amount,
            date=date,
            created_by=created_by,
            from_account=from_account,
            to_account=to_account,
            contact=partner,
            invoice=invoice,
            sale_order=sale_order,
            purchase_order=purchase_order,
            payroll=payroll,
            payroll_payment_type=payroll_payment_type,
            reference=reference or "",
            notes=notes or "",
            justify_reason=justify_reason,
            pos_session=pos_session,
            pos_external_reason=pos_external_reason,
            transaction_number=transaction_number,
            is_pending_registration=is_pending_registration,
            is_reconciled=is_reconciled,
        )

        # 3. Handle Business Documents (Status Updates)
        TreasuryService.update_related_document_status(
            movement, invoice, sale_order, purchase_order, payroll
        )

        # 4. Handle POS Session Totals
        if pos_session:
            TreasuryService._update_pos_session(movement, pos_session)

        # 5. Generate Accounting Entry
        if not is_pending_registration:
            TreasuryService._create_accounting_entry(
                movement, counterpart_account=counterpart_account
            )

        # 6. Create PartnerTransaction if applicable
        if (
            movement.justify_reason
            in [
                TreasuryMovement.JustifyReason.CAPITAL_CONTRIBUTION,
                TreasuryMovement.JustifyReason.PARTNER_WITHDRAWAL,
            ]
            and movement.contact
            and movement.contact.is_partner
        ):
            from contacts.partner_models import PartnerTransaction

            partner = movement.contact

            # Smart Type Selection
            if movement.movement_type == TreasuryMovement.Type.INBOUND:
                # If it's an inbound contribution, check if it's paying a pending capital subscription
                if partner.partner_pending_capital > 0:
                    target_tx_type = (
                        PartnerTransaction.Type.CAPITAL_CONTRIBUTION_CASH
                    )  # Generic but correct
                else:
                    target_tx_type = PartnerTransaction.Type.CAPITAL_CONTRIBUTION_CASH
            else:
                # Withdrawal side: Smart Type Selection
                if partner.partner_dividends_payable_balance > 0:
                    target_tx_type = PartnerTransaction.Type.DIVIDEND_PAYMENT
                else:
                    target_tx_type = PartnerTransaction.Type.PROVISIONAL_WITHDRAWAL

            PartnerTransaction.objects.get_or_create(
                treasury_movement=movement,
                defaults={
                    "partner": movement.contact,
                    "transaction_type": target_tx_type,
                    "amount": movement.amount,
                    "date": movement.date,
                    "description": movement.notes or f"{movement.get_justify_reason_display()}",
                    "journal_entry": movement.journal_entry,
                    "created_by": created_by,
                },
            )

        # 7. Create CREDIT_LINE_DRAW movement if excess was financed
        if credit_line_draw_amount > 0 and credit_line:
            TreasuryMovement.objects.create(
                movement_type=TreasuryMovement.Type.CREDIT_LINE_DRAW,
                payment_method=TreasuryMovement.Method.TRANSFER,
                amount=credit_line_draw_amount,
                date=date,
                created_by=created_by,
                from_account=from_account,
                credit_line=credit_line,
                reference=reference or "",
                notes=_("Cubierto por línea de crédito (pago #%(id)s).") % {"id": movement.id},
                is_pending_registration=True,
            )

        return movement

    @staticmethod
    def update_related_document_status(
        movement, invoice=None, sale_order=None, purchase_order=None, payroll=None
    ):
        # Sincroniza tareas y efectos de "documento pagado" (ADR-0084: sin escribir estados)
        targets = []
        if invoice:
            targets.append(invoice)
        if sale_order and not invoice:
            targets.append(sale_order)
        if purchase_order:
            targets.append(purchase_order)
        if payroll:
            targets.append(payroll)

        # (M4d) El GFK allocated_to no tiene escritores: se dejó de leer.
        targets = list(set(targets))  # unique

        for target in targets:
            # Recalculate total paid
            model_to_field = {
                "invoice": "invoice",
                "saleorder": "sale_order",
                "purchaseorder": "purchase_order",
            }
            field_name = model_to_field.get(target._meta.model_name, target._meta.model_name)

            # M4d: regla única de pagado (excluye anulados, signo por dirección, imputaciones)
            if hasattr(target, "total_paid"):
                total_paid = target.total_paid
            else:
                related_payments = TreasuryMovement.objects.filter(**{field_name: target}).exclude(
                    status=TreasuryMovement.MovementStatus.CANCELLED
                )
                total_paid = sum(m.amount for m in related_payments)

            target_total = getattr(target, "total", 0)
            if hasattr(target, "effective_total"):
                target_total = target.effective_total

            # Check if fully paid. ADR-0084: el pago NO escribe el estado del documento
            # (el eje de pago es `payment_status`, derivado del saldo).
            if total_paid >= target_total:
                # Efectos de "quedó pagado" solo al cruzar el umbral con este movimiento
                crossed = total_paid - (movement.amount or 0) < target_total
                if crossed and hasattr(target, "on_fully_paid"):
                    target.on_fully_paid()

                # Sync HUB Tasks
                from workflow.services import WorkflowService

                if target._meta.model_name in ["saleorder", "purchaseorder"]:
                    WorkflowService.sync_hub_tasks(target)
                elif target._meta.model_name == "invoice":
                    if hasattr(target, "sale_order") and target.sale_order:
                        WorkflowService.sync_hub_tasks(target.sale_order)
                    if hasattr(target, "purchase_order") and target.purchase_order:
                        WorkflowService.sync_hub_tasks(target.purchase_order)

    @staticmethod
    def _update_pos_session(movement, pos_session):
        # Update session totals based on payment method and type
        if pos_session.status != "OPEN":
            return

        amount = movement.amount
        allocated = movement.purchase_order or movement.sale_order or movement.invoice
        is_sale = allocated is not None and allocated.is_sale_document()

        if movement.movement_type == TreasuryMovement.Type.INBOUND:
            if is_sale:
                if movement.payment_method in (
                    TreasuryMovement.Method.CARD,
                    TreasuryMovement.Method.DEBIT_CARD,
                    TreasuryMovement.Method.CREDIT_CARD,
                    TreasuryMovement.Method.CARD_TERMINAL,
                ):
                    pos_session.total_card_sales += amount
                elif movement.payment_method == TreasuryMovement.Method.CASH:
                    pos_session.total_cash_sales += amount
                elif movement.payment_method == TreasuryMovement.Method.CHECK:
                    pos_session.total_check_sales += amount
                elif movement.payment_method == TreasuryMovement.Method.TRANSFER:
                    pos_session.total_transfer_sales += amount
                elif movement.payment_method == TreasuryMovement.Method.CREDIT:
                    pos_session.total_credit_sales += amount
                else:
                    pos_session.total_other_cash_inflow += amount
            else:
                pos_session.total_other_cash_inflow += amount

        elif movement.movement_type == TreasuryMovement.Type.OUTBOUND:
            if not is_sale:
                pos_session.total_other_cash_outflow += amount

        elif movement.movement_type == TreasuryMovement.Type.TRANSFER:
            session_treasury_id = pos_session.treasury_account_id or (
                pos_session.terminal.default_treasury_account_id if pos_session.terminal else None
            )
            if session_treasury_id:
                if movement.to_account_id == session_treasury_id:
                    pos_session.total_other_cash_inflow += amount
                elif movement.from_account_id == session_treasury_id:
                    pos_session.total_other_cash_outflow += amount

        pos_session.save()

    @staticmethod
    def _create_accounting_entry(movement, counterpart_account=None):
        settings = AccountingSettings.get_solo()
        if not settings:
            return

        date = movement.date
        partner_name = movement.contact.name if movement.contact else ""
        from core.prefix_registry import EntityPrefix

        doc_ref = movement.reference or f"{EntityPrefix.STOCK_MOVE}-{movement.id}"

        mtype = movement.movement_type
        action = {
            TreasuryMovement.Type.TRANSFER: GlosaBuilder.TRANSFERENCIA,
            TreasuryMovement.Type.INBOUND: GlosaBuilder.INGRESO,
            TreasuryMovement.Type.OUTBOUND: GlosaBuilder.EGRESO,
        }.get(mtype, "")

        entry = JournalEntry.objects.create(
            date=date,
            description=GlosaBuilder.build(action, doc_ref, partner_name, movement.amount),
            reference=f"{EntityPrefix.STOCK_MOVE}-{movement.id}",
            status=JournalEntry.State.DRAFT,
            source_content_type=ContentType.objects.get_for_model(TreasuryMovement),
            source_object_id=movement.id,
        )

        from_acc = movement.from_account.account if movement.from_account else None
        to_acc = movement.to_account.account if movement.to_account else None

        # Override for Credit Balance (Virtual Pool Account)
        if movement.payment_method == TreasuryMovement.Method.CREDIT_BALANCE:
            pool_acc = settings.default_advance_payment_account
            if pool_acc:
                if mtype == TreasuryMovement.Type.INBOUND:
                    to_acc = pool_acc
                elif mtype == TreasuryMovement.Type.OUTBOUND:
                    from_acc = pool_acc

        # Resolve the related business document (FK tipadas; GFK allocated_to retirado de lectura, M4d)
        allocated = movement.purchase_order or movement.sale_order or movement.invoice

        # 1. TRANSFER (Internal)
        if mtype == TreasuryMovement.Type.TRANSFER:
            if from_acc and to_acc:
                JournalItem.objects.create(
                    entry=entry,
                    account=from_acc,
                    debit=0,
                    credit=movement.amount,
                    partner=movement.contact,
                    partner_name=partner_name,
                    label=GlosaBuilder.item(Roles.BANCO, "Origen", doc_ref),
                )
                JournalItem.objects.create(
                    entry=entry,
                    account=to_acc,
                    debit=movement.amount,
                    credit=0,
                    partner=movement.contact,
                    partner_name=partner_name,
                    label=GlosaBuilder.item(Roles.BANCO, "Destino", doc_ref),
                )

        # 2. INBOUND (Sale / Deposit)
        elif mtype == TreasuryMovement.Type.INBOUND:
            debit_acc = to_acc

            pm = movement.payment_method_new
            is_card_terminal = bool(pm and pm.method_type == PaymentMethod.Type.CARD_TERMINAL)
            if is_card_terminal:
                provider = None
                if movement.terminal_device:
                    provider = movement.terminal_device.provider
                elif pm.linked_terminal_device_id:
                    provider = pm.linked_terminal_device.provider
                if not provider or not provider.receivable_account:
                    raise ValidationError(
                        "El proveedor del terminal no tiene 'Cuenta Por Cobrar Terminal' (clearing) configurada."
                    )
                debit_acc = provider.receivable_account

            if debit_acc:
                JournalItem.objects.create(
                    entry=entry,
                    account=debit_acc,
                    debit=movement.amount,
                    credit=0,
                    partner=movement.contact,
                    partner_name=partner_name,
                    label=GlosaBuilder.item(Roles.INGRESO, partner_name, doc_ref),
                )

            # Credit Source (Revenue / Debtor)
            source_acc = counterpart_account
            inbound_role = Roles.INGRESO
            if (
                movement.justify_reason == TreasuryMovement.JustifyReason.CAPITAL_CONTRIBUTION
                and movement.contact
                and movement.contact.is_partner
            ):
                partner = movement.contact
                from contacts.partner_service import PartnerService

                if partner.partner_pending_capital > 0:
                    source_acc = (
                        PartnerService._resolve_partner_receivable_account(partner)
                        if settings.partner_capital_receivable_account
                        else None
                    )
                    inbound_role = Roles.CAPITAL_COBRAR
                else:
                    source_acc = (
                        PartnerService._resolve_partner_contribution_account(partner)
                        if settings.partner_capital_contribution_account
                        else None
                    )
                    inbound_role = Roles.CAPITAL_SOCIAL

            if not source_acc:
                if allocated is not None and allocated._meta.model_name in ("invoice", "saleorder"):
                    source_acc = settings.default_receivable_account
                    inbound_role = Roles.CXC
                elif movement.justify_reason:
                    source_acc = TreasuryService._get_reason_account(
                        settings, movement.justify_reason, "IN"
                    )

            if not source_acc:
                source_acc = settings.default_receivable_account
                inbound_role = Roles.CXC

            if source_acc:
                JournalItem.objects.create(
                    entry=entry,
                    account=source_acc,
                    debit=0,
                    credit=movement.amount,
                    partner=movement.contact,
                    partner_name=partner_name,
                    label=GlosaBuilder.item(inbound_role, partner_name, doc_ref),
                )

        # 3. OUTBOUND (Expense / Withdrawal)
        elif mtype == TreasuryMovement.Type.OUTBOUND:
            if from_acc:
                JournalItem.objects.create(
                    entry=entry,
                    account=from_acc,
                    debit=0,
                    credit=movement.amount,
                    partner=movement.contact,
                    partner_name=partner_name,
                    label=GlosaBuilder.item(Roles.BANCO, partner_name, doc_ref),
                )

            target_acc = counterpart_account
            outbound_role = Roles.GASTO
            if (
                not target_acc
                and movement.justify_reason == TreasuryMovement.JustifyReason.PARTNER_WITHDRAWAL
                and movement.contact
                and movement.contact.is_partner
            ):
                partner = movement.contact
                from contacts.partner_service import PartnerService

                if partner.partner_dividends_payable_balance > 0:
                    target_acc = (
                        PartnerService._resolve_partner_dividends_account(partner)
                        if settings.partner_dividends_payable_account
                        else None
                    )
                    outbound_role = Roles.DIVIDENDO_PAGAR
                else:
                    if settings.partner_provisional_withdrawal_account:
                        target_acc = PartnerService._resolve_partner_withdrawal_account(partner)
                    else:
                        target_acc = (
                            settings.partner_withdrawal_account
                            or settings.pos_partner_withdrawal_account
                        )
                    outbound_role = Roles.RETIRO_PROVISORIO

            payroll_target = {
                TreasuryMovement.PayrollPaymentType.SALARY: (
                    settings.account_remuneraciones_por_pagar,
                    Roles.REMUNERACION_PAGAR,
                ),
                TreasuryMovement.PayrollPaymentType.PREVIRED: (
                    settings.account_previred_por_pagar,
                    Roles.OBLIGACIONES_PREVIRED,
                ),
                TreasuryMovement.PayrollPaymentType.ADVANCE: (
                    settings.account_anticipos,
                    Roles.ANTICIPO,
                ),
                TreasuryMovement.PayrollPaymentType.LOAN: (
                    settings.account_prestamos_trabajadores,
                    Roles.PRESTAMO_TRABAJADOR,
                ),
            }.get(movement.payroll_payment_type)
            if not target_acc and payroll_target and payroll_target[0]:
                target_acc, outbound_role = payroll_target

            if not target_acc:
                if allocated is not None:
                    if allocated.is_sale_document():
                        target_acc = settings.default_receivable_account
                        outbound_role = Roles.CXC
                    else:
                        target_acc = settings.default_payable_account
                        outbound_role = Roles.CXP
                elif movement.justify_reason:
                    target_acc = TreasuryService._get_reason_account(
                        settings, movement.justify_reason, "OUT"
                    )

            if not target_acc:
                target_acc = settings.default_payable_account
                outbound_role = Roles.CXP

            if target_acc:
                JournalItem.objects.create(
                    entry=entry,
                    account=target_acc,
                    debit=movement.amount,
                    credit=0,
                    partner=movement.contact,
                    partner_name=partner_name,
                    label=GlosaBuilder.item(outbound_role, partner_name, doc_ref),
                )

        if entry.items.count() >= 2:
            JournalEntryService.post_entry(entry)
            movement.journal_entry = entry
            movement.status = TreasuryMovement.MovementStatus.POSTED
            movement.save()
        else:
            JournalEntryService.discard(entry)

    # ── Compras en tarjeta en cuotas (Onda 2, ADR-0043) ─────────────

    @staticmethod
    def process_card_purchase_request(data: dict, user) -> dict:
        group, from_account = TreasuryService.create_card_purchase_from_payload(data, user)
        schedule_data = [
            {
                "number": inst.number,
                "due_date": inst.due_date.isoformat(),
                "principal_amount": str(inst.principal_amount),
                "is_billed": inst.is_billed,
            }
            for inst in group.schedule.all().order_by("number")
        ]
        use_movement = group.movements.order_by("id").first()
        from .serializers import TreasuryMovementSerializer

        return {
            "group": {
                "uuid": str(group.uuid),
                "display_id": group.display_id,
                "card_account": from_account.id,
                "total_amount": str(group.total_amount),
                "installments": group.installments,
                "monthly_rate": str(group.monthly_rate),
                "first_installment_date": group.first_installment_date.isoformat(),
                "client_reference": group.client_reference,
                "total_interest": str(group.total_interest),
                "total_payable": str(group.total_payable),
            },
            "installments": schedule_data,
            "movement": TreasuryMovementSerializer(use_movement).data if use_movement else None,
        }

    @staticmethod
    @transaction.atomic
    def create_card_purchase_from_payload(data: dict, user) -> tuple:
        """Parses API payload and creates a card purchase."""
        from_account_id = data.get("from_account")
        if not from_account_id:
            raise ValidationError("from_account es requerido.")

        try:
            from .models import TreasuryAccount

            from_account = TreasuryAccount.objects.get(pk=from_account_id)
        except TreasuryAccount.DoesNotExist as err:
            raise ValidationError("from_account no existe.") from err

        if from_account.account_type != TreasuryAccount.Type.CREDIT_CARD:
            raise ValidationError("card-purchase requiere from_account de tipo CREDIT_CARD.")

        partner = None
        partner_id = data.get("partner")
        if partner_id:
            from contacts.models import Contact

            try:
                partner = Contact.objects.get(pk=partner_id)
            except Contact.DoesNotExist as err:
                raise ValidationError("partner no existe.") from err

        installments = int(data.get("installments", 1))
        monthly_rate = data.get("monthly_rate", "0") or "0"
        amount = data.get("amount", "0")

        date_value = data.get("date")
        if date_value and isinstance(date_value, str):
            from datetime import date as _date

            date_value = _date.fromisoformat(date_value)

        invoice = None
        invoice_id = data.get("invoice")
        if invoice_id:
            from billing.models import Invoice

            invoice = Invoice.objects.filter(pk=invoice_id).first()

        sale_order = None
        sale_order_id = data.get("sale_order")
        if sale_order_id:
            from sales.models import SaleOrder

            sale_order = SaleOrder.objects.filter(pk=sale_order_id).first()

        purchase_order = None
        purchase_order_id = data.get("purchase_order")
        if purchase_order_id:
            from purchasing.models import PurchaseOrder

            purchase_order = PurchaseOrder.objects.filter(pk=purchase_order_id).first()

        group = TreasuryService.create_card_purchase(
            amount=amount,
            card_account=from_account,
            installments=installments,
            monthly_rate=monthly_rate,
            date=date_value,
            partner=partner,
            invoice=invoice,
            sale_order=sale_order,
            purchase_order=purchase_order,
            client_reference=data.get("client_reference", "") or "",
            notes=data.get("notes", "") or "",
            created_by=user,
        )

        return group, from_account

    @staticmethod
    @transaction.atomic
    def create_card_purchase(
        amount,
        card_account: "TreasuryAccount",
        *,
        installments: int = 1,
        monthly_rate=Decimal("0"),
        date=None,
        partner=None,
        invoice=None,
        sale_order=None,
        purchase_order=None,
        client_reference: str = "",
        notes: str = "",
        created_by=None,
    ) -> "CardPurchaseGroup":
        """
        Registra una compra con tarjeta de crédito propia en N cuotas
        (ADR-0046; supersede el modelo de N movimientos de ADR-0043).

        - `amount`: monto total de la compra.
        - `card_account`: `TreasuryAccount` con `account_type=CREDIT_CARD`.
        - `installments`: cantidad de cuotas (1 a 36).
        - `monthly_rate`: solo `0` en esta onda. `> 0` → ValidationError
          (la ruta con interés está diferida, ADR-0046 D-5).
        - `date`: fecha de compra (= primera cuota; las siguientes
          vencen un mes calendario después cada una).
        - `invoice` / `sale_order` / `purchase_order`: documentos
          vinculados (opcional, para el asiento del uso).
        - `client_reference`: id externo opcional para idempotencia.
          Un segundo POST con la misma `client_reference` retorna el
          grupo existente.
        - `notes`: notas adicionales.

        Genera **un solo** `OUTBOUND` por el total (el uso de la TC),
        posteado con el asiento estándar `D=proveedor / H=pasivo
        tarjeta` en la fecha de compra, más **N** filas de cronograma
        (`CardPurchaseInstallment`) que definen cuánto principal factura
        cada statement mensual. Las cuotas NO son movimientos ni generan
        asiento; el pago se hace a nivel statement (`pay_statement`).
        """
        from .models import CardPurchaseGroup, CardPurchaseInstallment

        amount = Decimal(str(amount))
        monthly_rate = Decimal(str(monthly_rate))

        if card_account.account_type != TreasuryAccount.Type.CREDIT_CARD:
            raise ValidationError(
                f"create_card_purchase requiere una cuenta CREDIT_CARD "
                f"(recibida: {card_account.get_account_type_display()})."
            )
        if amount <= 0:
            raise ValidationError("El monto de la compra debe ser mayor a cero.")
        if not isinstance(installments, int) or installments < 1 or installments > 36:
            raise ValidationError(
                f"La cantidad de cuotas debe estar entre 1 y 36 (recibido: {installments})."
            )
        if monthly_rate < 0 or monthly_rate >= 1:
            raise ValidationError(
                f"La tasa mensual debe estar en [0, 1) (recibido: {monthly_rate})."
            )
        if monthly_rate > 0:
            # ADR-0046 D-5: la ruta con interés (devengo por período) está
            # diferida. El checkout ya pasa monthly_rate=0.
            raise ValidationError(
                "Las compras en cuotas con interés no están soportadas por "
                "ahora (use monthly_rate=0)."
            )
        # Normalizar `date`: los callers que parten de un request
        # (purchase/sales checkout) pueden pasar un string ISO. El
        # cronograma (`date + relativedelta`) exige un date real.
        if isinstance(date, str):
            from django.utils.dateparse import parse_date, parse_datetime

            parsed = parse_date(date)
            if parsed is None:
                dt = parse_datetime(date)
                parsed = dt.date() if dt is not None else None
            date = parsed
        elif isinstance(date, datetime):
            date = date.date()
        if not date:
            date = timezone.localdate()

        # Idempotencia por client_reference.
        if client_reference:
            existing = CardPurchaseGroup.objects.filter(client_reference=client_reference).first()
            if existing is not None:
                return existing

        # Calcular principal por cuota (residuo en la última).
        # `quantize(Decimal('0.01'))` aplica redondeo bancario a 2
        # decimales; la última cuota recibe el ajuste.
        principal_base = (amount / installments).quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP,
        )
        principals: list[Decimal] = [principal_base] * (installments - 1)
        principals.append(amount - sum(principals))

        # Crear el grupo (agrupador lógico; sin interés en esta onda).
        group = CardPurchaseGroup.objects.create(
            card_account=card_account,
            partner=partner,
            total_amount=amount,
            installments=installments,
            monthly_rate=Decimal("0"),
            principal_per_installment=principal_base,
            first_installment_date=date,
            client_reference=client_reference or "",
            notes=notes or "",
            created_by=created_by,
        )

        # ── Uso de la TC: 1 OUTBOUND por el total (ADR-0046 D-1) ──────
        # El pasivo (H=tarjeta) y la liquidación del proveedor (D) se
        # reconocen completos en la fecha de compra, una sola vez.
        # `is_billed=True`: es el uso, no un cargo pendiente de facturar
        # (lo que se factura por mes vive en el cronograma, abajo).
        purchase_mv = TreasuryService.create_movement(
            amount=amount,
            movement_type=TreasuryMovement.Type.OUTBOUND,
            payment_method=TreasuryMovement.Method.CARD,
            date=date,
            created_by=created_by,
            from_account=card_account,
            partner=partner,
            invoice=invoice,
            sale_order=sale_order,
            purchase_order=purchase_order,
            reference=f"{EntityPrefix.CARD_PURCHASE_GROUP}-{group.uuid}",
            notes=(f"Compra TC {group.display_id} en {installments} cuota(s) {notes}".strip()),
        )
        purchase_mv.card_purchase_group = group
        purchase_mv.is_billed = True
        purchase_mv.save(update_fields=["card_purchase_group", "is_billed"])

        # E4: el asiento del uso (D=proveedor / H=pasivo tarjeta) es el pilar
        # de ADR-0046 (pasivo completo el día de la compra). Si no se posteó
        # —p.ej. el proveedor no tiene cuenta por pagar ni hay
        # `default_payable_account` configurada— `_create_accounting_entry`
        # descarta el asiento en silencio. Verificamos la post-condición y
        # abortamos: como todo el método es @transaction.atomic, el grupo, el
        # movimiento y el cronograma se revierten en bloque (sin pasivo
        # fantasma ni cuotas que facturen una deuda nunca registrada).
        if purchase_mv.journal_entry_id is None:
            raise ValidationError(
                "No se pudo contabilizar el uso de la tarjeta de crédito "
                f"(${amount}): no se resolvió la cuenta de contrapartida. "
                "Verifique que el proveedor tenga cuenta por pagar o configure "
                "`default_payable_account` en Configuración Contable."
            )

        # ── Cronograma: N cuotas (ADR-0046 D-2) ──────────────────────
        # Filas planas, sin contabilidad. Definen cuánto principal entra
        # en el billed_amount de cada statement mensual. El vencimiento
        # avanza por mes calendario desde la fecha de compra.
        CardPurchaseInstallment.objects.bulk_create(
            [
                CardPurchaseInstallment(
                    card_purchase_group=group,
                    number=i + 1,
                    due_date=date + relativedelta(months=i),
                    principal_amount=principals[i],
                )
                for i in range(installments)
            ]
        )

        return group

    @staticmethod
    def _get_reason_account(settings, reason, direction):
        if reason == "TIP" and direction == "IN":
            return settings.pos_tip_account
        elif reason == "ROUNDING":
            return settings.pos_rounding_adjustment_account or settings.rounding_adjustment_account
        elif reason == "COUNTING_ERROR":
            return settings.pos_counting_error_account
        elif reason == "SYSTEM_ERROR":
            return settings.pos_system_error_account
        elif reason == "OTHER_IN" and direction == "IN":
            return settings.pos_other_inflow_account
        elif reason == "OTHER_OUT" and direction == "OUT":
            return settings.pos_other_outflow_account
        elif reason == "THEFT" and direction == "OUT":
            return settings.pos_theft_account
        elif reason == "PARTNER_WITHDRAWAL" and direction == "OUT":
            return settings.pos_partner_withdrawal_account
        elif reason == "CASHBACK" and direction == "OUT":
            return settings.pos_cashback_error_account
        return None

    # Documents whose payment movement must be annulled through the document
    # itself (ADR-0091): (reverse accessor on JournalEntry, is_many, label).
    _OWNER_ACCESSORS = (
        ("employee_movements", True, "el movimiento con el empleado"),
        ("payroll_payments", True, "el pago de la liquidación"),
        ("f29_payment", False, "el pago F29"),
    )

    @staticmethod
    def assert_not_owned(movement: TreasuryMovement):
        if movement.terminal_settlements.exclude(status="CANCELLED").exists():
            raise ValidationError(
                "Este movimiento pertenece a un abono de terminal; anúlelo desde el abono."
            )
        if movement.terminal_settlement_adjustments.exists():
            raise ValidationError(
                "Este movimiento es el descuento de una venta anulada registrado en la mesa "
                "de ajustes de abonos."
            )
        entry = movement.journal_entry
        if entry is None:
            return
        for accessor, is_many, label in TreasuryService._OWNER_ACCESSORS:
            owned = (
                getattr(entry, accessor).exists()
                if is_many
                else getattr(entry, accessor, None) is not None
            )
            if owned:
                raise ValidationError(
                    f"Este movimiento pertenece a {label}; anúlelo desde ese documento."
                )

    @staticmethod
    def validate_purge(movement: TreasuryMovement):
        """
        Un movimiento solo puede purgarse (hard delete) si está CANCELLED y no dejó
        huella contable: movimientos anulados con reversos se conservan por auditoría.
        """
        if movement.status != TreasuryMovement.MovementStatus.CANCELLED:
            raise ValidationError("Use el endpoint de cancelación para movimientos activos.")
        if movement.journal_entry_id is not None:
            raise ValidationError(
                "No se puede eliminar: el movimiento tiene asientos contables asociados. "
                "Los documentos anulados se conservan como pista de auditoría."
            )

    @staticmethod
    @transaction.atomic
    def cancel_movement(
        movement: TreasuryMovement, user=None, reason: str = "", from_owner: bool = False
    ):
        """
        Cancels a DRAFT movement: voids the unposted journal entry and marks
        the movement as CANCELLED. No reversals — a movement with a POSTED
        journal entry must be annulled (see annul_movement) per deletion-policy.
        Never hard-deletes the movement record.
        """
        from core.services.document import lock_document

        lock_document(movement)

        if movement.status == TreasuryMovement.MovementStatus.CANCELLED:
            return movement

        if not from_owner:
            TreasuryService.assert_not_owned(movement)

        if movement.is_reconciled:
            raise ValidationError("No se puede cancelar un movimiento conciliado.")

        if movement.journal_entry and movement.journal_entry.status == JournalEntry.State.POSTED:
            raise ValidationError(
                "No se puede cancelar: el movimiento ya está contabilizado. "
                "Use 'Anular' para revertir con asiento de reversión."
            )

        if movement.journal_entry:
            from tax.services import validate_period_open

            validate_period_open(movement.journal_entry.date, action="cancelar el movimiento")
            je = movement.journal_entry
            movement.journal_entry = None
            movement.save(update_fields=["journal_entry"])
            try:
                JournalEntryService.void(je)
            except ProtectedError:
                pass

        movement.status = TreasuryMovement.MovementStatus.CANCELLED
        movement.cancelled_at = timezone.now()
        movement.save()

        from workflow.services import WorkflowService

        WorkflowService.log_transition(movement, "cancel", user=user, reason=reason)
        return movement

    @staticmethod
    @transaction.atomic
    def annul_movement(
        movement: TreasuryMovement,
        user=None,
        reason: str = "",
        treasury_account_id: int = None,
        amount: Decimal = None,
        from_owner: bool = False,
    ):
        """
        Annuls a movement: reverses its POSTED journal entry (reversal dated
        today, original untouched) and marks it as CANCELLED.

        If treasury_account_id is provided, also creates a return TreasuryMovement
        to track where the refund is deposited to / taken from.
        """
        from core.services.document import lock_document

        lock_document(movement)

        if movement.status == TreasuryMovement.MovementStatus.CANCELLED:
            return movement

        if not from_owner:
            TreasuryService.assert_not_owned(movement)

        if not reason:
            raise ValidationError("Debe indicar el motivo de la anulación.")

        if movement.is_reconciled:
            raise ValidationError("No se puede anular un movimiento conciliado.")

        if movement.journal_entry and movement.journal_entry.status == JournalEntry.State.POSTED:
            from tax.services import validate_period_open

            validate_period_open(timezone.localdate(), action="anular el movimiento")
            JournalEntryService.reverse_entry(
                movement.journal_entry,
                description=f"Anulación Movimiento {movement.id}",
                allow_automatic=True,
            )
        elif movement.journal_entry:
            je = movement.journal_entry
            movement.journal_entry = None
            movement.save(update_fields=["journal_entry"])
            try:
                JournalEntryService.void(je)
            except ProtectedError:
                pass

        # ── Devolución del dinero (INT-15) ───────────────────────────────
        # La reversión anterior ya deshace el pago completo en la contabilidad
        # (CxC/CxP restituida y salida de la cuenta original). Por eso la devolución
        # NO genera otro asiento contra CxC/CxP:
        #   - misma cuenta que el pago → no hay nada más que registrar;
        #   - otra cuenta → el dinero quedó en la original y sale de la elegida:
        #     traspaso interno entre ambas (sin vínculo con la orden/factura).
        # Una devolución parcial no es una anulación: usar register_payment_return.
        if treasury_account_id:
            refund_amount = amount or movement.amount
            if refund_amount != movement.amount:
                raise ValidationError(
                    "La anulación devuelve el pago completo. Para una devolución parcial "
                    "use 'Registrar devolución' o una Nota de Crédito."
                )

            try:
                treasury_acc = TreasuryAccount.objects.get(pk=treasury_account_id)
            except TreasuryAccount.DoesNotExist as err:
                raise ValidationError("La cuenta de tesorería seleccionada no existe.") from err

            check = getattr(movement, "check_receipt", None)
            if check:
                # El cheque se anula; su movimiento queda como registro sin asiento y
                # sin vínculo documental (el pago ya quedó revertido arriba).
                void_movement = CheckService.void_and_return_movement(check, notes=reason)
                TreasuryMovement.objects.filter(pk=void_movement.pk).update(
                    invoice=None, sale_order=None, purchase_order=None
                )
            else:
                original_acc = (
                    movement.to_account
                    if movement.movement_type == TreasuryMovement.Type.INBOUND
                    else movement.from_account
                )
                if original_acc and original_acc.pk != treasury_acc.pk:
                    inbound = movement.movement_type == TreasuryMovement.Type.INBOUND
                    TreasuryService.create_movement(
                        amount=refund_amount,
                        movement_type=TreasuryMovement.Type.TRANSFER,
                        # Cobro anulado: sale de la cuenta elegida hacia la original.
                        # Pago anulado: el reembolso entra a la elegida desde la original.
                        from_account=treasury_acc if inbound else original_acc,
                        to_account=original_acc if inbound else treasury_acc,
                        partner=movement.contact,
                        created_by=user,
                        reference=f"DEV-{movement.id}",
                        notes=f"Devolución por anulación desde otra cuenta: {reason}",
                    )

        movement.status = TreasuryMovement.MovementStatus.CANCELLED
        movement.cancelled_at = timezone.now()
        movement.save()

        from workflow.services import WorkflowService

        WorkflowService.log_transition(movement, "annul", user=user, reason=reason)
        return movement

    @staticmethod
    def create_movement_from_payload(data: dict, *, created_by) -> "TreasuryMovement":
        """
        Resolves all entity references from a raw request payload dict and delegates
        to create_movement. Handles aliased field names from different frontend callers.

        Accepts:
          amount, movement_type | payment_type, payment_method | paymentMethod,
          treasury_account_id | treasury_account, contact_id | partner,
          invoice_id | invoice, purchase_order_id | purchase_order,
          sale_order_id | sale_order, payment_method_id | payment_method_new,
          pos_session_id | pos_session, reference, transaction_number,
          is_pending_registration
        """
        amount_val = data.get("amount")
        if not amount_val:
            raise ValidationError("Amount required")
        amount = Decimal(str(amount_val))

        movement_type = data.get("movement_type") or data.get("payment_type")
        payment_method = (
            data.get("payment_method") or data.get("paymentMethod") or TreasuryMovement.Method.CASH
        )

        is_pending = data.get("is_pending_registration", False)
        if isinstance(is_pending, str):
            is_pending = is_pending.lower() == "true"

        # Resolve treasury account → from/to based on direction
        treasury_account_id = data.get("treasury_account_id") or data.get("treasury_account")
        treasury_account = None
        if treasury_account_id:
            treasury_account = TreasuryAccount.objects.get(pk=treasury_account_id)

        from_account = to_account = None
        if movement_type == TreasuryMovement.Type.INBOUND:
            to_account = treasury_account
        elif movement_type == TreasuryMovement.Type.OUTBOUND:
            from_account = treasury_account

        # Resolve related entities
        contact_id = data.get("contact_id") or data.get("partner")
        partner = None
        if contact_id:
            from contacts.models import Contact

            partner = Contact.objects.filter(pk=contact_id).first()

        invoice = None
        invoice_id = data.get("invoice_id") or data.get("invoice")
        if invoice_id:
            from billing.models import Invoice

            invoice = Invoice.objects.filter(pk=invoice_id).first()

        purchase_order = None
        purchase_order_id = data.get("purchase_order_id") or data.get("purchase_order")
        if purchase_order_id:
            from purchasing.models import PurchaseOrder

            purchase_order = PurchaseOrder.objects.filter(pk=purchase_order_id).first()

        sale_order = None
        sale_order_id = data.get("sale_order_id") or data.get("sale_order")
        if sale_order_id:
            from sales.models import SaleOrder

            sale_order = SaleOrder.objects.filter(pk=sale_order_id).first()

        payment_method_new = None
        payment_method_id = data.get("payment_method_id") or data.get("payment_method_new")
        if payment_method_id:
            payment_method_new = PaymentMethod.objects.filter(pk=payment_method_id).first()

        pos_session_id = data.get("pos_session_id") or data.get("pos_session")

        return TreasuryService.create_movement(
            amount=amount,
            movement_type=movement_type,
            payment_method=payment_method,
            payment_method_new=payment_method_new,
            from_account=from_account,
            to_account=to_account,
            reference=data.get("reference", ""),
            partner=partner,
            invoice=invoice,
            purchase_order=purchase_order,
            sale_order=sale_order,
            transaction_number=data.get("transaction_number"),
            is_pending_registration=is_pending,
            pos_session_id=pos_session_id,
            created_by=created_by,
        )


class TerminalBatchService:
    @classmethod
    def generate_monthly_invoice_from_request(cls, request):
        from .models import PaymentTerminalProvider

        prov = PaymentTerminalProvider.objects.get(pk=request.data["provider_id"])
        return cls.generate_monthly_invoice(
            prov,
            int(request.data["year"]),
            int(request.data["month"]),
            request.user,
            request.data.get("number"),
            request.data.get("date"),
            request.FILES.get("document_attachment"),
        )

    @staticmethod
    def create_batch_from_request(request) -> "TerminalBatch":
        data = request.data
        from .models import PaymentMethod, PaymentTerminalProvider

        provider_id = data.get("provider")
        payment_method_id = data.get("payment_method")
        provider = PaymentTerminalProvider.objects.get(pk=provider_id)
        payment_method = None
        if payment_method_id:
            payment_method = PaymentMethod.objects.get(pk=payment_method_id)

        return TerminalBatchService.create_batch(
            provider=provider,
            payment_method=payment_method,
            sales_date=data.get("sales_date"),
            sales_date_end=data.get("sales_date_end"),
            gross_amount=Decimal(str(data.get("gross_amount"))),
            commission_base=Decimal(str(data.get("commission_base", 0))),
            commission_tax=Decimal(str(data.get("commission_tax", 0))),
            net_amount=Decimal(str(data.get("net_amount"))),
            terminal_reference=data.get("terminal_reference", ""),
            user=request.user,
            movement_ids=data.get("movement_ids", None),
        )

    @staticmethod
    @transaction.atomic
    def create_batch(
        provider,
        payment_method,
        sales_date,
        gross_amount,
        commission_base,
        commission_tax,
        net_amount,
        terminal_reference="",
        user=None,
        movement_ids=None,
        sales_date_end=None,
    ):
        """
        Create a TerminalBatch and its accounting entries.
        Stage 2 of the Terminal accounting flow.
        """
        # 1. Validation
        commission_total = commission_base + commission_tax
        expected_net = gross_amount - commission_total

        if abs(net_amount - expected_net) > Decimal("0.01"):
            raise ValidationError(
                f"El monto neto no coincide con Bruto - Comisión. Esperado: {expected_net}"
            )

        # Accounts resolution — all per-provider, no global fallbacks.
        # Provider's receivable_account is the clearing account that was debited at
        # Stage 1.2; Stage 2 credits it to close the cycle. Commission and IVA
        # accounts are mandatory at provider level for granular reporting.
        receivable_acc = provider.receivable_account
        comm_acc = provider.commission_expense_account
        iva_acc = provider.commission_iva_account

        # Bank deposit account: use the "Método de Depósito (Hacia Banco)" chosen
        # in the batch modal. The method must represent a transfer/cash settlement
        # to a real bank — never a CARD_TERMINAL method, whose treasury account is
        # itself the provider's clearing and would create a self-canceling entry.
        if not payment_method:
            # Try to resolve from provider's default deposit account
            if provider.default_deposit_account_id:
                payment_method = PaymentMethod.objects.filter(
                    treasury_account=provider.default_deposit_account,
                    method_type__in=[
                        PaymentMethod.Type.CASH,
                        PaymentMethod.Type.TRANSFER,
                        PaymentMethod.Type.CARD,
                        PaymentMethod.Type.DEBIT_CARD,
                        PaymentMethod.Type.CREDIT_CARD,
                    ],
                    allow_for_sales=True,
                    is_active=True,
                ).first()
            if not payment_method:
                raise ValidationError(
                    "Debe seleccionar un Método de Depósito (Hacia Banco) para registrar la liquidación, "
                    "o configure una Cuenta de Tesorería por Defecto en el proveedor."
                )
        if payment_method.method_type == PaymentMethod.Type.CARD_TERMINAL:
            raise ValidationError(
                "El Método de Depósito no puede ser un método CARD_TERMINAL: ese tipo "
                "representa la entrada de la venta, no el abono al banco. Use un método "
                "de tipo TRANSFER o CASH cuya cuenta de tesorería sea el banco real."
            )
        deposit_treasury = payment_method.treasury_account
        # Reject treasury accounts that are themselves clearing/merchant pools — the
        # deposit must land in a real bank/cash account so the cycle Stage 1.2 → Stage 2
        # actually moves money out of the clearing.
        if (
            deposit_treasury
            and deposit_treasury.account_type in TreasuryAccount._NON_CASH_EQUIVALENT_TYPES
        ):
            raise ValidationError(
                f"La cuenta de tesorería del Método de Depósito es de tipo "
                f"'{deposit_treasury.get_account_type_display()}' (cuenta puente). "
                f"Seleccione un método cuya cuenta sea un banco real (CHECKING) o caja (CASH)."
            )
        bank_acc = deposit_treasury.account if deposit_treasury else None

        if not receivable_acc:
            raise ValidationError(
                "El proveedor del terminal no tiene configurada la 'Cuenta Por Cobrar Terminal' (clearing)."
            )
        if not comm_acc:
            raise ValidationError(
                "El proveedor del terminal no tiene configurada la 'Cuenta Gasto Comisión'."
            )
        if not iva_acc:
            raise ValidationError(
                "El proveedor del terminal no tiene configurada la 'Cuenta IVA Comisión'."
            )
        if not bank_acc:
            raise ValidationError(
                "Debe seleccionar un Método de Depósito con cuenta de tesorería válida para registrar la liquidación."
            )
        if bank_acc.pk == receivable_acc.pk:
            raise ValidationError(
                "El Método de Depósito apunta a la misma cuenta que la cuenta puente del proveedor. "
                "Configure un método cuya cuenta de tesorería sea la cuenta bancaria real donde se acreditó el depósito."
            )

        # 2. Identify Payments
        payments = TreasuryMovement.objects.none()
        if movement_ids:
            payments = TreasuryMovement.objects.filter(
                id__in=movement_ids,
                payment_method_new__method_type=PaymentMethod.Type.CARD_TERMINAL,
                terminal_device__provider=provider,
                terminal_batch__isnull=True,
            )

        batch = TerminalBatch.objects.create(
            provider=provider,
            payment_method=payment_method,
            sales_date=sales_date,
            sales_date_end=sales_date_end,
            settlement_date=timezone.localdate(),  # Or passed as arg
            deposit_date=timezone.localdate(),  # Assuming deposit happens on settlement report
            gross_amount=gross_amount,
            commission_base=commission_base,
            commission_tax=commission_tax,
            commission_total=commission_total,
            net_amount=net_amount,
            terminal_reference=terminal_reference,
            status=TerminalBatch.Status.SETTLED,
            created_by=user,
        )

        # Link payments
        payments.update(terminal_batch=batch)

        # 3. Create Accounting Entry (Settlement)
        first_movement = payments.first()
        source_ct = ContentType.objects.get_for_model(TreasuryMovement) if first_movement else None
        source_oid = first_movement.id if first_movement else None
        doc_ref = f"LIQ-{batch.display_id}"
        entry = JournalEntry.objects.create(
            date=batch.settlement_date,
            description=GlosaBuilder.build(
                GlosaBuilder.LIQUIDACION_TC,
                doc_ref,
                provider.name,
                gross_amount,
            ),
            reference=f"LIQ-JE-{batch.id}",
            status=JournalEntry.State.DRAFT,
            source_content_type=source_ct,
            source_object_id=source_oid,
        )

        # A. Commission Expense - Net (Debit)
        JournalItem.objects.create(
            entry=entry,
            account=comm_acc,
            debit=commission_base,
            credit=0,
            label=GlosaBuilder.item(Roles.COMISION, doc_ref=doc_ref),
        )

        # B. IVA Commission (Debit)
        JournalItem.objects.create(
            entry=entry,
            account=iva_acc,
            debit=commission_tax,
            credit=0,
            label=GlosaBuilder.item(Roles.IVA_CREDITO, "Comisión TC", doc_ref),
        )

        # C. Bank Check/Transfer (Debit) <-- Net Amount received
        JournalItem.objects.create(
            entry=entry,
            account=bank_acc,
            debit=net_amount,
            credit=0,
            label=GlosaBuilder.item(Roles.BANCO, "Liquidación TC", doc_ref),
        )

        # D. Receivable Offset (Credit) <-- Gross Amount was previously debited here
        JournalItem.objects.create(
            entry=entry,
            account=receivable_acc,
            debit=0,
            credit=gross_amount,
            label=GlosaBuilder.item(Roles.CXC, "Liquidación TC", doc_ref),
        )

        JournalEntryService.post_entry(entry)

        batch.settlement_journal_entry = entry

        # 4. Create Settlement TreasuryMovement (INBOUND, net_amount)
        # The provider's clearing is a virtual/bridge treasury — the real cash
        # arrival happens in the bank account chosen as deposit method. Modeling
        # this as INBOUND to that bank ensures the movement surfaces in the bank
        # reconciliation workbench for 1:1 matching with the actual bank statement.
        # journal_entry stays null: accounting is already booked above as
        # settlement_journal_entry on the batch.
        settlement_movement = TreasuryMovement.objects.create(
            movement_type=TreasuryMovement.Type.INBOUND,
            payment_method=TreasuryMovement.Method.TRANSFER,
            amount=net_amount,
            date=batch.settlement_date,
            to_account=deposit_treasury,
            payment_method_new=payment_method,
            contact=provider.supplier,
            reference=f"LIQ-{batch.display_id}",
            notes=f"Liquidación terminal {provider.name} - Ventas {sales_date} (Bruto: ${gross_amount}, Comisión: ${commission_total})",
            terminal_batch=batch,
            created_by=user,
            is_reconciled=False,
        )

        batch.settlement_movement = settlement_movement
        batch.save()

        return batch

    @staticmethod
    @transaction.atomic
    def generate_monthly_invoice(
        provider, year, month, user=None, number=None, date=None, document_attachment=None
    ):
        """
        Aggregates SETTLED batches for a month/provider and generates a Supplier Invoice.
        Status -> INVOICED.
        """
        # Find batches
        batches = TerminalBatch.objects.filter(
            provider=provider,
            sales_date__year=year,
            sales_date__month=month,
            status=TerminalBatch.Status.SETTLED,
            supplier_invoice__isnull=True,
        )

        if not batches.exists():
            return None

        # Materialize totals before status mutation (line 725 changes status=INVOICED,
        # which would empty the queryset on re-iteration).
        batch_list = list(batches)
        total_commission_net = sum(b.commission_base for b in batch_list)
        total_commission_tax = sum(b.commission_tax for b in batch_list)

        supplier = provider.supplier
        commission_product = provider.commission_product

        if not commission_product:
            from django.core.exceptions import ValidationError

            raise ValidationError(
                f"El proveedor {provider.name} no tiene un 'Producto de Comisión' configurado."
            )

        # 2. Create Purchase Order
        from billing.services import BillingService
        from purchasing.models import PurchaseLine, PurchaseOrder
        from purchasing.services import PurchaseOrderService

        po = PurchaseOrder.objects.create(
            supplier=supplier,
            date=date or timezone.localdate(),
            notes=f"Comisiones Terminales {month}/{year}",
            payment_method=PurchaseOrder.PaymentMethod.CREDIT,
        )

        # Create Line — set tax_rate from the actual effective rate of the settled
        # batches so the resulting invoice total matches what the provider charged
        # (avoids divergence from product's default 19% if the provider applied a
        # different effective rate, exemption, or rounding).
        if total_commission_net > 0 and total_commission_tax > 0:
            effective_tax_rate = (total_commission_tax / total_commission_net) * Decimal("100")
            effective_tax_rate = effective_tax_rate.quantize(Decimal("0.01"))
        else:
            effective_tax_rate = Decimal("0.00")

        PurchaseLine.objects.create(
            order=po,
            product=commission_product,
            quantity=1,
            unit_cost=total_commission_net,
            tax_rate=effective_tax_rate,
            uom=commission_product.uom,
        )

        # 3. Confirm PO
        PurchaseOrderService().confirm(po, user=user)

        # 4. Generate Invoice
        BillingService.create_purchase_bill(
            po,
            supplier_invoice_number=number or f"COM-{po.number}",
            date=date or timezone.localdate(),
        )

        # Re-fetch invoice linked to PO
        invoice = po.invoices.first()
        if not invoice:
            raise ValidationError("Error generando factura desde la orden de compra.")

        # Update Invoice details
        if number:
            invoice.number = number
        if document_attachment:
            invoice.document_attachment = document_attachment
        if date:
            invoice.date = date
        invoice.save()

        # 5. Link Batches
        batches.update(supplier_invoice=invoice, status=TerminalBatch.Status.INVOICED)

        # 6. Cancel Bridge Accounts against Supplier Payable (direct JournalEntry)
        # The settlement batches debited Commission Bridge + IVA Bridge against the
        # Terminal Receivable. Now that the supplier invoice exists, we offset both
        # bridges by crediting them and debiting the supplier's payable.
        settings = AccountingSettings.get_solo()
        comm_bridge = provider.commission_expense_account or (
            settings.terminal_commission_bridge_account if settings else None
        )
        iva_bridge = provider.commission_iva_account or (
            settings.terminal_iva_bridge_account if settings else None
        )
        payable_acc = settings.default_payable_account if settings else None

        if not (comm_bridge and iva_bridge and payable_acc):
            raise ValidationError(
                "Faltan cuentas para cancelar las cuentas puente de comisión: configure cuentas de comisión/IVA en el proveedor (o globales) y la cuenta por pagar del contacto."
            )

        bridge_total = total_commission_net + total_commission_tax
        doc_ref = f"BRIDGE-{invoice.display_id}"

        bridge_entry = JournalEntry.objects.create(
            date=date or timezone.localdate(),
            description=GlosaBuilder.build(
                GlosaBuilder.TRASPASO_CONCILIACION,
                doc_ref,
                provider.name,
                bridge_total,
            ),
            reference=f"BRIDGE-{invoice.display_id}",
            status=JournalEntry.State.DRAFT,
            source_content_type=ContentType.objects.get_for_model(TreasuryMovement),
            source_object_id=invoice.id,
        )
        JournalItem.objects.create(
            entry=bridge_entry,
            account=payable_acc,
            debit=bridge_total,
            credit=0,
            label=GlosaBuilder.item(Roles.CXP, "Comisiones TC", doc_ref),
        )
        JournalItem.objects.create(
            entry=bridge_entry,
            account=comm_bridge,
            debit=0,
            credit=total_commission_net,
            label=GlosaBuilder.item(Roles.COMISION, "Puente", doc_ref),
        )
        if total_commission_tax > 0:
            JournalItem.objects.create(
                entry=bridge_entry,
                account=iva_bridge,
                debit=0,
                credit=total_commission_tax,
                label=GlosaBuilder.item(Roles.IVA_CREDITO, "Puente TC", doc_ref),
            )
        JournalEntryService.post_entry(bridge_entry)

        return invoice


class ProviderAccountService:
    """Gestión automática de cuentas contables para proveedores de terminal."""

    @staticmethod
    def ensure_bridge_account(provider_name: str) -> "TreasuryAccount":
        """
        Garantiza que exista una TreasuryAccount de tipo BRIDGE para el
        proveedor de terminal. Idempotente: si ya existe una con ese nombre,
        la reusa.

        Sigue el patrón de CheckService.ensure_portfolio_account().
        """
        from django.utils.text import slugify

        code_base = slugify(provider_name)[:8].upper() or "PROVIDER"
        bridge, created = TreasuryAccount.objects.get_or_create(
            account_type=TreasuryAccount.Type.BRIDGE,
            name=f"Puente {provider_name}",
            defaults={
                "currency": "CLP",
                "code": f"BRIDGE-{code_base}",
            },
        )
        if created:
            logger.info(f"Auto-creada TreasuryAccount BRIDGE: {bridge.name} (code={bridge.code})")
        return bridge


class BankStatementService:
    @classmethod
    def confirm_from_request(cls, request, statement):
        return cls.confirm(statement=statement)

    """
    Lógica de negocio para BankStatement.
    Centraliza operaciones de ciclo de vida que antes vivían directamente en las vistas.
    """

    @staticmethod
    @transaction.atomic
    def confirm(*, statement: "BankStatement") -> "BankStatement":
        """
        Confirma (cierra) una cartola bancaria validando que todas las líneas
        estén reconciliadas o excluidas.

        Reemplaza el bloque de validación + ``statement.save()`` que vivía en
        ``BankStatementViewSet.confirm`` (treasury/views.py).

        Args:
            statement: Instancia de BankStatement a confirmar.

        Raises:
            ValueError: Si la cartola ya está confirmada o quedan líneas sin reconciliar.

        Returns:
            La misma instancia con ``status = "CONFIRMED"``.
        """

        if statement.status == "CONFIRMED":
            raise ValueError("Cartola ya confirmada.")

        unreconciled = statement.lines.filter(reconciliation_status="UNRECONCILED").count()
        if unreconciled > 0:
            raise ValueError(
                f"{unreconciled} líneas sin reconciliar. "
                "Debes reconciliar o excluir todas las líneas."
            )

        statement.status = "CONFIRMED"
        statement.save(update_fields=["status"])

        # Publish DRAFT difference adjustments for all groups linked to this statement.
        # post_entry valida el cuadre; si uno falla, la transacción deja la cartola como estaba.
        from accounting.models import JournalEntry
        from accounting.services import JournalEntryService

        from .models import ReconciliationMatch

        draft_matches = (
            ReconciliationMatch.objects.filter(
                lines__statement=statement, difference_journal_entry__isnull=False
            )
            .select_related("difference_journal_entry")
            .distinct()
        )
        for match in draft_matches:
            entry = match.difference_journal_entry
            if entry and entry.status == JournalEntry.State.DRAFT:
                JournalEntryService.post_entry(entry)

        return statement

    @staticmethod
    def delete_block_reason(statement: "BankStatement") -> str | None:
        """Motivo por el que la cartola no puede eliminarse, o None si puede.

        Solo un borrador sin ningún trabajo de conciliación (todas las líneas
        UNRECONCILED): una línea excluida o conciliada ya representa decisiones
        del operador y su eliminación las borraría en silencio.
        """
        if statement.status != "DRAFT":
            return "Solo se puede eliminar una cartola en borrador."
        if statement.lines.exclude(reconciliation_status="UNRECONCILED").exists():
            return "La cartola tiene líneas conciliadas o excluidas. Deshaz esos cambios antes de eliminarla."
        return None

    @staticmethod
    @transaction.atomic
    def delete_draft(*, statement: "BankStatement") -> None:
        """Elimina un borrador sin trabajo de conciliación (líneas en cascada).

        El archivo original se borra del almacenamiento solo tras el commit, para
        que un rollback no deje la cartola sin su adjunto.
        """
        reason = BankStatementService.delete_block_reason(statement)
        if reason:
            raise ValueError(reason)
        file_name = statement.file.name if statement.file else None
        storage = statement.file.storage if statement.file else None
        statement.delete()
        if file_name and storage is not None:
            transaction.on_commit(lambda: storage.delete(file_name))

    @staticmethod
    def bulk_restore_from_request(request) -> int:
        """Vuelve a incluir (UNRECONCILED) las líneas EXCLUDED de la selección.

        Las líneas que no están excluidas no se tocan: una línea conciliada o en match
        se deshace con su propia acción (unmatch), no con esta.
        """
        from .models import BankStatementLine

        line_ids = request.data.get("line_ids", [])
        if not line_ids:
            raise ValueError("line_ids requerido")

        excluded = BankStatementLine.objects.filter(
            id__in=line_ids, reconciliation_status="EXCLUDED"
        )
        if not excluded.exists():
            raise ValueError("Ninguna línea excluida en la selección")
        if excluded.filter(statement__status="CONFIRMED").exists():
            raise ValueError("No se pueden incluir movimientos de una cartola confirmada")

        return excluded.update(
            reconciliation_status="UNRECONCILED",
            exclusion_reason=None,
            exclusion_notes=None,
        )

    @staticmethod
    def bulk_exclude_from_request(request) -> int:
        """
        Exclude multiple lines from reconciliation, processing the request payload.
        """
        from .models import BankStatementLine

        line_ids = request.data.get("line_ids", [])
        exclusion_reason = request.data.get("exclusion_reason")
        exclusion_notes = request.data.get("exclusion_notes", "")

        if not line_ids:
            raise ValueError("line_ids requerido")

        # Check if statement is confirmed
        lines = BankStatementLine.objects.filter(id__in=line_ids).select_related("statement")
        if any(line.statement.status == "CONFIRMED" for line in lines):
            raise ValueError("No se pueden excluir movimientos de una cartola confirmada")

        # Update state
        return BankStatementLine.objects.filter(id__in=line_ids).update(
            reconciliation_status="EXCLUDED",
            exclusion_reason=exclusion_reason,
            exclusion_notes=exclusion_notes,
        )
