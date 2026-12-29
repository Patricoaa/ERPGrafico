"""
check_service.py — Lógica de negocio para cheques (recibidos + propios girados).

Flujo recibido (direction=RECEIVED):
  receive()  → Check IN_PORTFOLIO + TreasuryMovement INBOUND a la cuenta puente.
  deposit()  → TreasuryMovement TRANSFER puente→banco; DEPOSITED.
  clear()    → CLEARED (cobrado definitivamente).
  bounce()   → Revierte movimientos (reversa contable); BOUNCED.
  void()     → VOIDED (solo desde IN_PORTFOLIO).

Flujo propio (direction=ISSUED):
  issue()    → Check ISSUED + OUTBOUND desde pasivo "Cheques Girados" salda proveedor.
  clear() / mark_cashed() → TRANSFER banco → pasivo "Cheques Girados"; CLEARED.
  void()     → Revierte el issue; VOIDED.

Nota histórica: el endoso de cheques recibidos (`endorse()` → estado
`ENDORSED`) se removió en ADR-0039. El dominio de cheques girados
(ADR-0035) se mantiene íntegro.

Democión de factura/SO: bounce() y void() invocan
`_recompute_invoice_status()` para recalcular el estado de pago del
documento vinculado con matemática firmada y demoverlo a no-pagado si
corresponde (ADR-0040). La lógica vive aquí (no en
`TreasuryService.update_related_document_status`) para preservar el
comportamiento de pagos no-cheque.

Reutiliza TreasuryService.create_movement para todos los movimientos de tesorería,
garantizando que se genere el asiento contable correcto sin código duplicado.
"""

from __future__ import annotations

from decimal import Decimal
from typing import TYPE_CHECKING

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _t

from core.services.document import lock_document

from .models import Check, Checkbook, TreasuryAccount, TreasuryMovement

if TYPE_CHECKING:
    from django.contrib.auth.models import AbstractUser


# Transiciones de estado permitidas.
# (Sin ENDORSED desde ADR-0039; IN_PORTFOLIO ya no transiciona a ENDORSED.)
_VALID_TRANSITIONS: dict[str, set[str]] = {
    Check.Status.IN_PORTFOLIO: {Check.Status.DEPOSITED, Check.Status.VOIDED},
    Check.Status.DEPOSITED: {Check.Status.CLEARED, Check.Status.BOUNCED},
    Check.Status.CLEARED: set(),
    Check.Status.BOUNCED: set(),
    Check.Status.VOIDED: set(),
    Check.Status.ISSUED: {Check.Status.CLEARED, Check.Status.VOIDED},
}


class CheckService:
    """Operaciones sobre cheques recibidos."""

    # ── Recepción ─────────────────────────────────────────────────────────

    @staticmethod
    @transaction.atomic
    def receive(
        *,
        bank_id: int,
        check_number: str,
        amount: Decimal,
        issue_date,
        due_date,
        counterparty_id: int | None = None,
        drawer_name: str = "",
        notes: str = "",
        invoice_id: int | None = None,
        sale_order_id: int | None = None,
        created_by: "AbstractUser | None" = None,
        portfolio_account: "TreasuryAccount | None" = None,
    ) -> Check:
        """
        Registra un cheque recibido y genera el movimiento INBOUND a la
        cuenta puente "Cheques en Cartera".

        portfolio_account: si se omite, se resuelve desde AccountingSettings.
        """
        portfolio_account = portfolio_account or CheckService._get_portfolio_account()

        if due_date < issue_date:
            raise ValidationError(
                _t("La fecha de vencimiento no puede ser anterior a la fecha de emisión.")
            )

        if Check.objects.filter(
            bank_id=bank_id, check_number=check_number, direction=Check.Direction.RECEIVED
        ).exists():
            raise ValidationError(_t(f"El cheque {check_number} ya existe para este banco."))

        from .services import TreasuryService

        movement = TreasuryService.create_movement(
            amount=amount,
            movement_type=TreasuryMovement.Type.INBOUND,
            payment_method=TreasuryMovement.Method.CHECK,
            to_account=portfolio_account,
            date=issue_date,
            created_by=created_by,
            notes=f"Cheque {check_number} recibido",
            invoice=_obj_or_none("billing.Invoice", invoice_id),
            sale_order=_obj_or_none("sales.SaleOrder", sale_order_id),
            partner=_obj_or_none("contacts.Contact", counterparty_id),
        )

        check = Check.objects.create(
            direction=Check.Direction.RECEIVED,
            status=Check.Status.IN_PORTFOLIO,
            bank_id=bank_id,
            check_number=check_number,
            amount=amount,
            issue_date=issue_date,
            due_date=due_date,
            counterparty_id=counterparty_id,
            drawer_name=drawer_name,
            portfolio_account=portfolio_account,
            receipt_movement=movement,
            invoice_id=invoice_id,
            sale_order_id=sale_order_id,
            notes=notes,
            created_by=created_by,
        )
        return check

    # ── Depósito ──────────────────────────────────────────────────────────

    @staticmethod
    @transaction.atomic
    def deposit(
        check: Check,
        deposit_account,
        *,
        date=None,
        created_by: "AbstractUser | None" = None,
    ) -> Check:
        """Transfiere el cheque de cartera al banco; pasa a DEPOSITED.

        `deposit_account` acepta una instancia de `TreasuryAccount` o su PK.
        """
        CheckService._assert_transition(check, Check.Status.DEPOSITED)

        if isinstance(deposit_account, TreasuryAccount):
            deposit_account_obj = deposit_account
        else:
            deposit_account_obj = TreasuryAccount.objects.get(pk=deposit_account)
        from .services import TreasuryService

        movement = TreasuryService.create_movement(
            amount=check.amount,
            movement_type=TreasuryMovement.Type.TRANSFER,
            payment_method=TreasuryMovement.Method.OTHER,
            from_account=check.portfolio_account,
            to_account=deposit_account_obj,
            date=date or timezone.localdate(),
            created_by=created_by,
            notes=f"Depósito {check.display_id}",
        )

        check.status = Check.Status.DEPOSITED
        check.deposit_account = deposit_account_obj
        check.settlement_movement = movement
        check.deposited_at = timezone.now()
        check.save()
        return check

    # ── Cobro definitivo ─────────────────────────────────────────────────

    @staticmethod
    @transaction.atomic
    def clear(check: Check, *, created_by: "AbstractUser | None" = None) -> Check:
        """
        Marca el cheque como cobrado definitivamente (CLEARED).

        En uno recibido el dinero ya entró al banco con el depósito; en uno propio sale
        ahora, así que su cobro registra el movimiento (#978).
        """
        if check.direction == Check.Direction.ISSUED:
            return CheckService.mark_cashed(check, created_by=created_by)
        CheckService._assert_transition(check, Check.Status.CLEARED)
        check.status = Check.Status.CLEARED
        check.cleared_at = timezone.now()
        check.save()
        return check

    # ── Protesto ──────────────────────────────────────────────────────────

    @staticmethod
    @transaction.atomic
    def bounce(
        check: Check,
        *,
        notes: str = "",
        created_by: "AbstractUser | None" = None,
    ) -> Check:
        """
        Protesta el cheque: genera movimientos de reversa y reinstala el
        documento original como no pagado.
        """
        CheckService._assert_transition(check, Check.Status.BOUNCED)

        from .services import TreasuryService

        # 1) Reversa del depósito (banco → cartera)
        if check.settlement_movement:
            TreasuryService.create_movement(
                amount=check.amount,
                movement_type=TreasuryMovement.Type.TRANSFER,
                payment_method=TreasuryMovement.Method.OTHER,
                from_account=check.deposit_account,
                to_account=check.portfolio_account,
                date=timezone.localdate(),
                created_by=created_by,
                notes=f"Reversa depósito {check.display_id} (protesto)",
            )

        # 2) Reversa de la recepción (cartera → externo): OUTBOUND
        if check.receipt_movement:
            TreasuryService.create_movement(
                amount=check.amount,
                movement_type=TreasuryMovement.Type.OUTBOUND,
                payment_method=TreasuryMovement.Method.OTHER,
                from_account=check.portfolio_account,
                date=timezone.localdate(),
                created_by=created_by,
                invoice=_obj_or_none("billing.Invoice", check.invoice_id),
                sale_order=_obj_or_none("sales.SaleOrder", check.sale_order_id),
                partner=check.counterparty,
                notes=f"Reversa recepción {check.display_id} (protesto)",
            )

        check.status = Check.Status.BOUNCED
        check.bounced_at = timezone.now()
        if notes:
            check.notes = (check.notes + "\n" + notes).strip()
        check.save()
        CheckService._recompute_invoice_status(check)
        return check

    # ── Anulación ─────────────────────────────────────────────────────────

    @staticmethod
    @transaction.atomic
    def void(check: Check, *, notes: str = "") -> Check:
        """Anula el cheque (solo desde IN_PORTFOLIO o ISSUED). Genera reversa."""
        CheckService._assert_transition(check, Check.Status.VOIDED)

        from .services import TreasuryService

        if check.direction == Check.Direction.RECEIVED and check.receipt_movement:
            # Reversa de recepción (cartera → externo): OUTBOUND
            TreasuryService.create_movement(
                amount=check.amount,
                movement_type=TreasuryMovement.Type.OUTBOUND,
                payment_method=TreasuryMovement.Method.OTHER,
                from_account=check.portfolio_account,
                date=timezone.localdate(),
                invoice=_obj_or_none("billing.Invoice", check.invoice_id),
                sale_order=_obj_or_none("sales.SaleOrder", check.sale_order_id),
                partner=check.counterparty,
                notes=f"Anulación {check.display_id}",
            )
        elif check.direction == Check.Direction.ISSUED and check.issued_check_account:
            # Reversa de emisión: INBOUND pasivo "Cheques Girados" → cancela el débito.
            TreasuryService.create_movement(
                amount=check.amount,
                movement_type=TreasuryMovement.Type.INBOUND,
                payment_method=TreasuryMovement.Method.OTHER,
                to_account=check.issued_check_account,
                date=timezone.localdate(),
                partner=check.counterparty,
                **_issued_documents(check),
                notes=f"Reversa emisión {check.display_id} (anulación)",
            )

        check.status = Check.Status.VOIDED
        if notes:
            check.notes = (check.notes + "\n" + notes).strip()
        check.save()
        CheckService._recompute_invoice_status(check)
        return check

    @staticmethod
    @transaction.atomic
    def void_and_return_movement(
        check: Check,
        *,
        notes: str = "",
    ) -> TreasuryMovement:
        """
        Like void() but returns the reversal TreasuryMovement instead of the Check.
        The reversal movement is created with is_pending_registration=True so the
        caller can create its own JournalEntry (used by payment-return flows that
        need a custom JE structure).
        """
        CheckService._assert_transition(check, Check.Status.VOIDED)
        from .services import TreasuryService

        if check.direction == Check.Direction.RECEIVED and check.receipt_movement:
            movement = TreasuryService.create_movement(
                amount=check.amount,
                movement_type=TreasuryMovement.Type.OUTBOUND,
                payment_method=TreasuryMovement.Method.OTHER,
                from_account=check.portfolio_account,
                date=timezone.localdate(),
                invoice=_obj_or_none("billing.Invoice", check.invoice_id),
                sale_order=_obj_or_none("sales.SaleOrder", check.sale_order_id),
                partner=check.counterparty,
                notes=f"Anulación {check.display_id}",
                is_pending_registration=True,
            )
        elif check.direction == Check.Direction.ISSUED and check.issued_check_account:
            movement = TreasuryService.create_movement(
                amount=check.amount,
                movement_type=TreasuryMovement.Type.INBOUND,
                payment_method=TreasuryMovement.Method.OTHER,
                to_account=check.issued_check_account,
                date=timezone.localdate(),
                partner=check.counterparty,
                **_issued_documents(check),
                notes=f"Reversa emisión {check.display_id} (anulación)",
                is_pending_registration=True,
            )
        else:
            raise ValidationError("No se puede anular el cheque: no tiene movimiento asociado.")

        check.status = Check.Status.VOIDED
        if notes:
            check.notes = (check.notes + "\n" + notes).strip()
        check.save()
        CheckService._recompute_invoice_status(check)
        return movement

    # ── Cheques propios girados (direction=ISSUED) ───────────────────────

    @staticmethod
    @transaction.atomic
    def issue(
        *,
        bank_id: int,
        check_number: str | None = None,
        amount: Decimal,
        issue_date,
        due_date,
        counterparty_id: int | None = None,
        drawer_name: str = "",
        payment_account: "TreasuryAccount | None" = None,
        issued_check_account: "TreasuryAccount | None" = None,
        checkbook: "Checkbook | None" = None,
        notes: str = "",
        invoice_id: int | None = None,
        sale_order_id: int | None = None,
        purchase_order_id: int | None = None,
        created_by: "AbstractUser | None" = None,
    ) -> Check:
        """
        Emite un cheque propio para pagar a un proveedor.

        El OUTBOUND no toca el banco directamente: acredita la cuenta
        puente LIABILITY "Cheques Girados por Pagar" y salda al proveedor.
        Cuando el proveedor cobre (mark_cashed), la TRANSFER banco→pasivo
        cierra el ciclo.

        Si se proporciona checkbook, toma el siguiente folio automáticamente
        si check_number es None. Valida unicidad por banco.
        """
        if payment_account is None:
            raise ValidationError(
                _t("Para cheques propios, payment_account (banco) es obligatorio.")
            )
        if issued_check_account is None:
            issued_check_account = CheckService.ensure_issued_checks_account()

        if due_date < issue_date:
            raise ValidationError(
                _t("La fecha de vencimiento no puede ser anterior a la fecha de emisión.")
            )

        # Folio: automático desde chequera o manual
        if checkbook is not None and check_number is None:
            if checkbook.is_exhausted():
                raise ValidationError(_t(f"La chequera {checkbook} no tiene folios disponibles."))
            check_number = str(checkbook.next_folio)
            checkbook.next_folio += 1
            if checkbook.is_exhausted():
                checkbook.status = Checkbook.Status.EXHAUSTED
            checkbook.save(update_fields=["next_folio", "status"])
        elif check_number is None:
            raise ValidationError(_t("check_number es obligatorio si no se proporciona checkbook."))

        # Validar que el número no exista para este banco
        if Check.objects.filter(bank_id=bank_id, check_number=check_number).exists():
            raise ValidationError(_t(f"El cheque {check_number} ya existe para este banco."))

        from .services import TreasuryService

        movement = TreasuryService.create_movement(
            amount=amount,
            movement_type=TreasuryMovement.Type.OUTBOUND,
            payment_method=TreasuryMovement.Method.OTHER,
            from_account=issued_check_account,
            date=issue_date,
            created_by=created_by,
            partner=_obj_or_none("contacts.Contact", counterparty_id),
            notes=f"Cheque propio {check_number} girado",
            invoice=_obj_or_none("billing.Invoice", invoice_id),
            sale_order=_obj_or_none("sales.SaleOrder", sale_order_id),
            purchase_order=_obj_or_none("purchasing.PurchaseOrder", purchase_order_id),
        )

        check = Check.objects.create(
            direction=Check.Direction.ISSUED,
            status=Check.Status.ISSUED,
            bank_id=bank_id,
            check_number=check_number,
            amount=amount,
            issue_date=issue_date,
            due_date=due_date,
            counterparty_id=counterparty_id,
            drawer_name=drawer_name,
            portfolio_account=issued_check_account,
            payment_account=payment_account,
            issued_check_account=issued_check_account,
            checkbook=checkbook,
            receipt_movement=movement,
            invoice_id=invoice_id,
            sale_order_id=sale_order_id,
            notes=notes,
            created_by=created_by,
        )
        return check

    @staticmethod
    @transaction.atomic
    def mark_cashed(
        check: Check,
        *,
        date=None,
        created_by: "AbstractUser | None" = None,
    ) -> Check:
        """
        Marca un cheque propio como cobrado por el proveedor.

        TRANSFER banco → pasivo "Cheques Girados": acredita el banco y
        debita el pasivo. El ciclo queda cerrado.
        """
        lock_document(check)
        if check.direction != Check.Direction.ISSUED:
            raise ValidationError(
                _t("mark_cashed solo aplica a cheques propios (direction=ISSUED).")
            )
        CheckService._assert_transition(check, Check.Status.CLEARED)

        from .services import TreasuryService

        if not check.payment_account or not check.issued_check_account:
            raise ValidationError(
                _t("El cheque no tiene cuenta de banco o de cheques girados: no se puede cobrar.")
            )

        check.settlement_movement = TreasuryService.create_movement(
            amount=check.amount,
            movement_type=TreasuryMovement.Type.TRANSFER,
            payment_method=TreasuryMovement.Method.OTHER,
            from_account=check.payment_account,
            to_account=check.issued_check_account,
            date=date or timezone.localdate(),
            created_by=created_by,
            partner=check.counterparty,
            notes=f"Cobro cheque propio {check.display_id}",
        )
        check.status = Check.Status.CLEARED
        check.cleared_at = timezone.now()
        check.save()
        return check

    # ── Reportería ────────────────────────────────────────────────────────

    @staticmethod
    def get_portfolio_summary(bank_id=None) -> dict:
        """Cheques IN_PORTFOLIO: total y lista ordenada por vencimiento."""
        from django.db.models import Sum

        filters = {
            "direction": Check.Direction.RECEIVED,
            "status": Check.Status.IN_PORTFOLIO,
        }
        if bank_id is not None:
            filters["bank_id"] = bank_id
        qs = Check.objects.filter(
            **filters,
        ).select_related("bank", "counterparty", "portfolio_account", "sale_order")
        total = qs.aggregate(total=Sum("amount"))["total"] or Decimal("0")
        return {"checks": list(qs), "total": total}

    @staticmethod
    def get_in_transit_summary(bank_id=None) -> dict:
        """Cheques DEPOSITED pendientes de confirmación bancaria."""
        from django.db.models import Sum

        filters = {
            "direction": Check.Direction.RECEIVED,
            "status": Check.Status.DEPOSITED,
        }
        if bank_id is not None:
            filters["bank_id"] = bank_id
        qs = Check.objects.filter(
            **filters,
        ).select_related("bank", "counterparty", "deposit_account", "sale_order")
        total = qs.aggregate(total=Sum("amount"))["total"] or Decimal("0")
        return {"checks": list(qs), "total": total}

    # ── Helpers privados ─────────────────────────────────────────────────

    @staticmethod
    def ensure_portfolio_account(account=None) -> TreasuryAccount:
        """
        Garantiza que exista la TreasuryAccount puente 'Cheques en Cartera'
        vinculada a la cuenta contable configurada en AccountingSettings.

        Idempotente: si ya existe, la retorna sin tocar nada; si la cuenta
        contable cambió, actualiza el vínculo (cambio raro pero soportado).

        account: opcional accounting.Account; si se omite, se lee de
                 AccountingSettings.check_portfolio_account.

        Llamado tanto desde CheckService.receive (lazy) como desde el signal
        post_save de AccountingSettings (proactivo, ver treasury/signals.py).
        """
        from accounting.models import AccountingSettings

        if account is None:
            s = AccountingSettings.get_solo()
            if not s or not s.check_portfolio_account_id:
                raise ValidationError(
                    _t(
                        "No hay cuenta 'Cheques en Cartera' configurada. "
                        "Configúrela en Ajustes Contables antes de registrar cheques."
                    )
                )
            account = s.check_portfolio_account

        portfolio, created = TreasuryAccount.objects.get_or_create(
            account_type=TreasuryAccount.Type.CHECK_PORTFOLIO,
            defaults={
                "name": "Cheques en Cartera",
                "account": account,
                "currency": "CLP",
            },
        )
        # Si ya existe pero la cuenta contable cambió, re-vincular.
        if not created and portfolio.account_id != account.id:
            portfolio.account = account
            portfolio.save(update_fields=["account"])

        CheckService._ensure_check_portfolio_payment_method(portfolio)
        return portfolio

    @staticmethod
    def _ensure_check_portfolio_payment_method(portfolio: TreasuryAccount):
        """
        Garantiza que exista un PaymentMethod CHECK vinculado a la cuenta puente
        CHECK_PORTFOLIO con allow_for_sales=True.

        Idempotente: get_or_create por (method_type, treasury_account).
        """
        from .models import PaymentMethod

        PaymentMethod.objects.get_or_create(
            method_type=PaymentMethod.Type.CHECK,
            treasury_account=portfolio,
            defaults={
                "name": "Cheque en Cartera",
                "allow_for_sales": True,
                "allow_for_purchases": False,
                "is_active": True,
            },
        )

    @staticmethod
    def ensure_issued_checks_account() -> TreasuryAccount:
        """
        Garantiza que exista la TreasuryAccount puente 'Cheques Girados por Pagar'
        vinculada a una cuenta contable LIABILITY.

        Idempotente: si ya existe, la retorna; si no, la crea con AccountingSettings.
        """
        from accounting.models import AccountingSettings

        s = AccountingSettings.get_solo()
        account = None
        if s and s.issued_checks_account_id:
            account = s.issued_checks_account

        if account is None:
            # Fallback: buscar una existente o crear una cuenta contable básica.
            existing = TreasuryAccount.objects.filter(
                account_type=TreasuryAccount.Type.ISSUED_CHECKS,
            ).first()
            if existing:
                return existing

            from accounting.models import Account, AccountType

            account, _ = Account.objects.get_or_create(
                code="2.1.05.001",
                defaults={
                    "name": "Cheques Girados por Pagar",
                    "account_type": AccountType.LIABILITY,
                },
            )

        ta, created = TreasuryAccount.objects.get_or_create(
            account_type=TreasuryAccount.Type.ISSUED_CHECKS,
            defaults={
                "name": "Cheques Girados por Pagar",
                "account": account,
                "currency": "CLP",
            },
        )
        if not created and ta.account_id != account.id:
            ta.account = account
            ta.save(update_fields=["account"])
        return ta

    @staticmethod
    def _get_portfolio_account() -> TreasuryAccount:
        """Alias interno legado — preferir ensure_portfolio_account()."""
        return CheckService.ensure_portfolio_account()

    @staticmethod
    def _assert_transition(check: Check, target: str) -> None:
        allowed = _VALID_TRANSITIONS.get(check.status, set())
        if target not in allowed:
            raise ValidationError(
                _t("No se puede pasar de '%(from)s' a '%(to)s'.")
                % {
                    "from": check.get_status_display(),
                    "to": dict(Check.Status.choices)[target],
                }
            )

    @staticmethod
    def _recompute_invoice_status(check: "Check") -> None:
        """
        Antes demovía factura/OV de PAID a POSTED/CONFIRMED al protestar o anular un cheque
        (ADR-0040). Desde ADR-0084 el pago no escribe el estado del documento: el eje de pago
        (`payment_status`) se deriva del saldo y se corrige solo. Se conserva como no-op para
        no tocar a los llamadores (bounce/void).
        """
        return None


def _issued_documents(check: Check) -> dict:
    """Documentos que saldó el cheque propio: su reversa debe reabrirlos."""
    movement = check.receipt_movement
    if movement is None:
        return {}
    return {
        "invoice": movement.invoice,
        "sale_order": movement.sale_order,
        "purchase_order": movement.purchase_order,
    }


def _obj_or_none(model_label: str, pk: int | None):
    """Carga un objeto por PK o retorna None. Evita imports circulares."""
    if pk is None:
        return None
    from django.apps import apps

    Model = apps.get_model(model_label)
    try:
        return Model.objects.get(pk=pk)
    except Model.DoesNotExist:
        return None
