"""
PartnerService: Centralized service layer for all partner/shareholder operations.

Handles:
- Capital contributions (cash and inventory)
- Provisional withdrawals (advances against future profits)
- Equity subscription vs payment separation
- Equity stake snapshot management
- Balance calculations and validations
"""

from decimal import Decimal, InvalidOperation

from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from accounting.glosa_builder import GlosaBuilder, Roles
from accounting.models import (
    AccountingSettings,
    JournalEntry,
    JournalItem,
)
from accounting.services import JournalEntryService
from contacts.models import Contact
from contacts.partner_models import (
    PartnerEquityStake,
    PartnerTransaction,
)


class PartnerService:
    """
    Centralized service for managing partner/shareholder operations.
    All operations create atomic transactions with proper accounting entries.
    """

    @staticmethod
    @transaction.atomic
    def handle_equity_movement_from_payload(payload: dict, user) -> "PartnerTransaction":
        from decimal import Decimal

        from django.core.exceptions import ValidationError
        from django.utils import timezone

        from contacts.models import Contact

        contact_id = payload.get("contact_id")
        amount = Decimal(str(payload.get("amount", "0")))
        move_type = payload.get("type")  # 'SUBSCRIPTION' or 'REDUCTION'
        date = payload.get("date", timezone.localdate())
        description = payload.get("description", "")

        if amount <= 0:
            raise ValidationError("El monto debe ser mayor a cero.")

        try:
            contact = Contact.objects.get(id=contact_id)
        except Contact.DoesNotExist as err:
            raise ValidationError("Socio no encontrado.") from err

        # Ensure partner setup via service (promoción automática si no es socio aún)
        PartnerService.ensure_partner_setup(contact=contact, as_of_date=date)

        if move_type == "SUBSCRIPTION":
            return PartnerService.record_equity_subscription(
                partner=contact,
                amount=amount,
                date=date,
                description=description,
                created_by=user,
            )
        elif move_type == "REDUCTION":
            return PartnerService.record_equity_reduction(
                partner=contact,
                amount=amount,
                date=date,
                description=description,
                created_by=user,
            )
        else:
            raise ValidationError("Tipo de movimiento inválido. Use 'SUBSCRIPTION' o 'REDUCTION'.")

    @staticmethod
    @transaction.atomic
    def mass_mobilize_retained_earnings_from_payload(payload: dict, user) -> int:
        from decimal import Decimal

        from django.core.exceptions import ValidationError

        from contacts.models import Contact

        data_date = payload.get("date")
        description = payload.get("description", "Movilización masiva de utilidades")
        mobilizations = payload.get("mobilizations", [])

        if not data_date:
            raise ValidationError("La fecha (date) es obligatoria.")

        if not mobilizations or not isinstance(mobilizations, list):
            raise ValidationError("Debe proporcionar una lista 'mobilizations'.")

        success_count = 0

        for mob_data in mobilizations:
            partner_id = mob_data.get("partner_id")
            dividend_amount = Decimal(str(mob_data.get("dividend_amount", 0)))
            reinvest_amount = Decimal(str(mob_data.get("reinvest_amount", 0)))

            if not partner_id:
                raise ValidationError("Falta partner_id en los datos de movilización.")

            try:
                partner = Contact.objects.get(id=partner_id, is_partner=True)
            except Contact.DoesNotExist as err:
                raise ValidationError(
                    f"Socio con ID {partner_id} no encontrado o no es socio."
                ) from err

            if dividend_amount == 0 and reinvest_amount == 0:
                continue

            PartnerService.mobilize_retained_earnings(
                partner=partner,
                amount_dividend=dividend_amount,
                amount_reinvest=reinvest_amount,
                date=data_date,
                description=description,
                created_by=user,
            )
            success_count += 1

        return success_count

    @staticmethod
    @transaction.atomic
    def ensure_partner_setup(*, contact: Contact, as_of_date=None) -> Contact:
        """
        Promueve automáticamente un Contact a socio si aún no lo es.

        Consolida el bloque ``if not contact.is_partner: ... contact.save()`` que
        estaba incrustado en ``ContactViewSet.equity_subscription``.

        Args:
            contact: Contacto a promover.
            as_of_date: Fecha de inicio como socio. Si es None, se usa hoy.

        Returns:
            La instancia ``Contact`` (modificada si se promovió, sin cambios si ya era socio).
        """
        if contact.is_partner:
            return contact

        contact.is_partner = True
        if not contact.partner_since:
            if as_of_date:
                from datetime import datetime

                try:
                    contact.partner_since = (
                        datetime.strptime(str(as_of_date), "%Y-%m-%d").date()
                        if isinstance(as_of_date, str)
                        else as_of_date
                    )
                except (ValueError, TypeError):
                    contact.partner_since = timezone.localdate()
            else:
                contact.partner_since = timezone.localdate()

        contact.save(update_fields=["is_partner", "partner_since"])
        return contact

    # ──────────────────────────────────────────────────────────────
    # CAPITAL CONTRIBUTIONS
    # ──────────────────────────────────────────────────────────────

    @staticmethod
    @transaction.atomic
    def record_capital_contribution(
        partner: Contact,
        amount: Decimal,
        date,
        description: str = "",
        treasury_account_id=None,
        created_by=None,
    ) -> PartnerTransaction:
        """
        Records a capital contribution (cash) from a partner.

        Accounting:
            Dr: Caja/Banco (Asset)
            Cr: Aportes de Capital → Socio X (Equity)

        Returns the created PartnerTransaction.
        """
        PartnerService._validate_partner(partner)
        PartnerService._validate_amount(amount)
        settings = PartnerService._get_settings()
        receivable_account = PartnerService._resolve_partner_receivable_account(partner)

        # Resolve accounts
        treasury_account = None
        cash_account = None
        if treasury_account_id:
            from treasury.models import TreasuryAccount

            treasury_account = TreasuryAccount.objects.get(id=treasury_account_id)
            cash_account = treasury_account.account
        else:
            cash_account = settings.default_receivable_account  # Fallback

        # Check pending capital (Asset balance)
        pending_capital = partner.partner_pending_capital

        # Smart Routing for Contribution
        amount_to_receivable = min(amount, pending_capital) if pending_capital > 0 else Decimal("0")
        amount_to_equity_surplus = amount - amount_to_receivable

        # 1. Journal Entry
        entry = JournalEntry.objects.create(
            description=GlosaBuilder.build(
                GlosaBuilder.APORTE_CAPITAL,
                partner.display_id,
                partner.name,
                amount,
                extra=[description] if description else None,
            ),
            date=date,
        )

        # Dr: Cash
        JournalItem.objects.create(
            entry=entry,
            account=cash_account,
            label=GlosaBuilder.item(Roles.CAPITAL_SOCIAL, partner.name, partner.display_id),
            debit=amount,
            credit=0,
        )

        # Cr: Receivable (Smart Routing)
        if amount_to_receivable > 0:
            JournalItem.objects.create(
                entry=entry,
                account=receivable_account,
                partner=partner,
                label=GlosaBuilder.item(Roles.CAPITAL_COBRAR, partner.name, partner.display_id),
                debit=0,
                credit=amount_to_receivable,
            )

        # Cr: Equity (Excess or direct contribution)
        if amount_to_equity_surplus > 0:
            contribution_account = PartnerService._resolve_partner_contribution_account(partner)

            JournalItem.objects.create(
                entry=entry,
                account=contribution_account,
                partner=partner,
                label=GlosaBuilder.item(Roles.CAPITAL_EXCEDENTE, partner.name, partner.display_id)
                if amount_to_receivable > 0
                else GlosaBuilder.item(Roles.CAPITAL_SOCIAL, partner.name, partner.display_id),
                debit=0,
                credit=amount_to_equity_surplus,
            )
        JournalEntryService.post_entry(entry)

        # 2. Treasury Movement (if treasury account provided)
        movement = None
        if treasury_account:
            from treasury.models import TreasuryMovement

            movement = TreasuryMovement.objects.create(
                movement_type="INBOUND",
                payment_method="TRANSFER",
                amount=amount,
                to_account=treasury_account,
                contact=partner,
                date=date,
                notes=description,
                journal_entry=entry,
                justify_reason=TreasuryMovement.JustifyReason.CAPITAL_CONTRIBUTION,
                is_pending_registration=False,
                created_by=created_by,
            )

        # 3. Partner Transaction
        ptx = PartnerTransaction.objects.create(
            partner=partner,
            transaction_type=PartnerTransaction.Type.CAPITAL_CONTRIBUTION_CASH,
            amount=amount,
            date=date,
            description=description,
            journal_entry=entry,
            treasury_movement=movement,
            created_by=created_by,
        )

        # Link source document back to entry
        entry.source_content_type = ContentType.objects.get_for_model(PartnerTransaction)
        entry.source_object_id = ptx.id
        entry.save(update_fields=["source_content_type", "source_object_id"])

        return ptx

    # ──────────────────────────────────────────────────────────────
    # PROVISIONAL WITHDRAWALS
    # ──────────────────────────────────────────────────────────────

    # ──────────────────────────────────────────────────────────────
    # DIVIDEND PAYMENTS
    # ──────────────────────────────────────────────────────────────

    @staticmethod
    @transaction.atomic
    def record_provisional_withdrawal(
        partner: Contact,
        amount: Decimal,
        date,
        description: str = "",
        treasury_account_id=None,
        created_by=None,
    ) -> PartnerTransaction:
        """
        Records a provisional withdrawal (advance).
        Redirects to the specialized payment logic but with 'Withdrawal' context.
        """
        return PartnerService.record_dividend_payment(
            partner=partner,
            amount=amount,
            date=date,
            description=description or "Retiro Provisorio",
            treasury_account_id=treasury_account_id,
            created_by=created_by,
            is_withdrawal=True,
        )

    @staticmethod
    @transaction.atomic
    def record_dividend_payment(
        partner: Contact,
        amount: Decimal,
        date,
        description: str = "",
        treasury_account_id=None,
        created_by=None,
        is_withdrawal: bool = False,
    ) -> PartnerTransaction:
        """
        Records an individual dividend payment.

        If amount exceeds the current dividend balance, the excess is treated
        as a provisional withdrawal (advance).
        """
        PartnerService._validate_partner(partner)
        PartnerService._validate_amount(amount)
        from tax.services import validate_period_open

        validate_period_open(date, action="registrar el pago")
        settings = PartnerService._get_settings()

        dividend_balance = partner.partner_dividends_payable_balance

        # Resolve accounts
        withdrawal_account = settings.partner_provisional_withdrawal_account
        dividends_payable_account = settings.partner_dividends_payable_account

        if amount > dividend_balance and not withdrawal_account:
            raise ValidationError(
                f"El monto excede el saldo de dividendos (${dividend_balance:,.0f}) y el socio "
                "no tiene cuenta de retiros provisorios para el excedente."
            )

        dividends_payable_account = PartnerService._resolve_partner_dividends_account(partner)
        if withdrawal_account:
            withdrawal_account = PartnerService._resolve_partner_withdrawal_account(partner)

        treasury_account = None
        cash_account = None
        is_bank = False
        if treasury_account_id:
            from treasury.models import TreasuryAccount

            treasury_account = TreasuryAccount.objects.select_for_update().get(
                id=treasury_account_id
            )
            PartnerService._assert_sufficient_funds(treasury_account, amount)
            cash_account = treasury_account.account
            is_bank = treasury_account.account_type != TreasuryAccount.Type.CASH
        else:
            cash_account = settings.default_receivable_account

        # Smart Routing
        amount_to_dividends = min(amount, dividend_balance)
        amount_to_provisional = amount - amount_to_dividends

        # 1. Journal Entry
        entry = JournalEntry.objects.create(
            description=GlosaBuilder.build(
                GlosaBuilder.PAGO_DIVIDENDOS, partner.display_id, partner.name, amount
            ),
            date=date,
        )

        # Debits
        if amount_to_dividends > 0:
            JournalItem.objects.create(
                entry=entry,
                account=dividends_payable_account,
                partner=partner,
                label=GlosaBuilder.item(Roles.DIVIDENDO_PAGAR, partner.name, partner.display_id),
                debit=amount_to_dividends,
                credit=0,
            )
        if amount_to_provisional > 0:
            JournalItem.objects.create(
                entry=entry,
                account=withdrawal_account,
                partner=partner,
                label=GlosaBuilder.item(Roles.RETIRO_PROVISORIO, partner.name, partner.display_id),
                debit=amount_to_provisional,
                credit=0,
            )

        # Credit (Bank/Cash)
        JournalItem.objects.create(
            entry=entry,
            account=cash_account,
            label=GlosaBuilder.item(
                Roles.BANCO if is_bank else Roles.EFECTIVO, partner.name, partner.display_id
            ),
            debit=0,
            credit=amount,
        )
        JournalEntryService.post_entry(entry)

        # 2. Treasury Movement
        movement = None
        if treasury_account:
            from treasury.models import TreasuryMovement

            movement = TreasuryMovement.objects.create(
                movement_type="OUTBOUND",
                payment_method="TRANSFER",
                amount=amount,
                from_account=treasury_account,
                contact=partner,
                date=date,
                notes=description,
                journal_entry=entry,
                justify_reason=TreasuryMovement.JustifyReason.PARTNER_WITHDRAWAL,
                is_pending_registration=False,
                created_by=created_by,
            )

        # 3. Partner Transactions
        primary_ptx = None
        if amount_to_dividends > 0:
            primary_ptx = PartnerTransaction.objects.create(
                partner=partner,
                transaction_type=PartnerTransaction.Type.DIVIDEND_PAYMENT,
                amount=amount_to_dividends,
                date=date,
                description=description or "Pago de Dividendos",
                journal_entry=entry,
                treasury_movement=movement,
                created_by=created_by,
            )

        if amount_to_provisional > 0:
            ptx_prov = PartnerTransaction.objects.create(
                partner=partner,
                transaction_type=PartnerTransaction.Type.PROVISIONAL_WITHDRAWAL,
                amount=amount_to_provisional,
                date=date,
                description=description or f"Retiro Provisorio {partner.name}",
                journal_entry=entry,
                treasury_movement=movement,
                created_by=created_by,
            )
            if not primary_ptx:
                primary_ptx = ptx_prov

        # Link source document back to entry
        if primary_ptx:
            entry.source_content_type = ContentType.objects.get_for_model(PartnerTransaction)
            entry.source_object_id = primary_ptx.id
            entry.save(update_fields=["source_content_type", "source_object_id"])

        return primary_ptx

    # ──────────────────────────────────────────────────────────────
    # EQUITY SUBSCRIPTION (separated from payment)
    # ──────────────────────────────────────────────────────────────

    @staticmethod
    @transaction.atomic
    def record_equity_subscription(
        partner: Contact,
        amount: Decimal,
        date,
        description: str = "",
        created_by=None,
    ) -> PartnerTransaction:
        """
        Records a formal capital subscription (commitment).
        This does NOT mean the capital has been paid in yet.

        Accounting:
            Dr: Cuenta Particular del Socio (receivable from partner, equity)
            Cr: Capital Social (Equity)
        """
        PartnerService._validate_partner(partner)
        PartnerService._validate_amount(amount)
        settings = PartnerService._get_settings()

        if not settings.partner_capital_social_account:
            raise ValidationError("No se ha configurado la cuenta de Capital Social.")

        receivable_account = PartnerService._resolve_partner_receivable_account(partner)
        social_account = PartnerService._resolve_partner_social_account(partner)

        # Journal Entry
        entry = JournalEntry.objects.create(
            description=GlosaBuilder.build(
                GlosaBuilder.SUSCRIPCION_CAPITAL, partner.display_id, partner.name, amount
            ),
            date=date,
        )
        # Dr: Receivable Account (the partner now "owes" this to the company)
        JournalItem.objects.create(
            entry=entry,
            account=receivable_account,
            partner=partner,
            label=GlosaBuilder.item(Roles.CAPITAL_COBRAR, partner.name, partner.display_id),
            debit=amount,
            credit=0,
        )
        # Cr: Capital Social (Equity)
        JournalItem.objects.create(
            entry=entry,
            account=social_account,
            partner=partner,
            label=GlosaBuilder.item(Roles.CAPITAL_SOCIAL, partner.name, partner.display_id),
            debit=0,
            credit=amount,
        )
        JournalEntryService.post_entry(entry)

        # Partner Transaction
        ptx = PartnerTransaction.objects.create(
            partner=partner,
            transaction_type=PartnerTransaction.Type.EQUITY_SUBSCRIPTION,
            amount=amount,
            date=date,
            description=description,
            journal_entry=entry,
            created_by=created_by,
        )

        # Update equity stakes
        PartnerService._recalculate_and_snapshot_stakes(
            date=date,
            source_transaction=ptx,
            created_by=created_by,
        )

        # Link source document back to entry
        entry.source_content_type = ContentType.objects.get_for_model(PartnerTransaction)
        entry.source_object_id = ptx.id
        entry.save(update_fields=["source_content_type", "source_object_id"])

        return ptx

    @staticmethod
    @transaction.atomic
    def record_equity_reduction(
        partner: Contact,
        amount: Decimal,
        date,
        description: str = "",
        created_by=None,
        is_payment: bool = False,
    ) -> PartnerTransaction:
        """
        Records a formal capital reduction.

        Accounting (reverse of subscription):
            Dr: Capital Social (Equity)
            Cr: Cuenta Particular del Socio (Equity)
        """
        PartnerService._validate_partner(partner)
        PartnerService._validate_amount(amount)
        settings = PartnerService._get_settings()

        if amount > partner.partner_total_contributions:
            raise ValidationError(
                f"El monto de reducción (${amount:,.0f}) excede el capital suscrito "
                f"del socio (${partner.partner_total_contributions:,.0f})."
            )

        if not settings.partner_capital_social_account:
            raise ValidationError("No se ha configurado la cuenta de Capital Social.")

        receivable_account = PartnerService._resolve_partner_receivable_account(partner)
        social_account = PartnerService._resolve_partner_social_account(partner)

        entry = JournalEntry.objects.create(
            description=GlosaBuilder.build(
                GlosaBuilder.REDUCCION_CAPITAL, partner.display_id, partner.name, amount
            ),
            date=date,
        )

        # Dr: Capital Social (Equity reduction)
        JournalItem.objects.create(
            entry=entry,
            account=social_account,
            partner=partner,
            label=GlosaBuilder.item(
                Roles.CAPITAL_SOCIAL, f"Reducción {partner.name}", partner.display_id
            ),
            debit=amount,
            credit=0,
        )
        # Cr: Receivable Account (Un-suscribing)
        JournalItem.objects.create(
            entry=entry,
            account=receivable_account,
            partner=partner,
            label=GlosaBuilder.item(
                Roles.CAPITAL_COBRAR,
                f"Pago reducción {partner.name}" if is_payment else f"Reducción {partner.name}",
                partner.display_id,
            ),
            debit=0,
            credit=amount,
        )
        JournalEntryService.post_entry(entry)

        ptx = PartnerTransaction.objects.create(
            partner=partner,
            transaction_type=PartnerTransaction.Type.EQUITY_REDUCTION,
            amount=amount,
            date=date,
            description=description,
            journal_entry=entry,
            created_by=created_by,
        )

        PartnerService._recalculate_and_snapshot_stakes(
            date=date,
            source_transaction=ptx,
            created_by=created_by,
        )

        # Link source document back to entry
        entry.source_content_type = ContentType.objects.get_for_model(PartnerTransaction)
        entry.source_object_id = ptx.id
        entry.save(update_fields=["source_content_type", "source_object_id"])

        return ptx

    # ──────────────────────────────────────────────────────────────
    @staticmethod
    def _parse_amount(raw, default=None) -> Decimal:
        try:
            return Decimal(str(raw if raw not in (None, "") else default))
        except (InvalidOperation, TypeError) as err:
            raise ValidationError("Monto inválido.") from err

    @staticmethod
    @transaction.atomic
    def equity_subscription_response(request) -> dict:
        ptx = PartnerService.handle_equity_movement_from_payload(request.data, request.user)
        return {
            "message": "Movimiento de capital registrado.",
            "journal_entry": ptx.journal_entry.display_id if ptx.journal_entry else None,
        }

    @staticmethod
    @transaction.atomic
    def equity_transfer_response(request) -> dict:
        seller_tx, _buyer_tx = PartnerService.equity_transfer_from_request(request)
        return {
            "message": "Transferencia completada.",
            "journal_entry": seller_tx.journal_entry.display_id
            if seller_tx.journal_entry
            else None,
        }

    @staticmethod
    def equity_transfer_from_request(request) -> tuple:
        from contacts.models import Contact

        from_id = request.data.get("from_contact_id")
        to_id = request.data.get("to_contact_id")
        amount = PartnerService._parse_amount(request.data.get("amount"), "0")
        date = request.data.get("date")
        description = request.data.get("description", "")

        if amount <= 0 or from_id == to_id:
            raise ValidationError("Datos de transferencia inválidos.")

        try:
            seller = Contact.objects.get(id=from_id)
            buyer = Contact.objects.get(id=to_id)
        except Contact.DoesNotExist as err:
            raise ValidationError("Uno o ambos contactos no existen.") from err

        return PartnerService.record_equity_transfer(
            seller=seller,
            buyer=buyer,
            amount=amount,
            date=date,
            description=description,
            created_by=request.user,
        )

    @staticmethod
    def partner_transactions_from_request(request, contact: "Contact"):
        transaction_type = request.data.get("transaction_type")
        amount_str = request.data.get("amount")
        date = request.data.get("date")
        description = request.data.get("description", "")
        treasury_account_id = request.data.get("treasury_account_id")

        if not all([transaction_type, amount_str, date]):
            raise ValidationError("Faltan campos obligatorios (transaction_type, amount, date).")

        amount = PartnerService._parse_amount(amount_str)

        if transaction_type == "CAPITAL_CASH":
            return PartnerService.record_capital_contribution(
                partner=contact,
                amount=amount,
                date=date,
                description=description,
                treasury_account_id=treasury_account_id,
                created_by=request.user,
            )
        elif transaction_type in ["PROV_WITHDRAWAL", "DIVIDEND_PAYMENT"]:
            return PartnerService.record_dividend_payment(
                partner=contact,
                amount=amount,
                date=date,
                description=description,
                treasury_account_id=treasury_account_id,
                created_by=request.user,
                is_withdrawal=(transaction_type == "PROV_WITHDRAWAL"),
            )
        else:
            raise ValidationError(
                f"Tipo de transacción '{transaction_type}' no soportado en este endpoint. "
                "Use los endpoints específicos para suscripción, transferencia, etc."
            )

    @staticmethod
    def register_partner_transaction(request, contact: "Contact") -> dict:
        ptx = PartnerService.partner_transactions_from_request(request, contact)
        return {
            "message": "Transacción registrada.",
            "journal_entry": ptx.journal_entry.display_id if ptx.journal_entry else None,
        }

    @staticmethod
    @transaction.atomic
    def record_goods_movement(partner: Contact, data: dict, user=None) -> dict:
        """Aporte o retiro de un socio en productos con stock (ADR-0266)."""
        from inventory.models import Product, Stock, UoM, Warehouse
        from inventory.services import StockService
        from tax.services import validate_period_open

        PartnerService._validate_partner(partner)
        is_contribution = data["direction"] == "CONTRIBUTION"
        validate_period_open(
            timezone.localdate(),
            action="registrar el aporte" if is_contribution else "registrar el retiro",
        )

        # Bloqueado: el costo promedio y el stock disponible se leen y escriben aquí.
        product = Product.objects.select_for_update().filter(pk=data["product_id"]).first()
        warehouse = Warehouse.objects.filter(pk=data["warehouse_id"], is_active=True).first()
        if not product or not warehouse:
            raise ValidationError("El producto o la bodega no existe.")
        if not (product.track_inventory and product.strategy.allows_stock_moves):
            raise ValidationError(f"El producto '{product.name}' no lleva control de stock.")

        uom = product.uom
        if data.get("uom_id"):
            uom = UoM.objects.filter(pk=data["uom_id"]).first()
            if not uom or not product.uom or uom.category_id != product.uom.category_id:
                raise ValidationError("La unidad no es compatible con la del producto.")

        if not is_contribution:
            needed = StockService.convert_quantity(data["quantity"], uom, product.uom)
            stock = Stock.objects.filter(product=product, warehouse=warehouse).first()
            available = min(stock.quantity if stock else Decimal("0"), product.qty_available)
            if needed > available:
                raise ValidationError(
                    f"Stock insuficiente de '{product.name}' en {warehouse.name}. "
                    f"Disponible: {available.normalize():f}, requerido: {needed.normalize():f}."
                )

        document = StockService.process_partner_capital(
            product=product,
            warehouse=warehouse,
            partner_contact=partner,
            quantity=data["quantity"],
            is_contribution=is_contribution,
            description=data.get("description")
            or ("Aporte de capital en bienes" if is_contribution else "Retiro en bienes"),
            user=user,
            uom=uom,
            unit_cost=data.get("unit_cost") if is_contribution else None,
        )
        return {"message": "Movimiento registrado.", "document": document.display_id}

    # ──────────────────────────────────────────────────────────────
    # EQUITY TRANSFER
    # ──────────────────────────────────────────────────────────────

    @staticmethod
    @transaction.atomic
    def record_equity_transfer(
        seller: Contact,
        buyer: Contact,
        amount: Decimal,
        date,
        description: str = "",
        created_by=None,
    ) -> tuple:
        """
        Records a transfer of equity participation between two partners.
        Returns a tuple (seller_tx, buyer_tx).
        """
        PartnerService._validate_partner(seller)
        PartnerService._validate_amount(amount)

        if seller.id == buyer.id:
            raise ValidationError("El socio vendedor y comprador no pueden ser el mismo.")

        if amount > seller.partner_total_contributions:
            raise ValidationError(
                f"El monto de transferencia (${amount:,.0f}) excede el capital suscrito "
                f"del socio vendedor (${seller.partner_total_contributions:,.0f})."
            )

        # Ensure buyer is a partner
        if not buyer.is_partner:
            buyer.is_partner = True
            if not buyer.partner_since:
                buyer.partner_since = date if not isinstance(date, str) else timezone.localdate()
            buyer.save()

        seller_social_account = PartnerService._resolve_partner_social_account(seller)
        buyer_social_account = PartnerService._resolve_partner_social_account(buyer)

        entry = JournalEntry.objects.create(
            description=GlosaBuilder.build(
                GlosaBuilder.TRANSFERENCIA_CAPITAL,
                seller.display_id,
                f"{seller.name} → {buyer.name}",
                amount,
            ),
            date=date,
        )
        JournalItem.objects.create(
            entry=entry,
            account=seller_social_account,
            partner=seller,
            label=GlosaBuilder.item(
                Roles.CAPITAL_SOCIAL, f"{seller.name} → {buyer.name}", seller.display_id
            ),
            debit=amount,
            credit=0,
        )
        JournalItem.objects.create(
            entry=entry,
            account=buyer_social_account,
            partner=buyer,
            label=GlosaBuilder.item(
                Roles.CAPITAL_SOCIAL, f"{seller.name} → {buyer.name}", seller.display_id
            ),
            debit=0,
            credit=amount,
        )
        JournalEntryService.post_entry(entry)

        # Transfer paid-in capital proportionally. The ratio must be computed
        # against the seller's PRE-transfer state: partner_total_contributions
        # subtracts EQUITY_TRANSFER_OUT, so computing it after creating
        # seller_tx below would inflate the ratio and produce a CONTRIB_TRANSFER
        # amount larger than the transferred capital (phantom excess).
        if seller.partner_total_contributions > 0:
            ratio = seller.partner_total_paid_in / seller.partner_total_contributions
            transfer_paid_in = (amount * ratio).quantize(Decimal("0"))
        else:
            transfer_paid_in = Decimal("0")

        seller_tx = PartnerTransaction.objects.create(
            partner=seller,
            transaction_type=PartnerTransaction.Type.EQUITY_TRANSFER_OUT,
            amount=amount,
            date=date,
            description=f"Transferencia a {buyer.name}: {description}",
            journal_entry=entry,
            created_by=created_by,
        )
        buyer_tx = PartnerTransaction.objects.create(
            partner=buyer,
            transaction_type=PartnerTransaction.Type.EQUITY_TRANSFER_IN,
            amount=amount,
            date=date,
            description=f"Transferencia recibida de {seller.name}: {description}",
            journal_entry=entry,
            created_by=created_by,
        )

        if transfer_paid_in > 0:
            PartnerTransaction.objects.create(
                partner=seller,
                transaction_type=PartnerTransaction.Type.CAPITAL_CONTRIBUTION_TRANSFER_OUT,
                amount=transfer_paid_in,
                date=date,
                description=f"Transferencia de aporte pagado a {buyer.name}",
                journal_entry=entry,
                created_by=created_by,
            )
            PartnerTransaction.objects.create(
                partner=buyer,
                transaction_type=PartnerTransaction.Type.CAPITAL_CONTRIBUTION_TRANSFER_IN,
                amount=transfer_paid_in,
                date=date,
                description=f"Transferencia de aporte pagado recibido de {seller.name}",
                journal_entry=entry,
                created_by=created_by,
            )

        PartnerService._recalculate_and_snapshot_stakes(
            date=date,
            source_transaction=seller_tx,
            created_by=created_by,
        )

        # Link source document back to entry
        entry.source_content_type = ContentType.objects.get_for_model(PartnerTransaction)
        entry.source_object_id = seller_tx.id
        entry.save(update_fields=["source_content_type", "source_object_id"])

        return seller_tx, buyer_tx

    # ──────────────────────────────────────────────────────────────
    # INITIAL SETUP (Bulk)
    # ──────────────────────────────────────────────────────────────

    # ──────────────────────────────────────────────────────────────
    # RETAINED EARNINGS MOBILIZATION
    # ──────────────────────────────────────────────────────────────

    @staticmethod
    @transaction.atomic
    def mobilize_retained_earnings(
        partner: Contact,
        amount_dividend: Decimal,
        amount_reinvest: Decimal,
        date,
        description: str = "",
        created_by=None,
    ) -> list:
        """
        Mobilizes historical retained earnings into dividend payables or capital reinvestment.
        """
        PartnerService._validate_partner(partner)
        total_amount = amount_dividend + amount_reinvest
        if total_amount <= 0:
            raise ValidationError("El monto total a movilizar debe ser mayor a cero.")

        current_retained = partner.partner_earnings_balance
        if total_amount > current_retained:
            raise ValidationError(
                f"El monto a movilizar ({total_amount:,.0f}) excede las utilidades "
                f"retenidas disponibles del socio ({current_retained:,.0f})."
            )

        # Accounts (subcuentas del socio bajo las cuentas globales)
        retained_account = PartnerService._resolve_partner_retained_account(partner)
        dividends_payable_account = (
            PartnerService._resolve_partner_dividends_account(partner)
            if amount_dividend > 0
            else None
        )
        contribution_account = (
            PartnerService._resolve_partner_contribution_account(partner)
            if amount_reinvest > 0
            else None
        )

        # 1. Journal Entry
        entry = JournalEntry.objects.create(
            description=GlosaBuilder.build(
                GlosaBuilder.MOVILIZACION_RETENIDAS, partner.display_id, partner.name, total_amount
            ),
            date=date,
        )

        # Dr: Retained Earnings (Equity decrease)
        JournalItem.objects.create(
            entry=entry,
            account=retained_account,
            partner=partner,
            label=GlosaBuilder.item(Roles.RETENIDAS, partner.name, partner.display_id),
            debit=total_amount,
            credit=0,
        )

        # Cr: Dividends Payable (Liability increase)
        if amount_dividend > 0:
            JournalItem.objects.create(
                entry=entry,
                account=dividends_payable_account,
                partner=partner,
                label=GlosaBuilder.item(Roles.DIVIDENDO_PAGAR, partner.name, partner.display_id),
                debit=0,
                credit=amount_dividend,
            )

        # Cr: Capital Contribution (Equity increase)
        if amount_reinvest > 0:
            JournalItem.objects.create(
                entry=entry,
                account=contribution_account,
                partner=partner,
                label=GlosaBuilder.item(Roles.REINVERSION, partner.name, partner.display_id),
                debit=0,
                credit=amount_reinvest,
            )

        JournalEntryService.post_entry(entry)

        ptx_list = []

        # 2. Partner Transactions
        # Outbound from Retained
        ptx_out = PartnerTransaction.objects.create(
            partner=partner,
            transaction_type=PartnerTransaction.Type.RETAINED_MOBILIZATION,
            amount=total_amount,
            date=date,
            description=description or "Movilización de Utilidades",
            journal_entry=entry,
            created_by=created_by,
        )
        ptx_list.append(ptx_out)

        # Inbound to Dividend
        if amount_dividend > 0:
            ptx_div = PartnerTransaction.objects.create(
                partner=partner,
                transaction_type=PartnerTransaction.Type.DIVIDEND,
                amount=amount_dividend,
                date=date,
                description=description or "Asignación a Dividendos (desde Retenidas)",
                journal_entry=entry,
                created_by=created_by,
            )
            ptx_list.append(ptx_div)

        # Inbound to Reinvestment
        if amount_reinvest > 0:
            ptx_reinv = PartnerTransaction.objects.create(
                partner=partner,
                transaction_type=PartnerTransaction.Type.REINVESTMENT,
                amount=amount_reinvest,
                date=date,
                description=description or "Reinversión de Capital (desde Retenidas)",
                journal_entry=entry,
                created_by=created_by,
            )
            ptx_list.append(ptx_reinv)

            # Recalculate if equity changes
            PartnerService._recalculate_and_snapshot_stakes(
                date=date,
                source_transaction=ptx_reinv,
                created_by=created_by,
            )

        # Link source document to first partner transaction
        if ptx_list:
            entry.source_content_type = ContentType.objects.get_for_model(PartnerTransaction)
            entry.source_object_id = ptx_list[0].id
            entry.save(update_fields=["source_content_type", "source_object_id"])

        return ptx_list

    # ──────────────────────────────────────────────────────────────
    # QUERY HELPERS
    # ──────────────────────────────────────────────────────────────

    @staticmethod
    def get_provisional_withdrawals_balance(partner: Contact) -> Decimal:
        """Returns the total UN-LIQUIDATED provisional withdrawals for a partner."""
        return partner.partner_provisional_withdrawals_balance

    @staticmethod
    def get_equity_percentage_at_date(partner: Contact, target_date) -> Decimal:
        """
        Get the partner's equity percentage at a specific date.
        Uses PartnerEquityStake temporal records.
        """
        from django.db.models import Q

        stake = (
            PartnerEquityStake.objects.filter(
                partner=partner,
                effective_from__lte=target_date,
            )
            .filter(Q(effective_until__isnull=True) | Q(effective_until__gte=target_date))
            .order_by("-effective_from")
            .first()
        )

        if stake:
            return stake.percentage
        return partner.partner_equity_percentage or Decimal("0")

    @staticmethod
    def get_global_summary_payload() -> dict:
        """Resumen global serializable (Decimals como string) para el dashboard de socios."""
        summary = PartnerService.get_global_summary()
        for key in ["total_capital", "total_provisional_withdrawals"]:
            summary[key] = str(summary[key])
        return summary

    @staticmethod
    def get_global_summary() -> dict:
        """Calculates global metrics for the partner dashboard using aggregated contact properties."""
        from .selectors import _partner_metrics_map

        partners = Contact.objects.filter(is_partner=True)
        metrics = _partner_metrics_map([p.id for p in partners])
        totals = metrics.values()

        total_subscribed = sum(
            (m.get("partner_total_contributions", Decimal("0")) for m in totals), Decimal("0")
        )
        total_paid_in = sum(
            (m.get("partner_total_paid_in", Decimal("0")) for m in totals), Decimal("0")
        )
        total_pending = sum(
            (m.get("partner_pending_capital", Decimal("0")) for m in totals), Decimal("0")
        )
        total_prov_withdrawals = sum(
            (m.get("partner_provisional_withdrawals_balance", Decimal("0")) for m in totals),
            Decimal("0"),
        )
        total_earnings = sum(
            (m.get("partner_earnings_balance", Decimal("0")) for m in totals), Decimal("0")
        )
        total_net_equity = sum(
            (m.get("partner_net_equity", Decimal("0")) for m in totals), Decimal("0")
        )

        return {
            "total_capital": total_subscribed,
            "total_paid_in": total_paid_in,
            "total_pending": total_pending,
            "total_provisional_withdrawals": total_prov_withdrawals,
            "total_earnings": total_earnings,
            "total_net_equity": total_net_equity,
            "partner_count": partners.count(),
            "last_updated": timezone.now().isoformat(),
        }

    # ──────────────────────────────────────────────────────────────
    # EQUITY STAKE MANAGEMENT
    # ──────────────────────────────────────────────────────────────

    @staticmethod
    def _recalculate_and_snapshot_stakes(date, source_transaction=None, created_by=None):
        """
        Recalculates the equity percentages for ALL partners based on
        their transaction history, then creates new PartnerEquityStake records
        closing old ones.

        Also updates Contact.partner_equity_percentage as a denormalized cache.
        """

        partners = Contact.objects.filter(is_partner=True)

        total_net_equity = sum(p.partner_net_equity for p in partners)

        for p in partners:
            if total_net_equity <= 0:
                new_pct = Decimal("0")
            else:
                p_total = p.partner_net_equity
                new_pct = (p_total / total_net_equity * 100).quantize(Decimal("0.01"))

            # Close existing active stake if percentage changed
            active_stake = PartnerEquityStake.objects.filter(
                partner=p, effective_until__isnull=True
            ).first()

            if active_stake and active_stake.percentage != new_pct:
                active_stake.effective_until = date
                active_stake.save(update_fields=["effective_until"])
                active_stake = None

            # Create new stake if needed
            if not active_stake:
                PartnerEquityStake.objects.create(
                    partner=p,
                    percentage=new_pct,
                    effective_from=date,
                    effective_until=None,
                    source_transaction=source_transaction,
                    created_by=created_by,
                )

            # Update denormalized cache
            p.partner_equity_percentage = new_pct
            p.save(update_fields=["partner_equity_percentage"])

        return total_net_equity

    # ──────────────────────────────────────────────────────────────
    # PRIVATE HELPERS
    # ──────────────────────────────────────────────────────────────

    @staticmethod
    def _partner_account(partner: Contact, parent_account, missing_message: str):
        """Subcuenta del socio bajo la cuenta global ``parent_account`` (ver ``partner_accounts``)."""
        from contacts.partner_accounts import resolve_partner_account

        if not parent_account:
            raise ValidationError(missing_message)
        return resolve_partner_account(partner, parent_account)

    @staticmethod
    def _resolve_partner_receivable_account(partner: Contact):
        settings = PartnerService._get_settings()
        return PartnerService._partner_account(
            partner,
            settings.partner_capital_receivable_account,
            "La cuenta de Aportes por Cobrar Socios no está configurada.",
        )

    @staticmethod
    def _resolve_partner_social_account(partner: Contact):
        settings = PartnerService._get_settings()
        return PartnerService._partner_account(
            partner,
            settings.partner_capital_social_account,
            "No se ha configurado la cuenta de Capital Social.",
        )

    @staticmethod
    def _resolve_partner_contribution_account(partner: Contact):
        settings = PartnerService._get_settings()
        return PartnerService._partner_account(
            partner,
            settings.partner_capital_contribution_account,
            "La cuenta de Aportes de Capital no está configurada globalmente.",
        )

    @staticmethod
    def _resolve_partner_withdrawal_account(partner: Contact):
        settings = PartnerService._get_settings()
        return PartnerService._partner_account(
            partner,
            settings.partner_provisional_withdrawal_account,
            "La cuenta de Retiros Provisorios no está configurada.",
        )

    @staticmethod
    def _resolve_partner_retained_account(partner: Contact):
        settings = PartnerService._get_settings()
        return PartnerService._partner_account(
            partner,
            settings.partner_retained_earnings_account,
            "La cuenta de Utilidades Retenidas no está configurada globalmente.",
        )

    @staticmethod
    def _resolve_partner_dividends_account(partner: Contact):
        settings = PartnerService._get_settings()
        return PartnerService._partner_account(
            partner,
            settings.partner_dividends_payable_account,
            "La cuenta de Dividendos por Pagar no está configurada.",
        )

    @staticmethod
    def _assert_sufficient_funds(treasury_account, amount: Decimal) -> None:
        """These payments create the movement directly: a credit line is not drawn, so it does not count."""
        available = treasury_account.fresh_balance()
        if amount > available:
            raise ValidationError(
                f"Saldo insuficiente en {treasury_account.name}. "
                f"Disponible: ${available:,.0f}, a pagar: ${amount:,.0f}."
            )

    @staticmethod
    def _validate_partner(partner: Contact):
        if not partner.is_partner:
            raise ValidationError(f"El contacto {partner.name} no está marcado como socio.")

    @staticmethod
    def _validate_amount(amount: Decimal):
        if amount <= 0:
            raise ValidationError("El monto debe ser mayor a cero.")

    @staticmethod
    def _get_settings() -> AccountingSettings:
        settings = AccountingSettings.get_solo()
        if not settings:
            raise ValidationError("No se encontró configuración contable.")
        return settings
