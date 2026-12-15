import logging
from decimal import Decimal

from django.contrib.contenttypes.fields import GenericForeignKey
from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models, transaction
from django.db.models import Exists, Max, OuterRef
from django.db.models.functions import Cast
from django.utils.translation import gettext_lazy as _
from simple_history.models import HistoricalRecords

from core.edit_policy import EditPolicy
from core.models import AuditedModel, TimeStampedModel
from core.utils import get_current_date

logger = logging.getLogger(__name__)


class AccountType(models.TextChoices):
    ASSET = "ASSET", _("Activo")
    LIABILITY = "LIABILITY", _("Pasivo")
    EQUITY = "EQUITY", _("Patrimonio")
    INCOME = "INCOME", _("Ingresos")
    EXPENSE = "EXPENSE", _("Gastos")


class ISCategory(models.TextChoices):
    REVENUE = "REVENUE", _("Ingresos Operacionales")
    COST_OF_SALES = "COST_OF_SALES", _("Costo de Ventas")
    OPERATING_EXPENSE = "OPERATING_EXPENSE", _("Gastos Operacionales")
    NON_OPERATING_REVENUE = "NON_OPERATING_REVENUE", _("Ingresos No Operacionales")
    NON_OPERATING_EXPENSE = "NON_OPERATING_EXPENSE", _("Gastos No Operacionales")
    TAX_EXPENSE = "TAX_EXPENSE", _("Impuesto a la Renta")


class CFCategory(models.TextChoices):
    OPERATING = "OPERATING", _("Actividades de Operación")
    INVESTING = "INVESTING", _("Actividades de Inversión")
    FINANCING = "FINANCING", _("Actividades de Financiación")
    DEP_AMORT = "DEP_AMORT", _("Depreciación y Amortización (No Efectivo)")
    UNMAPPED = "UNMAPPED", _("Sin Categoría (Cuenta Puente)")


class BSCategory(models.TextChoices):
    CURRENT_ASSET = "CURRENT_ASSET", _("Activo Corriente")
    INVENTORY = "INVENTORY", _("Inventario")
    NON_CURRENT_ASSET = "NON_CURRENT_ASSET", _("Activo No Corriente")
    CURRENT_LIABILITY = "CURRENT_LIABILITY", _("Pasivo Corriente")
    NON_CURRENT_LIABILITY = "NON_CURRENT_LIABILITY", _("Pasivo No Corriente")
    EQUITY = "EQUITY", _("Patrimonio")


def resolve_effective_category(account, field, by_id):
    """``Account.effective_<field>`` resolved against a preloaded ``{id: account}`` map.

    The properties walk ``parent`` with one query per level; in a loop over the chart
    that is hundreds of queries. ``field`` is ``is_category``, ``bs_category`` or
    ``cf_category``.
    """
    while account is not None:
        value = getattr(account, field)
        if value:
            return value
        account = by_id.get(account.parent_id)
    return None


class Account(TimeStampedModel):
    # ADR-0091 (clase C): type and posting role are frozen once the account has entries.
    edit_policy = EditPolicy(
        frozen_when_used=frozenset({"account_type", "is_category", "parent"}),
        is_used=lambda acc: acc.journal_items.exists(),
        used_annotation=lambda: Exists(JournalItem.objects.filter(account=OuterRef("pk"))),
        deletable=True,
        used_message="La cuenta ya tiene asientos; su tipo, cuenta padre y si es de agrupación no se pueden cambiar.",
    )
    code = models.CharField(
        _("Código"), max_length=20, unique=True, blank=True, help_text="Ej: 1.1.01.001"
    )
    name = models.CharField(_("Nombre"), max_length=255)
    account_type = models.CharField(_("Tipo"), max_length=20, choices=AccountType.choices)
    parent = models.ForeignKey(
        "self",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="children",
        verbose_name=_("Cuenta Padre"),
    )
    is_reconcilable = models.BooleanField(_("Conciliable"), default=False)
    is_active = models.BooleanField(
        _("Activo"),
        default=True,
        db_index=True,
        help_text=_("Desactivar para archivar la cuenta; los mayores históricos siguen visibles."),
    )
    history = HistoricalRecords()
    # NOTE: created_at / updated_at heredados de TimeStampedModel (T-14).

    @property
    def is_selectable(self):
        """
        An account is selectable for postings if it has no children.
        """
        if hasattr(self, "annotated_children_count"):
            return self.annotated_children_count == 0
        return not self.children.exists()

    @property
    def has_posted_items(self):
        """Whether this account has any posted journal items."""
        return self.posted_items_count > 0

    # Reporting Mapping
    is_category = models.CharField(
        _("Categoría Estado Resultados"),
        max_length=30,
        choices=ISCategory.choices,
        null=True,
        blank=True,
    )
    cf_category = models.CharField(
        _("Categoría Flujo de Caja"),
        max_length=30,
        choices=CFCategory.choices,
        null=True,
        blank=True,
    )
    bs_category = models.CharField(
        _("Categoría Balance"), max_length=30, choices=BSCategory.choices, null=True, blank=True
    )

    @property
    def effective_is_category(self):
        """Returns the assigned IS category or inherits from parent."""
        if self.is_category:
            return self.is_category
        if self.parent:
            return self.parent.effective_is_category
        return None

    @property
    def effective_cf_category(self):
        """Returns the assigned CF category or inherits from parent."""
        if self.cf_category:
            return self.cf_category
        if self.parent:
            return self.parent.effective_cf_category
        return None

    @property
    def effective_bs_category(self):
        """Returns the assigned BS category or inherits from parent."""
        if self.bs_category:
            return self.bs_category
        if self.parent:
            return self.parent.effective_bs_category
        return None

    # Código del grupo raíz de efectivo y equivalentes en el CoA IFRS.
    # Se define como constante de clase para centralizar la referencia
    # y evitar strings hardcodeadas en treasury, finances, etc.
    CASH_GROUP_CODE = "1.1.01"

    @classmethod
    def get_cash_pool_accounts(cls):
        """Returns all accounts classified as cash equivalents (efectivo y equivalentes).

        Localiza el nodo padre 'Efectivo y Equivalentes' usando CASH_GROUP_CODE
        y retorna todas las cuentas cuyo código comienza con ese prefijo.
        """
        group = cls.objects.filter(code=cls.CASH_GROUP_CODE).first()
        if not group:
            return cls.objects.none()
        return cls.objects.filter(code__startswith=group.code)

    class Meta:
        ordering = ["code"]
        verbose_name = _("Cuenta Contable")
        verbose_name_plural = _("Plan de Cuentas")

    def __str__(self):
        return f"{self.code} - {self.name}"

    # Saldos materializados (ADR-0115): mantenidos por accounting/balances.py al publicar,
    # anular o revertir un asiento. Leerlos es O(1) por cuenta; no hay joins en la lista.
    posted_debit_total = models.DecimalField(
        _("Debe contabilizado"),
        max_digits=20,
        decimal_places=0,
        default=Decimal("0"),
        editable=False,
    )
    posted_credit_total = models.DecimalField(
        _("Haber contabilizado"),
        max_digits=20,
        decimal_places=0,
        default=Decimal("0"),
        editable=False,
    )
    posted_items_count = models.PositiveIntegerField(
        _("Movimientos contabilizados"), default=0, editable=False
    )

    @property
    def debit_total(self):
        return self.posted_debit_total or Decimal("0")

    @property
    def credit_total(self):
        return self.posted_credit_total or Decimal("0")

    @property
    def balance(self):
        """
        Calculates the balance based on account type.
        Asset/Expense: Debit - Credit
        Liability/Equity/Income: Credit - Debit
        """
        debit = self.debit_total
        credit = self.credit_total
        if self.account_type in [AccountType.ASSET, AccountType.EXPENSE]:
            return debit - credit
        return credit - debit

    def get_depth(self):
        """Returns the depth of the account in the hierarchy (1-based)."""
        if self.parent:
            return 1 + self.parent.get_depth()
        return 1

    def clean(self):
        """
        Validate business rules before saving.
        """
        if self.parent:
            # Type must match parent
            if self.account_type != self.parent.account_type:
                raise ValidationError(
                    {
                        "account_type": _(
                            "El tipo de cuenta debe coincidir con el de la cuenta padre (%s)."
                        )
                        % self.parent.get_account_type_display()
                    }
                )

        # Validation for BS / IS categories vs Account Type
        if self.is_category and self.account_type not in [AccountType.INCOME, AccountType.EXPENSE]:
            raise ValidationError(
                {
                    "is_category": _(
                        "Solo las cuentas de Ingresos y Gastos pueden tener categorías de Estado de Resultados."
                    )
                }
            )

        if self.bs_category and self.account_type not in [
            AccountType.ASSET,
            AccountType.LIABILITY,
            AccountType.EQUITY,
        ]:
            raise ValidationError(
                {
                    "bs_category": _(
                        "Solo las cuentas de Activo, Pasivo y Patrimonio pueden tener categorías de Balance General."
                    )
                }
            )

        if self.bs_category:
            if self.account_type == AccountType.ASSET and self.bs_category not in [
                BSCategory.CURRENT_ASSET,
                BSCategory.INVENTORY,
                BSCategory.NON_CURRENT_ASSET,
            ]:
                raise ValidationError(
                    {
                        "bs_category": _(
                            "Las cuentas de Activo solo pueden ser Activo Corriente, Inventario o No Corriente."
                        )
                    }
                )
            if self.account_type == AccountType.LIABILITY and self.bs_category not in [
                BSCategory.CURRENT_LIABILITY,
                BSCategory.NON_CURRENT_LIABILITY,
            ]:
                raise ValidationError(
                    {
                        "bs_category": _(
                            "Las cuentas de Pasivo solo pueden ser Pasivo Corriente o No Corriente."
                        )
                    }
                )
            if self.account_type == AccountType.EQUITY and self.bs_category != BSCategory.EQUITY:
                raise ValidationError(
                    {
                        "bs_category": _(
                            "Las cuentas de Patrimonio solo pueden ser categoría Patrimonio."
                        )
                    }
                )

        # Max hierarchy depth validation
        from .models import AccountingSettings

        settings = AccountingSettings.get_solo()
        if settings:
            depth = self.get_depth()
            if depth > settings.hierarchy_levels:
                raise ValidationError(
                    {
                        "parent": _(
                            "No se puede crear la cuenta. Se ha alcanzado el límite de %d niveles de jerarquía."
                        )
                        % settings.hierarchy_levels
                    }
                )

    def save(self, *args, **kwargs):
        # Inherit type from parent before validation if not set or if forced by hierarchy
        if self.parent:
            self.account_type = self.parent.account_type

        self.full_clean()  # Trigger clean() validation
        is_new = self.pk is None
        code_changed = False
        old_parent_id = None
        old_type = None

        if not is_new:
            old_instance = Account.objects.get(pk=self.pk)
            old_parent_id = old_instance.parent_id
            old_type = old_instance.account_type

            # If parent or type changed, we need to regenerate the code
            if self.parent_id != old_parent_id or self.account_type != old_type:
                self.code = ""  # Trigger regeneration below
                code_changed = True

        if not self.code:
            from .models import AccountingSettings

            settings = AccountingSettings.get_solo()
            sep = settings.code_separator

            prefix = ""
            depth = self.get_depth()

            if self.parent:
                prefix = self.parent.code + sep
                # Ensure type matches parent
                self.account_type = self.parent.account_type
            else:
                if self.account_type == AccountType.ASSET:
                    prefix = settings.asset_prefix
                elif self.account_type == AccountType.LIABILITY:
                    prefix = settings.liability_prefix
                elif self.account_type == AccountType.EQUITY:
                    prefix = settings.equity_prefix
                elif self.account_type == AccountType.INCOME:
                    prefix = settings.income_prefix
                elif self.account_type == AccountType.EXPENSE:
                    prefix = settings.expense_prefix
                prefix += sep if prefix else ""

            # Find next sequence
            # We filter brothers and sort by code
            siblings = Account.objects.filter(code__startswith=prefix, parent=self.parent).order_by(
                "-code"
            )
            # Padding logic: L1/L2=1, L3/L4=2, L5+=3 (Standard X.X.XX.XX.XXX)
            if depth == 1:
                padding = 1
            elif depth <= 3:
                padding = 2
            else:
                padding = 3

            last_seq = 0
            for sibling in siblings:
                try:
                    # Use dynamic separator
                    last_part = sibling.code.split(sep)[-1]
                    last_seq = int(last_part)
                    # We adopt the sibling's padding only if it's larger than the structured default
                    padding = max(padding, len(last_part))
                    break
                except (ValueError, IndexError):
                    continue

            next_seq = last_seq + 1
            self.code = prefix + str(next_seq).zfill(padding)

            code_changed = True

        # Final safety check for generated code length
        if self.code and len(self.code) > 20:
            raise ValidationError(
                {"code": _("El código generado excede el límite de 20 caracteres.")}
            )

        super().save(*args, **kwargs)

        # If code changed for an existing account, cascade to children
        if not is_new and code_changed:
            for child in self.children.all():
                child.code = ""  # Trigger regeneration in child.save()
                child.account_type = self.account_type
                child.save()


class JournalEntry(AuditedModel):
    # ADR-0091 / ADR-0170: only a draft is editable; a posted entry is corrected by reversal.
    edit_policy = EditPolicy(
        editable_statuses=frozenset({"DRAFT"}),
        mutable_when_locked=frozenset(),
        locked_message="El asiento ya está publicado y no se puede modificar. Revíertalo y registre uno nuevo.",
    )

    # NOTE: This class uses "Status" and field name "status" to match the convention of all
    # other transactional models (SaleOrder, Invoice, PurchaseOrder, etc.).
    # The inner class is named both Status AND State (alias) for backwards compatibility.
    class Status(models.TextChoices):
        DRAFT = "DRAFT", _("Borrador")
        POSTED = "POSTED", _("Publicado")
        CLOSED = "CLOSED", _("Cerrado")
        CANCELLED = "CANCELLED", _("Anulado")
        REVERSAL = "REVERSAL", _("Reversión")

    # Alias for backwards compatibility with existing code that references JournalEntry.State
    State = Status

    @classmethod
    def balance_affecting_statuses(cls):
        """Statuses that affect financial balances (posted, closed, reversal)."""
        return [cls.Status.POSTED, cls.Status.CLOSED, cls.Status.REVERSAL]

    number = models.CharField(
        _("Número"), max_length=20, unique=True, editable=False, null=True, blank=True
    )
    date = models.DateField(_("Fecha"), default=get_current_date)
    description = models.CharField(_("Descripción"), max_length=255)
    # DEPRECATED: reference kept for data preservation. Use source_document instead.
    reference = models.CharField(_("Referencia"), max_length=100, blank=True)
    status = models.CharField(
        _("Estado"), max_length=20, choices=Status.choices, default=Status.DRAFT
    )

    # Origin discriminator: True = created from drawer, False = system-generated
    is_manual = models.BooleanField(
        _("Es Manual"),
        default=False,
        help_text=_(
            "True si fue creado desde el formulario contable. False si fue generado automáticamente (facturación, despacho, etc.)"
        ),
    )

    # Accounting Period Control
    accounting_period = models.ForeignKey(
        "tax.AccountingPeriod",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="journal_entries",
        verbose_name=_("Periodo Contable"),
    )
    period_closed = models.BooleanField(
        _("Periodo Cerrado"),
        default=False,
        help_text=_("Indica si el asiento pertenece a un periodo cerrado"),
    )

    source_content_type = models.ForeignKey(
        ContentType, null=True, blank=True, on_delete=models.SET_NULL
    )
    source_object_id = models.PositiveIntegerField(null=True, blank=True)
    source_document = GenericForeignKey("source_content_type", "source_object_id")

    reversal_of = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reversals",
        verbose_name=_("Asiento Original Revertido"),
    )

    class Meta:
        ordering = ["-id"]
        verbose_name = _("Asiento Contable")
        verbose_name_plural = _("Libro Diario")
        indexes = [
            models.Index(fields=["source_content_type", "source_object_id"]),
        ]

    def __str__(self):
        return self.display_id

    @property
    def display_id(self):
        from core.prefix_registry import EntityPrefix, fmt_seq_num

        return (
            f"{EntityPrefix.JOURNAL_ENTRY}-{fmt_seq_num(self.number)}"
            if self.number
            else f"{EntityPrefix.JOURNAL_ENTRY}-?"
        )

    def check_balance(self):
        from django.db.models import Sum

        agg = self.items.aggregate(
            total_debit=Sum("debit"),
            total_credit=Sum("credit"),
        )
        debit = agg["total_debit"] or Decimal("0")
        credit = agg["total_credit"] or Decimal("0")

        if debit != credit:
            import logging

            logger = logging.getLogger(__name__)
            logger.error(
                f"check_balance FAILED for Entry {self.id} (ref: "
                f"{self.reference}): Debe: {debit}, Haber: {credit}"
            )
            items = list(self.items.all())
            for idx, item in enumerate(items):
                logger.error(
                    f"  Item {idx}: account_id={item.account_id} "
                    f"debit={item.debit} credit={item.credit}"
                )
            raise ValidationError(
                _("El asiento no está cuadrado. Debe: %(debit)s, Haber: %(credit)s"),
                params={"debit": debit, "credit": credit},
            )
        return True

    def save(self, *args, **kwargs):
        is_new = self.pk is None
        # La API entrega la fecha como texto: normalizarla antes de revisar el período.
        self.date = self._meta.get_field("date").to_python(self.date)

        # 1. Determine/Refresh accounting period context
        if self.date and not self.accounting_period_id:
            from tax.models import AccountingPeriod

            period, _created = AccountingPeriod.objects.get_or_create(
                year=self.date.year, month=self.date.month
            )
            self.accounting_period = period
            self.period_closed = period.status == AccountingPeriod.Status.CLOSED

        if self.accounting_period_id:
            from tax.models import AccountingPeriod

            try:
                period = AccountingPeriod.objects.get(id=self.accounting_period_id)
                self.period_closed = period.status == AccountingPeriod.Status.CLOSED
            except AccountingPeriod.DoesNotExist:
                pass

        # 2. Hard Enforcement of Period Closure
        # EXCEPTION: System-generated opening/closing entries bypass this to allow fiscal year closure
        is_closing_entry = getattr(self, "_is_system_closing_entry", False)

        if self.period_closed and not is_closing_entry:
            if is_new:
                # Block Creation
                raise ValidationError(
                    _(
                        "No se puede registrar un asiento contable en un periodo cerrado. Por favor, verifique la fecha o solicite la reapertura del periodo."
                    )
                )
            else:
                # Block Modification (except cancellation)
                original = JournalEntry.objects.get(pk=self.pk)
                # If it was already cancelled, block any further change
                if original.status == JournalEntry.Status.CANCELLED:
                    raise ValidationError(
                        _("No se puede modificar un asiento ya anulado en un periodo cerrado.")
                    )
                # If attempting to change something other than status to CANCELLED
                if self.status != JournalEntry.Status.CANCELLED:
                    raise ValidationError(
                        _(
                            "No se puede modificar un asiento de un periodo cerrado. Solo se permite la anulación."
                        )
                    )

        # 3. Standard Field Assignments
        if self.number:
            super().save(*args, **kwargs)
            return

        # Número y fila en la misma transacción: si algo falla, el número no se consume.
        try:
            with transaction.atomic():
                self.number = JournalEntrySequence.take_next()
                super().save(*args, **kwargs)
        except Exception:
            self.number = None
            raise

    def delete(self, *args, **kwargs):
        raise ValidationError(
            _("Un asiento contable no se elimina: anúlelo (JournalEntryService.void).")
        )

    @property
    @property
    def get_source_document(self):
        return self.source_document

    @property
    def source_info(self) -> dict | None:
        if not self.source_document:
            return None
        from core.registry import UniversalRegistry

        entity = UniversalRegistry.get_for_model(type(self.source_document))
        if not entity:
            return {
                "type": self.source_content_type.model,
                "id": self.source_object_id,
                "name": str(self.source_document),
                "content_type_id": self.source_content_type_id,
                "object_id": self.source_object_id,
                "display": str(self.source_document),
            }
        return {
            "type": entity.label,
            "id": self.source_document.pk,
            "name": str(self.source_document),
            "content_type_id": self.source_content_type_id,
            "object_id": self.source_object_id,
            "display": str(self.source_document),
        }


class JournalEntrySequence(TimeStampedModel):
    """
    Último número de asiento entregado, en una sola fila. Quien numera la bloquea hasta confirmar su
    transacción: así no hay dos asientos con el mismo número ni huecos por una operación revertida.
    """

    last_number = models.PositiveBigIntegerField(default=0)

    @classmethod
    def lock(cls) -> "JournalEntrySequence":
        """La fila, bloqueada. Exige una transacción abierta."""
        sequence, _created = cls.objects.select_for_update().get_or_create(
            pk=1, defaults={"last_number": cls._highest_existing_number}
        )
        return sequence

    @classmethod
    def take_next(cls) -> str:
        sequence = cls.lock()
        sequence.last_number += 1
        sequence.save(update_fields=["last_number", "updated_at"])
        return str(sequence.last_number)

    @staticmethod
    def _highest_existing_number() -> int:
        numbered = JournalEntry.objects.filter(number__regex=r"^[0-9]+$")
        highest = numbered.aggregate(highest=Max(Cast("number", models.BigIntegerField())))[
            "highest"
        ]
        return highest or 0


class JournalItem(TimeStampedModel):
    # NOTE: created_at / updated_at heredados de TimeStampedModel (T-14).
    # Backfill: created_at = updated_at = entry.created_at (ver migración 0011).
    entry = models.ForeignKey(JournalEntry, on_delete=models.CASCADE, related_name="items")
    account = models.ForeignKey(Account, on_delete=models.PROTECT, related_name="journal_items")
    partner = models.ForeignKey(
        "contacts.Contact",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="journal_items",
        verbose_name=_("Socio/Contacto"),
        help_text=_("Contacto asociado a este apunte contable (socio, cliente o proveedor)."),
    )
    partner_name = models.CharField(
        _("Nombre Socio (Legacy)"),
        max_length=255,
        blank=True,
        help_text=_("Campo legacy para preservar datos históricos de texto."),
    )
    label = models.CharField(_("Etiqueta"), max_length=255, blank=True)
    debit = models.DecimalField(
        _("Debe"),
        max_digits=20,
        decimal_places=0,
        default=Decimal("0"),
        validators=[MinValueValidator(0)],
    )
    credit = models.DecimalField(
        _("Haber"),
        max_digits=20,
        decimal_places=0,
        default=Decimal("0"),
        validators=[MinValueValidator(0)],
    )

    class Meta:
        verbose_name = _("Apunte Contable")
        verbose_name_plural = _("Apuntes Contables")
        # MinValueValidator y clean() no corren en bulk_create ni en update: la base es la garantía.
        constraints = [
            models.CheckConstraint(
                condition=models.Q(debit__gte=0), name="journalitem_debit_non_negative"
            ),
            models.CheckConstraint(
                condition=models.Q(credit__gte=0), name="journalitem_credit_non_negative"
            ),
            models.CheckConstraint(
                condition=models.Q(debit=0) | models.Q(credit=0), name="journalitem_single_side"
            ),
        ]

    def clean(self):
        if self.debit > 0 and self.credit > 0:
            raise ValidationError(
                _("Un apunte no puede tener montos en Debe y Haber simultáneamente.")
            )
        if self.account and not self.account.is_selectable:
            raise ValidationError(
                _(
                    "La cuenta %(account)s tiene subcuentas y no es seleccionable para asientos contables."
                ),
                params={"account": self.account},
            )

    def save(self, *args, **kwargs):
        self.clean()
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        super().delete(*args, **kwargs)


class InventoryValuationMethod(models.TextChoices):
    AVERAGE = "AVERAGE", _("Promedio Ponderado")


class AccountingSettings(TimeStampedModel):
    # NOTE: created_at / updated_at heredados de TimeStampedModel (T-14).
    # Default Accounts
    default_receivable_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_receivable",
    )
    default_payable_account = models.ForeignKey(
        Account, on_delete=models.SET_NULL, null=True, blank=True, related_name="settings_payable"
    )
    default_revenue_account = models.ForeignKey(
        Account, on_delete=models.SET_NULL, null=True, blank=True, related_name="settings_revenue"
    )
    default_expense_account = models.ForeignKey(
        Account, on_delete=models.SET_NULL, null=True, blank=True, related_name="settings_expense"
    )
    default_tax_receivable_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_tax_receivable",
    )
    default_tax_payable_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_tax_payable",
    )
    default_uncollectible_expense_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_uncollectible",
        verbose_name=_("Cuenta de Gasto por Incobrabilidad"),
        help_text=_("Cuenta de gasto para castigar deudas incobrables."),
    )

    # Stock Interim Accounts
    stock_input_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_stock_input",
        verbose_name=_("Cuenta de Entrada de Stock (Puente)"),
        help_text=_(
            "Cuenta de Pasivo (ej: Proveedores por Facturar) usada como contrapartida en recepciones."
        ),
    )
    stock_output_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_stock_output",
        verbose_name=_("Cuenta de Salida de Stock (Puente)"),
        help_text=_("Cuenta usada como contrapartida en salidas no facturadas (si aplica)."),
    )

    # Type-Based Inventory Accounts
    storable_inventory_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_storable_inventory",
        verbose_name=_("Inventory Asset - Almacenables (STORABLE)"),
        help_text=_("Cuenta de activo para productos STORABLE (ej: 1.1.03.01)"),
    )

    manufacturable_inventory_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_manufacturable_inventory",
        verbose_name=_("Inventory Asset - Fabricables (MANUFACTURABLE)"),
        help_text=_("Cuenta de activo para productos MANUFACTURABLE (ej: 1.1.03.03)"),
    )

    # Bienes sin control de stock (el antiguo consumible, ADR-0215). Se conserva el nombre
    # del campo: solo cambia qué productos lo usan.
    default_consumable_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_consumable",
        verbose_name=_("Default Expense - Bienes sin control de stock"),
        help_text=_(
            "Cuenta de gasto por defecto para bienes sin control de stock (insumos de oficina, "
            "aseo) - ej: 5.2.05"
        ),
    )

    # COGS (Cost of Goods Sold) Accounts
    merchandise_cogs_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_merchandise_cogs",
        verbose_name=_("Default COGS - Mercaderías (STORABLE)"),
        help_text=_(
            "Cuenta 5.1.01 - Costo de ventas para productos STORABLE comprados para reventa"
        ),
    )

    manufactured_cogs_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_manufactured_cogs",
        verbose_name=_("Default COGS - Fabricados (MANUFACTURABLE)"),
        help_text=_(
            "Cuenta 5.1.02 - Costo de ventas para productos MANUFACTURABLE fabricados internamente"
        ),
    )

    # Service Products Account
    default_service_expense_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_service_expense",
        verbose_name=_("Default Expense - Servicios (SERVICE)"),
        help_text=_(
            "Cuenta de gasto usada por defecto para productos de tipo servicio (ej: 5.1.03)."
        ),
    )

    default_service_revenue_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_service_revenue",
        verbose_name=_("Default Revenue - Servicios (SERVICE)"),
        help_text=_(
            "Cuenta de ingreso usada por defecto para productos de tipo servicio (ej: 4.1.02)."
        ),
    )

    # Adjustment Accounts
    adjustment_income_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_adjustment_income",
        verbose_name=_("Cuenta de Ingreso por Ajuste (Sobrantes)"),
        help_text=_(
            "Cuenta de ingreso para registrar ganancias de inventario (ej: Otros Ingresos)."
        ),
    )
    adjustment_expense_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_adjustment_expense",
        verbose_name=_("Cuenta de Gasto por Ajuste (Mermas)"),
        help_text=_("Cuenta de gasto para registrar mermas o pérdidas de inventario."),
    )
    # initial_inventory_account REMOVED — Inventario Inicial adjustment type was deprecated
    revaluation_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_revaluation",
        verbose_name=_("Cuenta de Revalorización"),
        help_text=_("Cuenta usada para ajustes de costo sin cambio físico en stock."),
    )

    # Reconciliation Difference Accounts
    bank_commission_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_bank_commission",
        verbose_name=_("Cuenta de Comisiones Bancarias"),
        help_text=_("Para justificar diferencias por comisiones"),
    )

    interest_income_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_interest_income",
        verbose_name=_("Cuenta de Intereses Ganados"),
        help_text=_("Para justificar diferencias por intereses"),
    )
    exchange_difference_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_exchange_diff",
        verbose_name=_("Cuenta de Diferencia de Cambio"),
        help_text=_("Para justificar diferencias por tipo de cambio"),
    )
    rounding_adjustment_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_rounding",
        verbose_name=_("Cuenta de Ajuste por Redondeo"),
        help_text=_("Para justificar diferencias de redondeo"),
    )
    terminal_commission_bridge_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_terminal_comm_bridge",
        verbose_name=_("Cuenta puente comisión terminal de cobro"),
        help_text=_("Cuenta de activo/puente para retenciones de comisión sin factura."),
    )
    terminal_iva_bridge_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_terminal_iva_bridge",
        verbose_name=_("Cuenta puente IVA terminal de cobro"),
        help_text=_("Cuenta de activo/puente para el IVA de comisiones sin factura."),
    )
    error_adjustment_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_error_adj",
        verbose_name=_("Cuenta de Ajuste por Error"),
        help_text=_("Para justificar errores de registro"),
    )
    miscellaneous_adjustment_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_misc_adj",
        verbose_name=_("Cuenta de Ajustes Varios"),
        help_text=_("Cuenta por defecto para otros ajustes"),
    )
    tax_withholding_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_tax_withholding",
        verbose_name=_("Cuenta de Retenciones / Impuestos"),
        help_text=_("Cuenta para ajustes de conciliación por retenciones de impuestos."),
    )
    check_portfolio_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_check_portfolio",
        verbose_name=_("Cuenta Cheques en Cartera"),
        help_text=_(
            "Cuenta de activo (documentos por cobrar) donde se registran los cheques de terceros recibidos hasta su depósito/cobro."
        ),
    )
    issued_checks_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_issued_checks",
        verbose_name=_("Cuenta Cheques Girados por Pagar"),
        help_text=_(
            "Cuenta de pasivo donde se registran los cheques propios emitidos hasta su cobro efectivo."
        ),
    )

    # Financial Expense Accounts (F5.1)
    interest_expense_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_interest_expense",
        verbose_name=_("Cuenta de Gasto por Intereses"),
        help_text=_(
            "Cuenta de gasto para intereses pagados de préstamos bancarios y tarjetas de crédito."
        ),
    )
    insurance_expense_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_insurance_expense",
        verbose_name=_("Cuenta de Gasto por Seguros"),
        help_text=_("Cuenta de gasto para seguros de desgravamen/cesantía en préstamos bancarios."),
    )
    interest_payable_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_interest_payable",
        verbose_name=_("Cuenta Intereses por Pagar"),
        help_text=_("Cuenta de pasivo para intereses devengados no pagados (préstamos)."),
    )
    loan_penalty_expense_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_loan_penalty_expense",
        verbose_name=_("Cuenta de Gasto por Mora"),
        help_text=_(
            "Cuenta de gasto para el interés penal (mora) de cuotas vencidas de préstamos."
        ),
    )
    loan_commission_expense_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_loan_commission_expense",
        verbose_name=_("Cuenta de Gasto por Comisiones de Préstamo"),
        help_text=_(
            "Cuenta de gasto para la comisión de apertura cobrada al desembolso de un préstamo."
        ),
    )
    loan_stamp_tax_expense_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_loan_stamp_tax_expense",
        verbose_name=_("Cuenta de Gasto por Impuesto de Timbres"),
        help_text=_(
            "Cuenta de gasto para el impuesto de timbres y estampillas (ITE) cobrado al desembolso."
        ),
    )

    # POS Cash Control Accounts
    pos_cash_difference_gain_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_pos_diff_gain",
        verbose_name=_("Cuenta Ganancia Diferencia Caja POS"),
        help_text=_("Cuenta de ingreso para registrar sobrantes de caja."),
    )
    pos_cash_difference_loss_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_pos_diff_loss",
        verbose_name=_("Cuenta Pérdida Diferencia Caja POS"),
        help_text=_("Cuenta de gasto para registrar faltantes de caja."),
    )

    # Manual POS Cash Movements
    pos_partner_withdrawal_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_pos_withdrawal",
        verbose_name=_("Cuenta Retiro Socio POS"),
        help_text=_("Cuenta para registrar retiros de socios desde el POS."),
    )
    pos_theft_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_pos_theft",
        verbose_name=_("Cuenta Faltante por Robo POS"),
        help_text=_("Cuenta para registrar faltantes por robo detectados en el POS."),
    )
    pos_other_inflow_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_pos_other_inflow",
        verbose_name=_("Cuenta Otros Ingresos POS"),
        help_text=_("Cuenta para otros ingresos de efectivo en el POS."),
    )
    pos_other_outflow_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_pos_other_outflow",
        verbose_name=_("Cuenta Otros Egresos POS"),
        help_text=_("Cuenta para otros egresos de efectivo en el POS."),
    )

    pos_tip_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_pos_tip",
        verbose_name=_("Cuenta Propinas POS"),
        help_text=_("Cuenta para registrar propinas recibidas en el POS."),
    )
    pos_cashback_error_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_pos_cashback",
        verbose_name=_("Cuenta Vuelto Incorrecto POS"),
        help_text=_("Cuenta para registrar diferencias por vueltos incorrectos."),
    )
    pos_counting_error_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_pos_counting",
        verbose_name=_("Cuenta Error de Conteo POS"),
        help_text=_("Cuenta para registrar diferencias por errores de conteo."),
    )
    pos_system_error_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_pos_system_error",
        verbose_name=_("Cuenta Error de Sistema POS"),
        help_text=_("Cuenta para registrar diferencias por errores del sistema."),
    )
    pos_rounding_adjustment_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_pos_rounding",
        verbose_name=_("Cuenta Redondeo POS"),
        help_text=_("Cuenta para registrar diferencias por redondeo en el POS."),
    )

    pos_default_credit_percentage = models.DecimalField(
        _("Crédito Preaprobado POS (%)"),
        max_digits=5,
        decimal_places=2,
        default=0,
        help_text=_(
            "Porcentaje de la venta que se puede asignar como crédito por defecto si el cliente no tiene línea de crédito."
        ),
    )

    # Credit Automation Settings
    credit_auto_block_days = models.IntegerField(
        _("Días de Mora para Auto-Bloqueo"),
        null=True,
        blank=True,
        default=60,
        help_text=_(
            "Días máximos de mora antes de bloquear automáticamente la capacidad de crédito. Dejar en blanco para desactivar el auto-bloqueo."
        ),
    )

    # Advanced Accounting
    default_prepayment_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_prepayments",
        verbose_name=_("Cuenta de Anticipos a Proveedores (Activo)"),
    )
    default_advance_payment_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_advances",
        verbose_name=_("Cuenta de Anticipos de Clientes (Pasivo)"),
    )

    # HR / Payroll Default Accounts
    account_remuneraciones_por_pagar = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_hr_rem_por_pagar",
        verbose_name=_("Cuenta Remuneraciones por Pagar"),
        help_text=_("Pasivo con el trabajador por su sueldo líquido."),
    )
    account_previred_por_pagar = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_hr_previred_por_pagar",
        verbose_name=_("Cuenta Obligaciones Previred por Pagar"),
        help_text=_("Pasivo consolidado para pagos a instituciones previsionales."),
    )
    account_anticipos = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_hr_anticipos",
        verbose_name=_("Cuenta Anticipos de Remuneraciones"),
        help_text=_("Cuenta de activo para registrar adelantos a trabajadores."),
    )
    account_prestamos_trabajadores = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_hr_prestamos",
        verbose_name=_("Cuenta Préstamos a Trabajadores"),
        help_text=_("Cuenta de activo para el capital de préstamos entregados a trabajadores."),
    )
    account_intereses_prestamos = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_hr_intereses",
        verbose_name=_("Cuenta Intereses de Préstamos"),
        help_text=_(
            "Cuenta de ingreso financiero para los intereses cobrados al descontar cuotas."
        ),
    )

    # Inventory Config
    inventory_valuation_method = models.CharField(
        _("Método de Valoración de Inventario"),
        max_length=20,
        choices=InventoryValuationMethod.choices,
        default=InventoryValuationMethod.AVERAGE,
    )

    # Partner / Equity Accounts
    partner_capital_contribution_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_partner_contribution",
        verbose_name=_("Cuenta Aportes de Capital"),
        help_text=_("Cuenta padre de patrimonio para aportes de capital de socios (ej: 3.1.02)."),
    )
    partner_withdrawal_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_partner_withdrawal",
        verbose_name=_("Cuenta Retiros de Socios"),
        help_text=_("Cuenta padre de patrimonio para retiros de socios (ej: 3.1.03)."),
    )
    partner_capital_receivable_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_partner_receivable",
        verbose_name=_("Cuenta por Cobrar Aportes Socios"),
        help_text=_(
            "Cuenta de activo donde se registran las deudas de los socios por capital suscrito no pagado (ej: 1.1.04)."
        ),
    )
    partner_capital_social_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_partner_capital_social",
        verbose_name=_("Cuenta de Capital Social"),
        help_text=_(
            "Cuenta global de patrimonio para el capital social de la empresa (ej: 3.1.01)."
        ),
    )
    partner_provisional_withdrawal_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_partner_prov_withdrawal",
        verbose_name=_("Cuenta Retiros Provisorios"),
        help_text=_(
            "Cuenta padre de patrimonio (contra) para retiros provisorios de socios (ej: 3.1.05)."
        ),
    )
    partner_retained_earnings_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_partner_retained",
        verbose_name=_("Cuenta Utilidades Retenidas"),
        help_text=_("Cuenta de patrimonio para utilidades retenidas (ej: 3.2.01)."),
    )
    partner_current_year_earnings_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_partner_current_earnings",
        verbose_name=_("Cuenta Utilidades del Ejercicio"),
        help_text=_("Cuenta de patrimonio para las utilidades del ejercicio vigente (ej: 3.2.02)."),
    )
    partner_dividends_payable_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_partner_dividends",
        verbose_name=_("Cuenta Dividendos por Pagar"),
        help_text=_(
            "Cuenta de pasivo corriente para dividendos declarados pendientes de pago (ej: 2.1.07)."
        ),
    )

    # DTE Configuration
    allowed_dte_types_emit = models.JSONField(
        _("DTEs Permitidos a Emitir (Ventas/POS)"),
        default=list,
        blank=True,
        help_text=_("Tipos de documentos electrónicos seleccionables en el flujo de venta y POS."),
    )
    allowed_dte_types_receive = models.JSONField(
        _("DTEs Permitidos a Recibir (Compras)"),
        default=list,
        blank=True,
        help_text=_("Tipos de documentos electrónicos seleccionables en el flujo de compras."),
    )

    # Code Format & Hierarchy
    hierarchy_levels = models.PositiveSmallIntegerField(
        _("Niveles de Jerarquía"), default=4, help_text=_("Cantidad total de niveles (2-5).")
    )
    code_separator = models.CharField(
        _("Separador"),
        max_length=1,
        default=".",
        help_text=_("Símbolo usado para separar niveles."),
    )

    # Starting digits for each type
    asset_prefix = models.CharField(_("Prefijo Activos"), max_length=5, default="1")
    liability_prefix = models.CharField(_("Prefijo Pasivos"), max_length=5, default="2")
    equity_prefix = models.CharField(_("Prefijo Patrimonio"), max_length=5, default="3")
    income_prefix = models.CharField(_("Prefijo Ingresos"), max_length=5, default="4")
    expense_prefix = models.CharField(_("Prefijo Gastos"), max_length=5, default="5")

    def save(self, *args, **kwargs):
        is_new = self.pk is None
        old_prefixes = {}
        old_sep = "."

        if not is_new:
            try:
                old_obj = AccountingSettings.objects.get(pk=self.pk)
                old_prefixes = {
                    "ASSET": old_obj.asset_prefix,
                    "LIABILITY": old_obj.liability_prefix,
                    "EQUITY": old_obj.equity_prefix,
                    "INCOME": old_obj.income_prefix,
                    "EXPENSE": old_obj.expense_prefix,
                }
                old_sep = old_obj.code_separator
            except AccountingSettings.DoesNotExist:
                # If get_solo created it but it wasn't saved, it might not exist yet
                pass

        super().save(*args, **kwargs)

        # Invalidate Redis cache on every save
        from core.cache import CACHE_KEY_ACCOUNTING_SETTINGS, invalidate_singleton

        invalidate_singleton(CACHE_KEY_ACCOUNTING_SETTINGS)

        # Trigger mass update if prefixes or separator changed
        new_prefixes = {
            "ASSET": self.asset_prefix,
            "LIABILITY": self.liability_prefix,
            "EQUITY": self.equity_prefix,
            "INCOME": self.income_prefix,
            "EXPENSE": self.expense_prefix,
        }

        prefix_changed = any(old_prefixes.get(t) != new_prefixes.get(t) for t in new_prefixes)
        sep_changed = old_sep != self.code_separator

        if not is_new and (prefix_changed or sep_changed):
            from .models import Account

            # This can be slow, but for a standard COA it's manageable.
            # We trigger mass update by saving root accounts. Their Account.save()
            # handles the recursive update to children.
            roots = Account.objects.filter(parent__isnull=True)
            for root in roots:
                root.code = ""
                root.save()

    @classmethod
    def get_solo(cls):
        from core.cache import CACHE_KEY_ACCOUNTING_SETTINGS, cached_singleton

        return cached_singleton(cls, CACHE_KEY_ACCOUNTING_SETTINGS)

    class Meta:
        verbose_name = _("Configuración Contable")
        verbose_name_plural = _("Configuración Contable")

    # Tax Accounts (F29 Module)
    vat_payable_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_vat_payable",
        verbose_name=_("Cuenta IVA por Pagar"),
        help_text=_("Cuenta 2.1.02.02 - IVA resultante a pagar al SII"),
    )
    vat_carryforward_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_vat_carryforward",
        verbose_name=_("Cuenta IVA Remanente"),
        help_text=_("Cuenta 1.1.04.02 - Crédito fiscal a favor para próximo período"),
    )
    withholding_tax_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_withholding_tax",
        verbose_name=_("Cuenta Retenciones de Impuestos"),
        help_text=_("Cuenta 1.1.04.03 - Retenciones de honorarios (2da categoría)"),
    )
    ppm_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_ppm",
        verbose_name=_("Cuenta PPM por Recuperar"),
        help_text=_("Cuenta 1.1.04.04 - Pagos Provisionales Mensuales"),
    )
    second_category_tax_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_second_category_tax",
        verbose_name=_("Cuenta Impuesto Único 2da Categoría"),
        help_text=_("Cuenta 2.1.02.04 - Impuesto único a los trabajadores por pagar"),
    )
    loan_retention_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_loan_retention",
        verbose_name=_("Cuenta Retención Préstamo Solidario"),
        help_text=_("Cuenta 2.1.02.05 - Retención adicional 3% Préstamo Solidario"),
    )
    ila_tax_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_ila_tax",
        verbose_name=_("Cuenta ILA por Pagar"),
        help_text=_("Cuenta 2.1.02.06 - Impuesto Adicional (Licores, Bebidas, etc.)"),
    )
    vat_withholding_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_vat_withholding",
        verbose_name=_("Cuenta Retención IVA por Pagar"),
        help_text=_("Cuenta 2.1.02.07 - IVA retenido a terceros (Factura de Compra)"),
    )
    default_vat_rate = models.DecimalField(
        _("Tasa de IVA por Defecto"),
        max_digits=5,
        decimal_places=2,
        default=Decimal("19.00"),
        help_text=_("Porcentaje de IVA usado en cálculos generales."),
    )
    correction_income_account = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settings_correction_income",
        verbose_name=_("Cuenta Ingreso por Corrección Monetaria"),
        help_text=_("Cuenta para registrar aumentos de remanente por reajuste"),
    )

    class FormMeta:
        exclude_fields = []  # Sin campos sensibles — cuentas contables FK y parámetros de tasas.

    def __str__(self):
        return "Configuración Contable Global"


# --- Fiscal Year Closing ---


class FiscalYear(models.Model):
    """
    Represents a fiscal year (ejercicio contable).
    Tracks the annual closing process: closing P&L accounts and
    transferring the result to equity.
    """

    # ADR-0091: dates are frozen once closing starts; close/reopen go through actions.
    edit_policy = EditPolicy(
        editable_statuses=frozenset({"OPEN"}),
        is_locked=lambda fy: fy.closing_entry_id is not None,
        deletable=True,
        locked_message="El ejercicio está en cierre o cerrado; reábralo para modificarlo.",
    )

    class Status(models.TextChoices):
        OPEN = "OPEN", _("Abierto")
        CLOSING = "CLOSING", _("En Proceso de Cierre")
        CLOSED = "CLOSED", _("Cerrado")

    year = models.IntegerField(_("Año Fiscal"), unique=True)
    start_date = models.DateField(_("Fecha Inicio"))
    end_date = models.DateField(_("Fecha Fin"))
    status = models.CharField(
        _("Estado"), max_length=20, choices=Status.choices, default=Status.OPEN
    )

    # Closing metadata
    closing_entry = models.OneToOneField(
        "JournalEntry",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="fiscal_year_closing",
        verbose_name=_("Asiento de Cierre"),
    )
    opening_entry = models.OneToOneField(
        "JournalEntry",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="fiscal_year_opening",
        verbose_name=_("Asiento de Apertura"),
    )
    net_result = models.DecimalField(
        _("Resultado Neto"),
        max_digits=20,
        decimal_places=0,
        null=True,
        blank=True,
        help_text=_("Utilidad (+) o Pérdida (-) del ejercicio al momento del cierre."),
    )

    income_statement_snapshot = models.JSONField(
        _("Estado de resultados al cierre"),
        null=True,
        blank=True,
        editable=False,
        help_text=_(
            "Copia congelada del estado de resultados del ejercicio, tomada antes del asiento de cierre. "
            "Se descarta al reabrir el ejercicio."
        ),
    )

    closed_at = models.DateTimeField(_("Cerrado el"), null=True, blank=True)
    closed_by = models.ForeignKey(
        "core.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="closed_fiscal_years",
        verbose_name=_("Cerrado por"),
    )
    notes = models.TextField(_("Notas"), blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    history = HistoricalRecords()

    class Meta:
        ordering = ["-year"]
        verbose_name = _("Ejercicio Fiscal")
        verbose_name_plural = _("Ejercicios Fiscales")
        permissions = [
            ("can_close_fiscal_year", "Puede cerrar ejercicio fiscal"),
            ("can_reopen_fiscal_year", "Puede reabrir ejercicio fiscal"),
        ]

    def __str__(self):
        return f"Ejercicio {self.year} ({self.get_status_display()})"

    @property
    def is_profit(self):
        return self.net_result is not None and self.net_result > 0

    @property
    def is_loss(self):
        return self.net_result is not None and self.net_result < 0


# --- Fiscal Year Account Mapping Snapshot ---


class FiscalYearAccountMapping(models.Model):
    fiscal_year = models.ForeignKey(
        FiscalYear, on_delete=models.CASCADE, related_name="account_mappings"
    )
    account = models.ForeignKey(
        Account, on_delete=models.CASCADE, related_name="fiscal_year_mappings"
    )
    is_category = models.CharField(
        _("Categoría ER (snapshot)"),
        max_length=30,
        choices=ISCategory.choices,
        null=True,
        blank=True,
    )
    bs_category = models.CharField(
        _("Categoría Balance (snapshot)"),
        max_length=30,
        choices=BSCategory.choices,
        null=True,
        blank=True,
    )
    cf_category = models.CharField(
        _("Categoría Flujo Caja (snapshot)"),
        max_length=30,
        choices=CFCategory.choices,
        null=True,
        blank=True,
    )

    class Meta:
        unique_together = [("fiscal_year", "account")]
        indexes = [
            models.Index(fields=["fiscal_year", "account"]),
        ]
        verbose_name = _("Mapeo de cuenta por ejercicio")
        verbose_name_plural = _("Mapeos de cuentas por ejercicio")

    def __str__(self):
        return f"FY{self.fiscal_year.year} - {self.account.code}"


# --- Budgeting Models ---


class Budget(AuditedModel):
    # NOTE: created_at / updated_at heredados de TimeStampedModel (T-14).
    # Budget ya tenía created_at manual — migrado a TimeStampedModel; se añade updated_at.
    name = models.CharField(_("Nombre del Presupuesto"), max_length=255)
    start_date = models.DateField(_("Fecha Inicio"))
    end_date = models.DateField(_("Fecha Fin"))
    description = models.TextField(_("Descripción"), blank=True)

    class FormMeta:
        ui_layout = {
            "tabs": [
                {
                    "id": "main",
                    "label": "General",
                    "fields": ["name", "start_date", "end_date", "description"],
                }
            ]
        }

    class Meta:
        ordering = ["-id"]
        verbose_name = _("Presupuesto")
        verbose_name_plural = _("Presupuestos")

    def __str__(self):
        return f"{self.name} ({self.start_date} - {self.end_date})"


class BudgetItem(TimeStampedModel):
    # NOTE: created_at / updated_at heredados de TimeStampedModel (T-14).
    budget = models.ForeignKey(Budget, on_delete=models.CASCADE, related_name="items")
    account = models.ForeignKey(Account, on_delete=models.CASCADE, related_name="budget_items")
    year = models.IntegerField(_("Año"), default=2024)
    month = models.IntegerField(_("Mes"), default=1, help_text="Mes del presupuesto (1-12)")
    amount = models.DecimalField(
        _("Monto Presupuestado"), max_digits=20, decimal_places=0, validators=[MinValueValidator(0)]
    )

    class FormMeta:
        ui_layout = {
            "tabs": [
                {
                    "id": "main",
                    "label": "General",
                    "fields": ["budget", "account", "year", "month", "amount"],
                }
            ]
        }

    class Meta:
        unique_together = ["budget", "account", "year", "month"]
        verbose_name = _("Item de Presupuesto")
        verbose_name_plural = _("Items de Presupuesto")

    def __str__(self):
        return f"{self.budget.name} - {self.account.name} ({self.year}/{self.month}): {self.amount}"


# --- Fiscal Year Closing Checklist ---


class ClosingChecklistTemplate(models.Model):
    class Category(models.TextChoices):
        RECONCILIATION = "RECONCILIATION", _("Conciliación")
        VALUATION = "VALUATION", _("Valorización")
        ADJUSTMENT = "ADJUSTMENT", _("Ajuste")
        DOCUMENT = "DOCUMENT", _("Documentación")
        OTHER = "OTHER", _("Otro")

    code = models.SlugField(unique=True)
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    category = models.CharField(max_length=30, choices=Category.choices)
    is_required = models.BooleanField(default=True)
    order = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(
        _("Activa"),
        default=True,
        db_index=True,
        help_text=_(
            "Desactivar para archivar la plantilla de cierre; "
            "los cierres históricos la siguen referenciando."
        ),
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["order", "code"]
        verbose_name = _("Plantilla de Item de Cierre")
        verbose_name_plural = _("Plantillas de Items de Cierre")

    def __str__(self):
        return self.name


class ClosingChecklistInstance(models.Model):
    fiscal_year = models.ForeignKey(
        FiscalYear, on_delete=models.CASCADE, related_name="checklist_instances"
    )
    template = models.ForeignKey(
        ClosingChecklistTemplate, on_delete=models.CASCADE, related_name="instances"
    )
    is_completed = models.BooleanField(default=False)
    completed_at = models.DateTimeField(null=True, blank=True)
    completed_by = models.ForeignKey(
        "core.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="completed_checklist_items",
    )
    notes = models.TextField(blank=True)

    class Meta:
        unique_together = [["fiscal_year", "template"]]
        verbose_name = _("Item de Checklist de Cierre")
        verbose_name_plural = _("Items de Checklist de Cierre")

    def __str__(self):
        return f"{self.fiscal_year} - {self.template.name}: {'✓' if self.is_completed else '○'}"


class FiscalYearClosingChecklist(models.Model):
    fiscal_year = models.OneToOneField(
        FiscalYear, on_delete=models.CASCADE, related_name="closing_checklist"
    )
    items = models.JSONField(default=list)
    is_mandatory = models.BooleanField(default=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    completed_by = models.ForeignKey(
        "core.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="completed_fiscal_year_checklists",
    )

    class Meta:
        verbose_name = _("Checklist de Cierre de Ejercicio")
        verbose_name_plural = _("Checklists de Cierre de Ejercicio")

    def __str__(self):
        return f"Checklist {self.fiscal_year}"


# ── RCV (SII vía SimpleAPI) ──────────────────────────────────────────────────

_RCV_AMOUNT = {"max_digits": 14, "decimal_places": 0, "default": 0}


class RCVSettings(TimeStampedModel):
    """Configuración singleton de la importación del Registro de Compras y Ventas."""

    company_rut = models.CharField(_("RUT empresa"), max_length=12, blank=True)
    user_rut = models.CharField(_("RUT usuario SII"), max_length=12, blank=True)
    sii_password_encrypted = models.TextField(_("Clave SII (cifrada)"), blank=True)
    enabled = models.BooleanField(_("Importación automática"), default=False)
    interval_days = models.PositiveSmallIntegerField(
        _("Cada cuántos días"),
        default=7,
        validators=[MinValueValidator(1), MaxValueValidator(60)],
    )
    run_hour = models.PositiveSmallIntegerField(
        _("Hora de ejecución"),
        default=6,
        validators=[MinValueValidator(0), MaxValueValidator(23)],
    )
    include_purchases = models.BooleanField(_("Incluir compras"), default=True)
    include_sales = models.BooleanField(_("Incluir ventas"), default=True)
    fiscal_match_start_date = models.DateField(
        _("Cuadrar desde"),
        null=True,
        blank=True,
        help_text=_("Sin fecha no se cuadra nada. Los documentos anteriores no se evalúan."),
    )
    terminal_match_window_minutes = models.PositiveSmallIntegerField(
        _("Ventana de cuadre del terminal (minutos)"),
        default=15,
        validators=[MinValueValidator(1), MaxValueValidator(240)],
    )

    class Meta:
        verbose_name = _("Configuración de Importación RCV")
        verbose_name_plural = _("Configuración de Importación RCV")

    class FormMeta:
        exclude_fields = ["sii_password_encrypted"]

    def __str__(self):
        return "Configuración de Importación RCV"

    def save(self, *args, **kwargs):
        self.pk = 1  # Force singleton
        super().save(*args, **kwargs)
        from core.cache import CACHE_KEY_RCV_SETTINGS, invalidate_singleton

        invalidate_singleton(CACHE_KEY_RCV_SETTINGS)

    @classmethod
    def get_settings(cls):
        from core.cache import CACHE_KEY_RCV_SETTINGS, cached_singleton

        return cached_singleton(cls, CACHE_KEY_RCV_SETTINGS)

    def set_sii_password(self, plain: str) -> None:
        """Cifra la clave SII. Llamar save() aparte."""
        from core.crypto import encrypt_secret

        self.sii_password_encrypted = encrypt_secret(plain) if plain else ""

    def get_sii_password(self) -> str:
        from core.crypto import decrypt_secret

        token = self.sii_password_encrypted
        return decrypt_secret(token) if token else ""

    @property
    def has_sii_password(self) -> bool:
        return bool(self.sii_password_encrypted)


class RCVApiKey(TimeStampedModel):
    """API key de SimpleAPI, cifrada en reposo.

    El cupo lo controla SimpleAPI: ``exhausted_until`` se fija solo cuando la API
    responde que la key no tiene cupo (o la rechaza).
    """

    label = models.CharField(_("Etiqueta"), max_length=60, blank=True)
    key_encrypted = models.TextField(_("API key (cifrada)"))
    key_last4 = models.CharField(_("Últimos 4"), max_length=4, blank=True)
    is_active = models.BooleanField(_("Activa"), default=True)
    exhausted_until = models.DateField(_("Sin cupo hasta"), null=True, blank=True)
    last_used_at = models.DateTimeField(_("Último uso"), null=True, blank=True)
    last_error = models.TextField(_("Último error"), blank=True)

    class Meta:
        verbose_name = _("API key RCV")
        verbose_name_plural = _("API keys RCV")
        ordering = ["id"]

    class FormMeta:
        exclude_fields = ["key_encrypted"]

    def __str__(self):
        return self.label or self.masked_key

    def set_key(self, plain: str) -> None:
        """Cifra la key y fija key_last4. Llamar save() aparte."""
        from core.crypto import encrypt_secret

        self.key_encrypted = encrypt_secret(plain) if plain else ""
        self.key_last4 = plain[-4:] if plain else ""

    def get_key(self) -> str:
        from core.crypto import decrypt_secret

        return decrypt_secret(self.key_encrypted) if self.key_encrypted else ""

    @property
    def masked_key(self) -> str:
        return "••••-" + self.key_last4


class RCVImport(TimeStampedModel):
    """Una consulta al RCV: período + dirección."""

    class Direction(models.TextChoices):
        PURCHASES = "PURCHASES", _("Compras")
        SALES = "SALES", _("Ventas")

    class Trigger(models.TextChoices):
        SCHEDULED = "SCHEDULED", _("Automática")
        MANUAL = "MANUAL", _("Manual")

    class Status(models.TextChoices):
        QUEUED = "QUEUED", _("En cola")
        RUNNING = "RUNNING", _("En curso")
        SUCCESS = "SUCCESS", _("Exitosa")
        FAILED = "FAILED", _("Fallida")

    direction = models.CharField(_("Tipo"), max_length=10, choices=Direction.choices)
    year = models.PositiveSmallIntegerField(_("Año"))
    month = models.PositiveSmallIntegerField(_("Mes"))
    trigger = models.CharField(_("Origen"), max_length=10, choices=Trigger.choices)
    status = models.CharField(
        _("Estado"), max_length=10, choices=Status.choices, default=Status.QUEUED
    )
    triggered_by = models.ForeignKey(
        "core.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
        verbose_name=_("Disparada por"),
    )
    started_at = models.DateTimeField(_("Inicio"), null=True, blank=True)
    finished_at = models.DateTimeField(_("Fin"), null=True, blank=True)
    error_code = models.CharField(_("Código de error"), max_length=20, blank=True)
    error_message = models.TextField(_("Mensaje de error"), blank=True)
    warnings = models.JSONField(_("Advertencias"), default=list, blank=True)
    received_count = models.PositiveIntegerField(_("Recibidos"), default=0)
    created_count = models.PositiveIntegerField(_("Creados"), default=0)
    updated_count = models.PositiveIntegerField(_("Actualizados"), default=0)
    missing_count = models.PositiveIntegerField(_("Ausentes"), default=0)
    contacts_created_count = models.PositiveIntegerField(_("Contactos creados"), default=0)
    api_key = models.ForeignKey(
        RCVApiKey,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
        verbose_name=_("API key"),
    )
    raw_response = models.JSONField(_("Respuesta cruda"), default=dict, blank=True)

    class Meta:
        verbose_name = _("Importación RCV")
        verbose_name_plural = _("Importaciones RCV")
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["direction", "year", "month", "status"],
                name="rcvimport_dir_per_st_idx",
            ),
        ]

    @property
    def display_id(self) -> str:
        from core.prefix_registry import EntityPrefix

        return f"{EntityPrefix.RCV_IMPORT}-{self.id}"

    def __str__(self):
        return f"RCV {self.get_direction_display()} {self.period} [{self.status}]"

    @property
    def period(self) -> str:
        return f"{self.year:04d}{self.month:02d}"


class RCVImportAttempt(TimeStampedModel):
    """Cada petición HTTP de una importación; base del conteo de cupo."""

    class Outcome(models.TextChoices):
        OK = "OK", _("Correcto")
        QUOTA_EXHAUSTED = "QUOTA_EXHAUSTED", _("Cupo agotado")
        RATE_LIMITED = "RATE_LIMITED", _("Límite de frecuencia")
        AUTH_KEY = "AUTH_KEY", _("API key inválida")
        AUTH_SII = "AUTH_SII", _("Credenciales SII inválidas")
        TRANSIENT = "TRANSIENT", _("Error transitorio")
        OTHER = "OTHER", _("Otro")

    rcv_import = models.ForeignKey(
        RCVImport,
        on_delete=models.CASCADE,
        related_name="attempts",
        verbose_name=_("Importación"),
    )
    api_key = models.ForeignKey(
        RCVApiKey,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="attempts",
        verbose_name=_("API key"),
    )
    http_status = models.PositiveSmallIntegerField(_("Estado HTTP"), null=True, blank=True)
    outcome = models.CharField(_("Resultado"), max_length=20, choices=Outcome.choices)
    duration_ms = models.PositiveIntegerField(_("Duración (ms)"), default=0)
    error_message = models.TextField(_("Mensaje de error"), blank=True)
    rate_limit_remaining = models.IntegerField(_("Cupo restante"), null=True, blank=True)

    class Meta:
        verbose_name = _("Intento de Importación RCV")
        verbose_name_plural = _("Intentos de Importación RCV")
        ordering = ["id"]

    def __str__(self):
        return f"Intento {self.rcv_import_id} [{self.outcome}]"


class RCVImportSummary(TimeStampedModel):
    """Fila de resumen por tipo de documento, tal como la vio una importación."""

    rcv_import = models.ForeignKey(
        RCVImport,
        on_delete=models.CASCADE,
        related_name="summaries",
        verbose_name=_("Importación"),
    )
    dte_type = models.PositiveSmallIntegerField(_("Tipo DTE"))
    dte_type_label = models.CharField(_("Descripción tipo DTE"), max_length=120, blank=True)
    document_count = models.PositiveIntegerField(_("Documentos"), default=0)
    exempt_amount = models.DecimalField(_("Exento"), **_RCV_AMOUNT)
    net_amount = models.DecimalField(_("Neto"), **_RCV_AMOUNT)
    vat_recoverable = models.DecimalField(_("IVA recuperable"), **_RCV_AMOUNT)
    vat_common_use = models.DecimalField(_("IVA uso común"), **_RCV_AMOUNT)
    vat_non_recoverable = models.DecimalField(_("IVA no recuperable"), **_RCV_AMOUNT)
    total_amount = models.DecimalField(_("Total"), **_RCV_AMOUNT)
    status = models.CharField(_("Estado"), max_length=30, blank=True)
    has_detail = models.BooleanField(_("Tiene detalle"), default=False)
    detail_count = models.PositiveIntegerField(_("Documentos en detalle"), default=0)
    detail_total = models.DecimalField(_("Total del detalle"), **_RCV_AMOUNT)

    class Meta:
        verbose_name = _("Resumen de Importación RCV")
        verbose_name_plural = _("Resúmenes de Importación RCV")
        ordering = ["dte_type"]

    def __str__(self):
        return f"Resumen {self.rcv_import_id} tipo {self.dte_type}"


class RCVDocument(TimeStampedModel):
    """Documento del detalle del RCV (compra o venta) importado del SII."""

    direction = models.CharField(_("Tipo"), max_length=10, choices=RCVImport.Direction.choices)
    company_rut = models.CharField(_("RUT empresa"), max_length=12)
    period = models.CharField(_("Período"), max_length=6)
    dte_type = models.PositiveSmallIntegerField(_("Tipo DTE"))
    dte_type_label = models.CharField(_("Descripción tipo DTE"), max_length=120, blank=True)
    folio = models.BigIntegerField(_("Folio"))
    counterparty_rut = models.CharField(_("RUT contraparte"), max_length=12, blank=True)
    counterparty_name = models.CharField(_("Razón social contraparte"), max_length=255, blank=True)
    issue_date = models.DateField(_("Fecha de emisión"))
    received_at = models.DateTimeField(_("Fecha de recepción"), null=True, blank=True)
    acknowledged_at = models.DateTimeField(_("Fecha de acuse"), null=True, blank=True)
    operation_type = models.CharField(_("Tipo de operación"), max_length=60, blank=True)
    status = models.CharField(_("Estado"), max_length=60, blank=True)
    acknowledgement = models.CharField(_("Acuse de recibo"), max_length=60, blank=True)
    service_indicator = models.PositiveSmallIntegerField(
        _("Indicador de servicio"), null=True, blank=True
    )
    exempt_amount = models.DecimalField(_("Exento"), **_RCV_AMOUNT)
    net_amount = models.DecimalField(_("Neto"), **_RCV_AMOUNT)
    vat_amount = models.DecimalField(_("IVA"), **_RCV_AMOUNT)
    vat_recoverable = models.DecimalField(_("IVA recuperable"), **_RCV_AMOUNT)
    vat_non_recoverable = models.DecimalField(_("IVA no recuperable"), **_RCV_AMOUNT)
    total_amount = models.DecimalField(_("Total"), **_RCV_AMOUNT)
    other_taxes_total = models.DecimalField(_("Otros impuestos"), **_RCV_AMOUNT)
    reference_dte_type = models.PositiveSmallIntegerField(
        _("Tipo DTE referenciado"), null=True, blank=True
    )
    reference_folio = models.CharField(_("Folio referenciado"), max_length=30, blank=True)
    raw = models.JSONField(_("Registro original"), default=dict, blank=True)
    first_import = models.ForeignKey(
        RCVImport,
        on_delete=models.PROTECT,
        related_name="+",
        verbose_name=_("Primera importación"),
    )
    last_import = models.ForeignKey(
        RCVImport,
        on_delete=models.PROTECT,
        related_name="+",
        verbose_name=_("Última importación"),
    )
    missing_since_import = models.ForeignKey(
        RCVImport,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
        verbose_name=_("Ausente desde"),
    )

    fiscal_match = models.ForeignKey(
        "tax.FiscalMatch",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="rcv_documents",
        verbose_name=_("Grupo de cuadre"),
    )

    class Meta:
        verbose_name = _("Documento RCV")
        verbose_name_plural = _("Documentos RCV")
        ordering = ["-issue_date", "-folio"]
        constraints = [
            models.UniqueConstraint(
                fields=["company_rut", "direction", "dte_type", "folio", "counterparty_rut"],
                name="rcvdocument_natural_key_uniq",
            ),
        ]
        indexes = [
            models.Index(fields=["direction", "period"], name="rcvdoc_dir_period_idx"),
            models.Index(fields=["direction", "issue_date"], name="rcvdoc_dir_issue_idx"),
        ]

    def __str__(self):
        return f"{self.dte_type}-{self.folio} ({self.counterparty_rut})"

    @property
    def display_id(self) -> str:
        """Código interno: el folio se repite entre emisores."""
        from core.prefix_registry import EntityPrefix

        return f"{EntityPrefix.RCV_DOCUMENT}-{self.id}"


class RCVImportDocument(TimeStampedModel):
    """Qué hizo una importación RCV con cada documento.

    ``RCVDocument`` solo recuerda la primera y la última importación que lo trajo. Las
    importaciones anteriores a esta tabla no tienen filas.
    """

    class Outcome(models.TextChoices):
        CREATED = "CREATED", _("Nuevo")
        UPDATED = "UPDATED", _("Actualizado")
        UNCHANGED = "UNCHANGED", _("Sin cambios")
        MISSING = "MISSING", _("Faltante")

    rcv_import = models.ForeignKey(
        RCVImport,
        on_delete=models.CASCADE,
        related_name="import_documents",
        verbose_name=_("Importación"),
    )
    document = models.ForeignKey(
        RCVDocument,
        on_delete=models.CASCADE,
        related_name="+",
        verbose_name=_("Documento"),
    )
    outcome = models.CharField(_("Resultado"), max_length=10, choices=Outcome.choices)

    class Meta:
        verbose_name = _("Documento de una Importación RCV")
        verbose_name_plural = _("Documentos de una Importación RCV")
        constraints = [
            models.UniqueConstraint(
                fields=["rcv_import", "document"], name="uniq_rcvimportdocument"
            ),
        ]

    def __str__(self):
        return f"{self.rcv_import_id}·{self.document_id} {self.outcome}"
