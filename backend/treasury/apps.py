from django.apps import AppConfig


class TreasuryConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "treasury"

    def ready(self):
        try:
            from core.permissions import PermissionRegistry

            PermissionRegistry.register(
                "treasury",
                [
                    ("view_dashboard_treasury", "Can view treasury dashboard"),
                    ("purge_treasurymovement", "Puede purgar movimientos anulados"),
                    ("cancel_treasurymovement", "Puede cancelar movimiento de tesorería"),
                    ("annul_treasurymovement", "Puede anular movimiento de tesorería"),
                    ("confirm_bankstatement", "Puede confirmar cartola bancaria"),
                    ("close_possession", "Puede cerrar sesión de caja"),
                    ("annul_check", "Puede anular cheque"),
                    ("post_bankloan", "Puede desembolsar crédito bancario"),
                    ("pay_loaninstallment", "Puede pagar cuota de crédito"),
                    ("pay_creditcardstatement", "Puede pagar tarjeta de crédito"),
                    ("cancel_creditcardstatement", "Puede cancelar cartola de tarjeta de crédito"),
                    ("reverse_creditcardstatement", "Puede reversar tarjeta de crédito"),
                ],
            )
        except ImportError:
            pass

        import treasury.signals  # noqa: F401 — register signal handlers

        try:
            from core.prefix_registry import EntityPrefix
            from core.registry import SearchableEntity, UniversalRegistry
            from treasury.models import (
                BankLoan,
                BankStatement,
                CardPurchaseGroup,
                CardPurchaseInstallment,
                Check,
                CreditCardStatement,
                CreditLine,
                LoanInstallment,
                PaymentMethod,
                POSSession,
                POSTerminal,
                TreasuryAccount,
                TreasuryMovement,
            )

            UniversalRegistry.register(
                SearchableEntity(
                    model=TreasuryMovement,
                    label="treasury.treasurymovement",
                    title_singular="Movimiento de Tesorería",
                    title_plural="Movimientos de Tesorería",
                    icon="landmark",
                    search_fields=("transaction_number", "contact__name", "contact__tax_id"),
                    short_display_template=f"{EntityPrefix.TREASURY_MOVEMENT}-{{id}}",
                    display_template=f"{EntityPrefix.TREASURY_MOVEMENT}-{{id}}",
                    subtitle_template="{contact.name} · {contact.tax_id}",
                    extra_info_template="{payment_method}",
                    list_url="/treasury/operaciones/movements",
                    detail_url_pattern="/treasury/operaciones/movements?open=treasury.treasurymovement:{id}",
                    permission="treasury.view_treasurymovement",
                )
            )
            UniversalRegistry.register(
                SearchableEntity(
                    model=TreasuryAccount,
                    label="treasury.treasuryaccount",
                    title_singular="Cuenta de Tesorería",
                    title_plural="Cuentas de Tesorería",
                    icon="piggy-bank",
                    search_fields=("name", "account_number"),
                    short_display_template="{name}",
                    display_template="{name}",
                    subtitle_template="{account_number} · {bank}",
                    extra_info_template="{currency}",
                    list_url="/treasury/operaciones/accounts",
                    detail_url_pattern="/treasury/operaciones/accounts?open=treasury.treasuryaccount:{id}",
                    permission="treasury.view_treasuryaccount",
                )
            )
            UniversalRegistry.register(
                SearchableEntity(
                    model=BankStatement,
                    label="treasury.bankstatement",
                    title_singular="Cartola Bancaria",
                    title_plural="Cartolas Bancarias",
                    icon="book-open",
                    search_fields=("id", "treasury_account__name"),
                    short_display_template=f"{EntityPrefix.BANK_STATEMENT}-{{id}}",
                    display_template=f"{EntityPrefix.BANK_STATEMENT}-{{id}}",
                    subtitle_template="{treasury_account.name}",
                    extra_info_template="{date}",
                    list_url="/treasury/bank-center/reconciliation",  # ADR-0090
                    detail_url_pattern="/treasury/bank-center/reconciliation?open=treasury.bankstatement:{id}",
                    permission="treasury.view_bankstatement",
                )
            )
            UniversalRegistry.register(
                SearchableEntity(
                    model=Check,
                    label="treasury.check",
                    title_singular="Cheque",
                    title_plural="Cheques",
                    icon="banknote",
                    search_fields=("check_number", "bank__name", "counterparty__name"),
                    short_display_template=f"{EntityPrefix.CHECK}-{{check_number}}",
                    display_template=f"{EntityPrefix.CHECK}-{{check_number}}",
                    subtitle_template="{bank.name} · {counterparty.name}",
                    extra_info_template="{amount}",
                    list_url="/treasury/operaciones/checks",
                    detail_url_pattern="/treasury/operaciones/checks?open=treasury.check:{id}",
                    permission="treasury.view_check",
                )
            )
            UniversalRegistry.register(
                SearchableEntity(
                    model=BankLoan,
                    label="treasury.bankloan",
                    title_singular="Crédito Bancario",
                    title_plural="Créditos Bancarios",
                    icon="hand-coins",
                    search_fields=("loan_number", "lender__name"),
                    short_display_template=f"{EntityPrefix.BANK_LOAN}-{{loan_number}}",
                    display_template=f"{EntityPrefix.BANK_LOAN}-{{loan_number}}",
                    subtitle_template="{lender.name} · {status}",
                    extra_info_template="{principal}",
                    list_url="/treasury/bank-center",
                    detail_url_pattern="/treasury/bank-center?open=treasury.bankloan:{id}",
                    permission="treasury.view_bankloan",
                )
            )
            UniversalRegistry.register(
                SearchableEntity(
                    model=PaymentMethod,
                    label="treasury.paymentmethod",
                    title_singular="Método de Pago",
                    title_plural="Métodos de Pago",
                    icon="credit-card",
                    search_fields=("name",),
                    short_display_template="{name}",
                    display_template="{name}",
                    subtitle_template="{method_type}",
                    extra_info_template="",
                    list_url="/treasury/operaciones/methods",
                    detail_url_pattern="/treasury/operaciones/methods?open=treasury.paymentmethod:{id}",
                    permission="treasury.view_paymentmethod",
                )
            )
            UniversalRegistry.register(
                SearchableEntity(
                    model=CreditCardStatement,
                    label="treasury.creditcardstatement",
                    title_singular="Estado de Cuenta Tarjeta",
                    title_plural="Estados de Cuenta Tarjeta",
                    icon="credit-card",
                    search_fields=("card_account__name", "period_year", "period_month"),
                    short_display_template=f"{EntityPrefix.CREDIT_CARD_STMT}-{{id}}",
                    display_template=f"{EntityPrefix.CREDIT_CARD_STMT}-{{id}}",
                    subtitle_template="{card_account.name} · {period_month}/{period_year}",
                    extra_info_template="{status}",
                    list_url="/treasury/bank-center",
                    detail_url_pattern="/treasury/bank-center?open=treasury.creditcardstatement:{id}",
                    permission="treasury.view_creditcardstatement",
                )
            )
            UniversalRegistry.register(
                SearchableEntity(
                    model=CardPurchaseGroup,
                    label="treasury.cardpurchasegroup",
                    in_search=False,  # sin drawer: el buscador abre con openEntity
                    title_singular="Compra en Cuotas",
                    title_plural="Compras en Cuotas",
                    icon="shopping-cart",
                    search_fields=("partner__name",),
                    short_display_template="{group_display_id}",
                    display_template="{group_display_id}",
                    subtitle_template="{partner.name}",
                    extra_info_template="{total_amount}",
                    list_url="/treasury/bank-center",
                    detail_url_pattern="/treasury/bank-center",
                    permission="treasury.view_cardpurchasegroup",
                )
            )
            UniversalRegistry.register(
                SearchableEntity(
                    model=CardPurchaseInstallment,
                    label="treasury.cardpurchaseinstallment",
                    in_search=False,  # sin drawer: el buscador abre con openEntity
                    title_singular="Cuota de Compra TC",
                    title_plural="Cuotas de Compra TC",
                    icon="calendar",
                    search_fields=("card_purchase_group__partner__name", "number"),
                    short_display_template=f"{EntityPrefix.CARD_PURCHASE_INSTALLMENT}-{{id}}",
                    display_template=f"{EntityPrefix.CARD_PURCHASE_INSTALLMENT}-{{id}}",
                    subtitle_template="{card_purchase_group.display_id} · Cuota {number}",
                    extra_info_template="{principal_amount} · {card_purchase_group.partner.name}",
                    list_url="/treasury/bank-center",
                    detail_url_pattern="/treasury/bank-center",
                    permission="treasury.view_cardpurchaseinstallment",
                )
            )
            UniversalRegistry.register(
                SearchableEntity(
                    model=LoanInstallment,
                    label="treasury.loaninstallment",
                    in_search=False,  # sin drawer: el buscador abre con openEntity
                    title_singular="Cuota de Crédito",
                    title_plural="Cuotas de Crédito",
                    icon="calendar",
                    search_fields=("loan__loan_number", "number"),
                    short_display_template=f"{EntityPrefix.LOAN_INSTALLMENT}-{{id}}",
                    display_template=f"{EntityPrefix.LOAN_INSTALLMENT}-{{id}}",
                    subtitle_template="{loan.loan_number} · Cuota {number}",
                    extra_info_template="{total_amount} · {status}",
                    list_url="/treasury/bank-center",
                    detail_url_pattern="/treasury/bank-center",
                    permission="treasury.view_loaninstallment",
                )
            )
            UniversalRegistry.register(
                SearchableEntity(
                    model=CreditLine,
                    label="treasury.creditline",
                    in_search=False,  # sin drawer: el buscador abre con openEntity
                    title_singular="Línea de Crédito",
                    title_plural="Líneas de Crédito",
                    icon="scroll-text",
                    search_fields=(
                        "code",
                        "treasury_account__name",
                        "treasury_account__bank__name",
                    ),
                    short_display_template=f"{EntityPrefix.CREDIT_LINE}-{{code}}",
                    display_template=f"{EntityPrefix.CREDIT_LINE}-{{code}}",
                    subtitle_template="{treasury_account.name} · {credit_limit}",
                    extra_info_template="{status}",
                    list_url="/treasury/bank-center",
                    detail_url_pattern="/treasury/bank-center",
                    permission="treasury.view_creditline",
                )
            )
            UniversalRegistry.register(
                SearchableEntity(
                    model=POSSession,
                    label="treasury.possession",
                    title_singular="Sesión POS",
                    title_plural="Sesiones POS",
                    icon="monitor",
                    search_fields=("id", "terminal__name", "terminal__code", "user__username"),
                    short_display_template=f"{EntityPrefix.POS_SESSION}-{{id}}",
                    display_template=f"{EntityPrefix.POS_SESSION}-{{id}}",
                    subtitle_template="{terminal.name}",
                    extra_info_template="{status}",
                    list_url="/sales/sessions",
                    detail_url_pattern="/sales/sessions?open=treasury.possession:{id}",
                    permission="treasury.view_possession",
                )
            )
            UniversalRegistry.register(
                SearchableEntity(
                    model=POSTerminal,
                    label="treasury.posterminal",
                    title_singular="Caja POS",
                    title_plural="Cajas POS",
                    icon="monitor",
                    search_fields=("name", "code"),
                    # El código de la caja ya es su identificador (p. ej. «POS-01»): sin prefijo adicional.
                    short_display_template="{code}",
                    display_template="{code}",
                    subtitle_template="{name}",
                    extra_info_template="{location}",
                    list_url="/treasury/operaciones/pos",
                    detail_url_pattern="/treasury/operaciones/pos?terminal={id}",
                    permission="treasury.view_posterminal",
                )
            )
        except Exception:
            pass
