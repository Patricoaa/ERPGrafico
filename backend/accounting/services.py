from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import models, transaction
from django.utils import timezone

from core.prefix_registry import EntityPrefix
from inventory.product_traits import tracks_stock

from .glosa_builder import GlosaBuilder, Roles
from .models import (
    Account,
    AccountingSettings,
    AccountType,
    Budget,
    BudgetItem,
    JournalEntry,
    JournalEntrySequence,
    JournalItem,
)


def balance_affecting_statuses():
    return JournalEntry.balance_affecting_statuses()


def toggle_completed_checklist_item(instance, data, user):
    is_completed = data.get("is_completed")
    if is_completed is None:
        raise ValidationError("El campo 'is_completed' es requerido.")
    instance.is_completed = bool(is_completed)
    instance.completed_at = timezone.now() if instance.is_completed else None
    instance.completed_by = user if instance.is_completed else None
    instance.notes = data.get("notes", instance.notes)
    instance.save()
    return instance


class JournalEntryService:
    @staticmethod
    @transaction.atomic
    def post_entry(entry: JournalEntry):
        """
        Validates and posts a Journal Entry.
        """
        if entry.status != JournalEntry.State.DRAFT:
            raise ValidationError("Solo se pueden publicar asientos en borrador.")

        # Validate lines
        if entry.items.count() < 2:
            raise ValidationError("El asiento debe tener al menos dos apuntes.")

        # Validate balance
        entry.check_balance()

        # Update state
        entry.status = JournalEntry.State.POSTED
        entry.save()

        # Here we could update denormalized balances if we had them.
        return entry

    @staticmethod
    @transaction.atomic
    def void(entry: JournalEntry):
        """
        Anula un asiento conservando su fila, su número y sus líneas; deja de afectar saldos.

        Con las referencias hace lo mismo que hacía borrarlo: si un documento lo protege no se anula
        (ProtectedError) y las referencias opcionales quedan vacías.
        """
        relations = [
            rel
            for rel in JournalEntry._meta.related_objects
            if rel.related_model not in (JournalEntry, JournalItem)
        ]
        references = [
            (rel, rel.related_model._base_manager.filter(**{rel.field.name: entry}))
            for rel in relations
        ]
        for rel, referencing in references:
            if rel.on_delete is models.PROTECT and referencing.exists():
                raise models.ProtectedError(
                    f"No se puede anular el asiento {entry.display_id}: otro documento lo usa.",
                    set(referencing),
                )
        for rel, referencing in references:
            if rel.on_delete is models.SET_NULL:
                referencing.update(**{rel.field.name: None})

        if entry.status != JournalEntry.State.CANCELLED:
            entry.status = JournalEntry.State.CANCELLED
            entry.save()
        return entry

    @staticmethod
    @transaction.atomic
    def discard(entry: JournalEntry):
        """
        Descarta un asiento recién creado que no llegó a usarse y devuelve su número. Solo para la
        misma transacción que lo creó; cualquier otro asiento se anula con `void`.
        """
        sequence = JournalEntrySequence.lock()
        if entry.number != str(sequence.last_number):
            raise ValidationError("Solo se puede descartar el último asiento numerado.")
        JournalEntry.objects.filter(pk=entry.pk).delete()
        sequence.last_number -= 1
        sequence.save(update_fields=["last_number", "updated_at"])

    @staticmethod
    @transaction.atomic
    def reverse_entry(
        entry: JournalEntry, description=None, allow_automatic=False, reversal_date=None
    ):
        """
        Mirrors a posted entry. An annulment is dated today (default); pass `reversal_date`
        when the reversal must cancel the original inside its own period.
        """
        if entry.status not in [JournalEntry.State.POSTED, JournalEntry.State.CLOSED]:
            raise ValidationError("Solo se pueden reversar asientos publicados o cerrados.")

        if not entry.is_manual and not allow_automatic:
            raise ValidationError(
                "No se puede revertir un asiento generado automáticamente. "
                "Use el proceso de anulación del documento origen."
            )

        if JournalEntry.objects.filter(reversal_of=entry).exists():
            raise ValidationError("Este asiento ya fue revertido.")

        from django.utils import timezone

        # 1. Create reversal entry linked to original
        reversal = JournalEntry.objects.create(
            date=reversal_date or timezone.localdate(),
            description=description or GlosaBuilder.build_reversal(entry.description),
            status=JournalEntry.State.DRAFT,
            reversal_of=entry,
            is_manual=False,
        )

        # 2. Mirror items
        for item in entry.items.all():
            JournalItem.objects.create(
                entry=reversal,
                account=item.account,
                partner=item.partner,
                label=GlosaBuilder.item_reversal(
                    item.label.split(":")[0] if ":" in item.label else item.label,
                    doc_ref=reversal.id,
                ),
                debit=item.credit,
                credit=item.debit,
            )

        # 3. Validate
        if not reversal.items.exists():
            raise ValidationError("El asiento de reversión debe tener al menos un apunte.")
        reversal.check_balance()

        # 4. Set as REVERSAL (affects balances like POSTED/CLOSED)
        reversal.status = JournalEntry.State.REVERSAL
        reversal.save()

        return reversal

    @staticmethod
    def create_entry(data, items_data):
        """
        Creates a JournalEntry and its items.
        data: dict for JournalEntry fields
        items_data: list of dicts for JournalItem fields
        """
        with transaction.atomic():
            entry = JournalEntry.objects.create(**data)
            for item in items_data:
                # Handle account (could be ID or Account instance)
                account_val = item.pop("account", None)
                if account_val:
                    # Coerce empty string FK values to None
                    for fk_field in ("partner",):
                        if fk_field in item and not item[fk_field]:
                            item[fk_field] = None
                    if hasattr(account_val, "id"):
                        JournalItem.objects.create(entry=entry, account=account_val, **item)
                    else:
                        JournalItem.objects.create(entry=entry, account_id=account_val, **item)
            return entry

    @staticmethod
    @transaction.atomic
    def update_entry(entry, data, items_data=None):
        from .models import JournalItem

        for key, value in data.items():
            setattr(entry, key, value)
        entry.save()

        if items_data is not None:
            entry.items.all().delete()
            for item in items_data:
                account_val = item.pop("account", None)
                if account_val:
                    for fk_field in ("partner",):
                        if fk_field in item and not item[fk_field]:
                            item[fk_field] = None
                    if hasattr(account_val, "id"):
                        JournalItem.objects.create(entry=entry, account=account_val, **item)
                    else:
                        JournalItem.objects.create(entry=entry, account_id=account_val, **item)
        return entry

    @staticmethod
    def validate_editable(entry):
        if entry.status != "DRAFT":
            raise ValidationError("Solo editar en Borrador.")


class AccountingService:
    @staticmethod
    @transaction.atomic
    def populate_ifrs_coa():
        """
        Populates a robust standard IFRS Chart of Accounts and configures defaults.
        """
        from .models import BSCategory, CFCategory, ISCategory

        coa_data = [
            # CODE, NAME, TYPE, PARENT, IS_CAT, CF_CAT, BS_CAT
            # 1.1 Current Assets
            (
                "1.1",
                "Activos Corrientes",
                AccountType.ASSET,
                None,
                None,
                None,
                BSCategory.CURRENT_ASSET,
            ),
            (
                "1.1.01",
                "Efectivo y Equivalentes",
                AccountType.ASSET,
                "1.1",
                None,
                CFCategory.OPERATING,
                None,
            ),
            ("1.1.01.01", "Caja General", AccountType.ASSET, "1.1.01", None, None, None),
            ("1.1.01.02", "Banco Principal", AccountType.ASSET, "1.1.01", None, None, None),
            ("1.1.01.03", "Banco de Chile", AccountType.ASSET, "1.1.01", None, None, None),
            ("1.1.01.04", "Caja Recepción", AccountType.ASSET, "1.1.01", None, None, None),
            # ADR-0038: Cuenta puente para Cheques en Cartera (ASSET).
            # Sibling de 1.1.01.16 (Puente TUU); sub-cuenta 50 (reservada)
            # para no chocar con cajas (11-15), bancos (20-22) ni 16 TUU.
            ("1.1.01.50", "Cheques en Cartera", AccountType.ASSET, "1.1.01", None, None, None),
            (
                "1.1.02",
                "Deudores Comerciales",
                AccountType.ASSET,
                "1.1",
                None,
                CFCategory.OPERATING,
                None,
            ),
            ("1.1.02.01", "Clientes Locales", AccountType.ASSET, "1.1.02", None, None, None),
            ("1.1.02.02", "Anticipos a Proveedores", AccountType.ASSET, "1.1.02", None, None, None),
            (
                "1.1.02.03",
                "Anticipos de Remuneraciones",
                AccountType.ASSET,
                "1.1.02",
                None,
                None,
                None,
            ),
            (
                "1.1.03",
                "Inventarios",
                AccountType.ASSET,
                "1.1",
                None,
                CFCategory.OPERATING,
                BSCategory.INVENTORY,
            ),
            (
                "1.1.03.01",
                "Mercaderías / Productos Terminados",
                AccountType.ASSET,
                "1.1.03",
                None,
                None,
                None,
            ),
            (
                "1.1.03.02",
                "Materias Primas y Suministros",
                AccountType.ASSET,
                "1.1.03",
                None,
                None,
                None,
            ),
            (
                "1.1.03.03",
                "Inventario de Productos Fabricables",
                AccountType.ASSET,
                "1.1.03",
                None,
                None,
                None,
            ),
            (
                "1.1.04",
                "Impuestos por Recuperar",
                AccountType.ASSET,
                "1.1",
                None,
                CFCategory.OPERATING,
                None,
            ),
            ("1.1.04.01", "IVA Crédito Fiscal", AccountType.ASSET, "1.1.04", None, None, None),
            (
                "1.1.04.02",
                "IVA Remanente (Crédito Fiscal)",
                AccountType.ASSET,
                "1.1.04",
                None,
                None,
                None,
            ),
            (
                "1.1.04.03",
                "Retenciones de Impuestos (Activo)",
                AccountType.ASSET,
                "1.1.04",
                None,
                None,
                None,
            ),
            ("1.1.04.04", "PPM por Recuperar", AccountType.ASSET, "1.1.04", None, None, None),
            (
                "1.1.05",
                "Cuentas por Cobrar Socios",
                AccountType.ASSET,
                "1.1",
                None,
                CFCategory.FINANCING,
                None,
            ),
            (
                "1.1.05.01",
                "Capital por Cobrar (Activo)",
                AccountType.ASSET,
                "1.1.05",
                None,
                None,
                None,
            ),
            (
                "1.1.06",
                "Cuentas Puente Activo",
                AccountType.ASSET,
                "1.1",
                None,
                CFCategory.UNMAPPED,
                None,
            ),
            (
                "1.1.06.01",
                "Salida de Stock (Pendiente de Facturar)",
                AccountType.ASSET,
                "1.1.06",
                None,
                CFCategory.UNMAPPED,
                None,
            ),
            (
                "1.1.06.02",
                "Comisiones Terminal (Puente)",
                AccountType.ASSET,
                "1.1.06",
                None,
                CFCategory.UNMAPPED,
                None,
            ),
            (
                "1.1.06.03",
                "IVA Comisiones Terminal (Puente)",
                AccountType.ASSET,
                "1.1.06",
                None,
                CFCategory.UNMAPPED,
                None,
            ),
            # 1.2 Non-Current Assets
            (
                "1.2",
                "Activos No Corrientes",
                AccountType.ASSET,
                None,
                None,
                None,
                BSCategory.NON_CURRENT_ASSET,
            ),
            (
                "1.2.01",
                "Propiedades, Planta y Equipo",
                AccountType.ASSET,
                "1.2",
                None,
                CFCategory.INVESTING,
                None,
            ),
            ("1.2.01.01", "Maquinaria y Equipos", AccountType.ASSET, "1.2.01", None, None, None),
            ("1.2.01.02", "Vehículos", AccountType.ASSET, "1.2.01", None, None, None),
            ("1.2.01.03", "Equipos Computacionales", AccountType.ASSET, "1.2.01", None, None, None),
            (
                "1.2.02",
                "Depreciación Acumulada",
                AccountType.ASSET,
                "1.2",
                None,
                None,  # Contra-asset — NOT a cash flow adjustment. Use 5.2.27 Gasto por Depreciación instead.
                None,
            ),
            (
                "1.2.02.01",
                "Depreciación Acumulada PPE",
                AccountType.ASSET,
                "1.2.02",
                None,
                None,
                None,
            ),
            # 2.1 Current Liabilities
            (
                "2.1",
                "Pasivos Corrientes",
                AccountType.LIABILITY,
                None,
                None,
                None,
                BSCategory.CURRENT_LIABILITY,
            ),
            (
                "2.1.01",
                "Cuentas por Pagar Comerciales",
                AccountType.LIABILITY,
                "2.1",
                None,
                CFCategory.OPERATING,
                None,
            ),
            ("2.1.01.01", "Proveedores Locales", AccountType.LIABILITY, "2.1.01", None, None, None),
            (
                "2.1.01.02",
                "Anticipos de Clientes",
                AccountType.LIABILITY,
                "2.1.01",
                None,
                None,
                None,
            ),
            (
                "2.1.02",
                "Obligaciones por Impuestos",
                AccountType.LIABILITY,
                "2.1",
                None,
                CFCategory.OPERATING,
                None,
            ),
            ("2.1.02.01", "IVA Débito Fiscal", AccountType.LIABILITY, "2.1.02", None, None, None),
            (
                "2.1.02.02",
                "IVA por Pagar (Neto)",
                AccountType.LIABILITY,
                "2.1.02",
                None,
                None,
                None,
            ),
            (
                "2.1.02.03",
                "Retenciones Honorarios por Pagar",
                AccountType.LIABILITY,
                "2.1.02",
                None,
                None,
                None,
            ),
            (
                "2.1.02.04",
                "Impuesto Único 2da Categoría",
                AccountType.LIABILITY,
                "2.1.02",
                None,
                None,
                None,
            ),
            (
                "2.1.02.05",
                "Retención Préstamo Solidario",
                AccountType.LIABILITY,
                "2.1.02",
                None,
                None,
                None,
            ),
            (
                "2.1.02.06",
                "Impuesto Adicional (ILA) por Pagar",
                AccountType.LIABILITY,
                "2.1.02",
                None,
                None,
                None,
            ),
            (
                "2.1.02.07",
                "Retención IVA por Pagar",
                AccountType.LIABILITY,
                "2.1.02",
                None,
                None,
                None,
            ),
            (
                "2.1.02.08",
                "Ajuste Conciliación - Retenciones",
                AccountType.LIABILITY,
                "2.1.02",
                None,
                None,
                None,
            ),
            (
                "2.1.03",
                "Obligaciones Laborales",
                AccountType.LIABILITY,
                "2.1",
                None,
                CFCategory.OPERATING,
                None,
            ),
            (
                "2.1.03.01",
                "Remuneraciones por Pagar",
                AccountType.LIABILITY,
                "2.1.03",
                None,
                None,
                None,
            ),
            (
                "2.1.03.02",
                "Leyes Sociales por Pagar",
                AccountType.LIABILITY,
                "2.1.03",
                None,
                None,
                None,
            ),
            (
                "2.1.04",
                "Pasivos Financieros",
                AccountType.LIABILITY,
                "2.1",
                None,
                CFCategory.FINANCING,
                None,
            ),
            (
                "2.1.04.01",
                "Intereses por Pagar (Devengados)",
                AccountType.LIABILITY,
                "2.1.04",
                None,
                None,
                None,
            ),
            (
                "2.1.04.02",
                "Tarjetas de Crédito por Pagar (Pasivo)",
                AccountType.LIABILITY,
                "2.1.04",
                None,
                None,
                None,
            ),
            # ADR-0038: Grupo y cuenta puente para Cheques Girados por Pagar (LIABILITY).
            # 2.1.05 (grupo) entre 2.1.04 (Pasivos Financieros) y 2.1.06 (Cuentas
            # Puente Pasivo). 2.1.05.01 es la hoja operativa que AccountingSettings
            # expone al operador.
            (
                "2.1.05",
                "Pasivos por Cheques Girados",
                AccountType.LIABILITY,
                "2.1",
                None,
                CFCategory.FINANCING,
                None,
            ),
            (
                "2.1.05.01",
                "Cheques Girados por Pagar",
                AccountType.LIABILITY,
                "2.1.05",
                None,
                None,
                None,
            ),
            (
                "2.1.06",
                "Cuentas Puente Pasivo",
                AccountType.LIABILITY,
                "2.1",
                None,
                CFCategory.OPERATING,
                None,
            ),
            (
                "2.1.06.01",
                "Entrada de Stock (Pendiente de Recibir Factura)",
                AccountType.LIABILITY,
                "2.1.06",
                None,
                None,
                None,
            ),
            (
                "2.1.07",
                "Dividendos por Pagar (Pasivo)",
                AccountType.LIABILITY,
                "2.1",
                None,
                CFCategory.FINANCING,
                None,
            ),
            # 2.2 Non-Current Liabilities
            (
                "2.2",
                "Pasivos No Corrientes",
                AccountType.LIABILITY,
                None,
                None,
                None,
                BSCategory.NON_CURRENT_LIABILITY,
            ),
            (
                "2.2.01",
                "Préstamos Bancarios Largo Plazo",
                AccountType.LIABILITY,
                "2.2",
                None,
                CFCategory.FINANCING,
                None,
            ),
            # 3. Patrimonio
            ("3", "Patrimonio Neto", AccountType.EQUITY, None, None, None, BSCategory.EQUITY),
            ("3.1", "Capital Pagado", AccountType.EQUITY, "3", None, CFCategory.FINANCING, None),
            (
                "3.1.01",
                "Capital Social (Cuenta Maestra)",
                AccountType.EQUITY,
                "3.1",
                None,
                None,
                None,
            ),
            ("3.1.02", "Aportes de Capital", AccountType.EQUITY, "3.1", None, None, None),
            ("3.1.03", "Retiros de Socios", AccountType.EQUITY, "3.1", None, None, None),
            (
                "3.1.05",
                "Retiros Provisorios de Socios",
                AccountType.EQUITY,
                "3.1",
                None,
                None,
                None,
            ),
            (
                "3.1.06",
                "Utilidades del Ejercicio (Distribuciones)",
                AccountType.EQUITY,
                "3.1",
                None,
                None,
                None,
            ),
            ("3.2", "Reservas y Ganancias", AccountType.EQUITY, "3", None, None, None),
            (
                "3.2.01",
                "Utilidades Retenidas (Consolidada)",
                AccountType.EQUITY,
                "3.2",
                None,
                None,
                None,
            ),
            ("3.3", "Resultados en Suspensión", AccountType.EQUITY, "3", None, None, None),
            ("3.4", "Resultado Ejercicio Actual", AccountType.EQUITY, "3", None, None, None),
            (
                "3.4.01",
                "Utilidad del Ejercicio Actual",
                AccountType.EQUITY,
                "3.4",
                None,
                None,
                None,
            ),
            # 4.1 Ordinary Activities Revenue
            (
                "4.1",
                "Ingresos de Actividades Ordinarias",
                AccountType.INCOME,
                None,
                ISCategory.REVENUE,
                None,
                None,
            ),
            ("4.1.01", "Venta de Productos", AccountType.INCOME, "4.1", None, None, None),
            ("4.1.02", "Venta de Servicios", AccountType.INCOME, "4.1", None, None, None),
            ("4.1.03", "Ingresos por Suscripciones", AccountType.INCOME, "4.1", None, None, None),
            (
                "4.2",
                "Otros Ingresos",
                AccountType.INCOME,
                None,
                ISCategory.NON_OPERATING_REVENUE,
                None,
                None,
            ),
            (
                "4.2.01",
                "Ajuste de Precios / Otros Ingresos",
                AccountType.INCOME,
                "4.2",
                None,
                None,
                None,
            ),
            (
                "4.2.02",
                "Ganancia por Ajuste de Inventario",
                AccountType.INCOME,
                "4.2",
                None,
                None,
                None,
            ),
            ("4.2.03", "Intereses Ganados", AccountType.INCOME, "4.2", None, None, None),
            (
                "4.2.04",
                "Diferencia de Cambio (Ganancia)",
                AccountType.INCOME,
                "4.2",
                None,
                None,
                None,
            ),
            ("4.2.05", "Otros Ingresos POS", AccountType.INCOME, "4.2", None, None, None),
            ("4.2.06", "Propinas POS", AccountType.INCOME, "4.2", None, None, None),
            (
                "4.2.07",
                "Ingreso por Corrección Monetaria",
                AccountType.INCOME,
                "4.2",
                None,
                None,
                None,
            ),
            ("4.2.08", "Revalorización de Stock", AccountType.INCOME, "4.2", None, None, None),
            (
                "4.2.09",
                "Otros Ingresos Operativos (POS)",
                AccountType.INCOME,
                "4.2",
                None,
                None,
                None,
            ),
            # 5.1 Cost of Sales
            (
                "5.1",
                "Costo de Ventas",
                AccountType.EXPENSE,
                None,
                ISCategory.COST_OF_SALES,
                None,
                None,
            ),
            (
                "5.1.01",
                "Costo de Mercaderías Vendidas",
                AccountType.EXPENSE,
                "5.1",
                None,
                None,
                None,
            ),
            (
                "5.1.02",
                "Costo de Productos Fabricados",
                AccountType.EXPENSE,
                "5.1",
                None,
                None,
                None,
            ),
            (
                "5.1.03",
                "Costo de Servicios Prestados",
                AccountType.EXPENSE,
                "5.1",
                None,
                None,
                None,
            ),
            ("5.1.04", "Costo por Suscripciones", AccountType.EXPENSE, "5.1", None, None, None),
            (
                "5.2",
                "Gastos de Administración y Ventas",
                AccountType.EXPENSE,
                None,
                ISCategory.OPERATING_EXPENSE,
                None,
                None,
            ),
            ("5.2.01", "Sueldos y Remuneraciones", AccountType.EXPENSE, "5.2", None, None, None),
            (
                "5.2.01.01",
                "Sueldo Base y Gratificaciones",
                AccountType.EXPENSE,
                "5.2.01",
                None,
                None,
                None,
            ),
            (
                "5.2.01.02",
                "Cotizaciones Previsionales Patronales",
                AccountType.EXPENSE,
                "5.2.01",
                None,
                None,
                None,
            ),
            ("5.2.02", "Arriendos", AccountType.EXPENSE, "5.2", None, None, None),
            (
                "5.2.03",
                "Servicios Básicos (Agua, Luz, Tel)",
                AccountType.EXPENSE,
                "5.2",
                None,
                None,
                None,
            ),
            ("5.2.04", "Honorarios Profesionales", AccountType.EXPENSE, "5.2", None, None, None),
            (
                "5.2.05",
                "Materiales y Suministros Consumibles",
                AccountType.EXPENSE,
                "5.2",
                None,
                None,
                None,
            ),
            ("5.2.06", "Gastos Generales", AccountType.EXPENSE, "5.2", None, None, None),
            (
                "5.2.07",
                "Pérdida por Ajuste de Inventario",
                AccountType.EXPENSE,
                "5.2",
                None,
                None,
                None,
            ),
            ("5.2.08", "Publicidad y Propaganda", AccountType.EXPENSE, "5.2", None, None, None),
            ("5.2.09", "Seguros", AccountType.EXPENSE, "5.2", None, None, None),
            ("5.2.10", "Comisiones Bancarias", AccountType.EXPENSE, "5.2", None, None, None),
            ("5.2.11", "Ajuste por Redondeo", AccountType.EXPENSE, "5.2", None, None, None),
            ("5.2.12", "Ajuste por Error", AccountType.EXPENSE, "5.2", None, None, None),
            (
                "5.2.13",
                "Comisión Tarjeta / Transbank",
                AccountType.EXPENSE,
                "5.2",
                None,
                None,
                None,
            ),
            ("5.2.14", "Faltante por Robo", AccountType.EXPENSE, "5.2", None, None, None),
            ("5.2.15", "Otros Egresos POS", AccountType.EXPENSE, "5.2", None, None, None),
            (
                "5.2.16",
                "Redondeo y Vueltos POS (Ajuste)",
                AccountType.EXPENSE,
                "5.2",
                None,
                None,
                None,
            ),
            (
                "5.2.17",
                "Errores de Conteo y Sistema POS",
                AccountType.EXPENSE,
                "5.2",
                None,
                None,
                None,
            ),
            (
                "5.2.18",
                "Asignaciones y Bonos No Imponibles",
                AccountType.EXPENSE,
                "5.2",
                None,
                None,
                None,
            ),
            (
                "5.2.20",
                "Gasto por Mora / Penalizaciones",
                AccountType.EXPENSE,
                "5.2",
                None,
                None,
                None,
            ),
            (
                "5.2.21",
                "Gasto por Comisión de Apertura",
                AccountType.EXPENSE,
                "5.2",
                None,
                None,
                None,
            ),
            (
                "5.2.22",
                "Gasto por Impuesto de Timbres (ITE)",
                AccountType.EXPENSE,
                "5.2",
                None,
                None,
                None,
            ),
            (
                "5.2.23",
                "Otros Egresos Operativos (POS)",
                AccountType.EXPENSE,
                "5.2",
                None,
                None,
                None,
            ),
            ("5.2.24", "Error de Vuelto POS", AccountType.EXPENSE, "5.2", None, None, None),
            ("5.2.25", "Error de Sistema POS", AccountType.EXPENSE, "5.2", None, None, None),
            ("5.2.26", "Gasto Incobrabilidad", AccountType.EXPENSE, "5.2", None, None, None),
            (
                "5.2.27",
                "Gasto por Depreciación y Amortización",
                AccountType.EXPENSE,
                "5.2",
                None,
                CFCategory.DEP_AMORT,  # Non-cash expense — reversed back into Operating Cash Flow
                None,
            ),
            ("5.2.99", "Otros Gastos Varios", AccountType.EXPENSE, "5.2", None, None, None),
            # 5.3 Non-Operating Expenses
            (
                "5.3",
                "Otros Gastos (No Operacionales)",
                AccountType.EXPENSE,
                None,
                ISCategory.NON_OPERATING_EXPENSE,
                None,
                None,
            ),
            (
                "5.3.01",
                "Gastos Financieros / Intereses",
                AccountType.EXPENSE,
                "5.3",
                None,
                None,
                None,
            ),
            (
                "5.3.02",
                "Diferencia de Cambio (Pérdida)",
                AccountType.EXPENSE,
                "5.3",
                None,
                None,
                None,
            ),
            # 5.4 Income Tax
            (
                "5.4",
                "Impuesto a la Renta",
                AccountType.EXPENSE,
                None,
                ISCategory.TAX_EXPENSE,
                None,
                None,
            ),
            (
                "5.4.01",
                "Gasto Impuesto a la Renta (Provisionado)",
                AccountType.EXPENSE,
                "5.4",
                None,
                None,
                None,
            ),
        ]

        created_count = 0
        for code, name, type_code, parent_code, is_cat, cf_cat, bs_cat in coa_data:
            parent = None
            if parent_code:
                parent = Account.objects.filter(code=parent_code).first()

            # Propagate categories from parent if not explicitly set in coa_data
            if parent:
                if is_cat is None:
                    is_cat = parent.is_category
                if cf_cat is None:
                    cf_cat = parent.cf_category
                if bs_cat is None:
                    bs_cat = parent.bs_category

            account, created = Account.objects.get_or_create(
                code=code,
                defaults={
                    "name": name,
                    "account_type": type_code,
                    "parent": parent,
                    "is_category": is_cat,
                    "cf_category": cf_cat,
                    "bs_category": bs_cat,
                    "is_reconcilable": True if code.count(".") >= 2 else False,
                },
            )
            if created:
                created_count += 1
            else:
                # Update categories for existing accounts to ensure consistency with propagation
                account.is_category = is_cat
                account.cf_category = cf_cat
                account.bs_category = bs_cat
                account.save()

        # 2. Configure ALL System Defaults
        settings, _ = AccountingSettings.objects.get_or_create()

        # Helper to get account by code
        def get_acc(code):
            return Account.objects.filter(code=code).first()

        # Mapping dictionary for settings fields
        mapping = {
            "default_receivable_account": "1.1.02.01",
            "default_payable_account": "2.1.01.01",
            "default_revenue_account": "4.1.01",
            "default_expense_account": "5.2.06",
            "default_tax_receivable_account": "1.1.04.01",
            "default_tax_payable_account": "2.1.02.01",
            "default_uncollectible_expense_account": "5.2.26",
            "partner_capital_social_account": "3.1.01",
            "partner_capital_contribution_account": "3.1.02",
            "partner_withdrawal_account": "3.1.03",
            "partner_provisional_withdrawal_account": "3.1.05",
            "partner_retained_earnings_account": "3.2.01",
            "partner_current_year_earnings_account": "3.4.01",
            "partner_dividends_payable_account": "2.1.07",
            "partner_capital_receivable_account": "1.1.05.01",
            # Cuentas de inventario
            "storable_inventory_account": "1.1.03.01",
            "manufacturable_inventory_account": "1.1.03.03",
            "default_consumable_account": "5.2.05",
            "merchandise_cogs_account": "5.1.01",
            "manufactured_cogs_account": "5.1.02",
            "stock_input_account": "2.1.06.01",
            "stock_output_account": "1.1.06.01",
            "default_service_expense_account": "5.1.03",
            "default_service_revenue_account": "4.1.02",
            "default_prepayment_account": "1.1.02.02",
            "default_advance_payment_account": "2.1.01.02",
            # POS Mappings
            "pos_cash_difference_gain_account": "4.2.05",
            "pos_cash_difference_loss_account": "5.2.15",
            "pos_theft_account": "5.2.14",
            "pos_partner_withdrawal_account": "3.1.03",
            "pos_other_inflow_account": "4.2.09",
            "pos_other_outflow_account": "5.2.23",
            "pos_tip_account": "4.2.06",
            "pos_cashback_error_account": "5.2.24",
            "pos_counting_error_account": "5.2.17",
            "pos_system_error_account": "5.2.25",
            "pos_rounding_adjustment_account": "5.2.16",
            # Terminal Bridge
            "terminal_commission_bridge_account": "1.1.06.02",
            "terminal_iva_bridge_account": "1.1.06.03",
            # F29 Tax Module
            "vat_payable_account": "2.1.02.02",
            "vat_carryforward_account": "1.1.04.02",
            "withholding_tax_account": "2.1.02.03",
            "ppm_account": "1.1.04.04",
            "second_category_tax_account": "2.1.02.04",
            "loan_retention_account": "2.1.02.05",
            "ila_tax_account": "2.1.02.06",
            "vat_withholding_account": "2.1.02.07",
            "correction_income_account": "4.2.07",
            # Inventory Adjustments (Missing)
            "adjustment_income_account": "4.2.02",  # Ganancia por Ajuste de Inventario (needs creation)
            "adjustment_expense_account": "5.2.07",  # Pérdida por Ajuste de Inventario (needs creation)
            # initial_inventory_account removed — field deprecated
            "revaluation_account": "4.2.08",
            # Treasury Reconciliation (Missing)
            "bank_commission_account": "5.2.10",
            "interest_income_account": "4.2.03",  # Intereses Ganados (needs creation)
            "exchange_difference_account": "4.2.04",  # Diferencia de Cambio (needs creation)
            "rounding_adjustment_account": "5.2.11",
            "error_adjustment_account": "5.2.12",
            "miscellaneous_adjustment_account": "5.2.99",  # Otros Gastos Varios (needs creation)
            "tax_withholding_account": "2.1.02.08",
            # F5.1 — Financial expense accounts (ADR-0036)
            "interest_expense_account": "5.3.01",
            "insurance_expense_account": "5.2.09",
            "interest_payable_account": "2.1.04.01",
            "loan_penalty_expense_account": "5.2.20",
            "loan_commission_expense_account": "5.2.21",
            "loan_stamp_tax_expense_account": "5.2.22",
            # ADR-0038 — Check portfolio / issued checks (puente ASSET y LIABILITY).
            # El signal post_save de AccountingSettings detecta la transición
            # None → algo y crea las TreasuryAccount puente (CHEQUES-CARTERA /
            # CHEQUES-GIRADOS) idempotentemente.
            "check_portfolio_account": "1.1.01.50",
            "issued_checks_account": "2.1.05.01",
            # HR / Payroll accounts
            "account_remuneraciones_por_pagar": "2.1.03.01",
            "account_previred_por_pagar": "2.1.03.02",
            "account_anticipos": "1.1.02.03",
        }

        for field, code in mapping.items():
            account = get_acc(code)
            if account:
                setattr(settings, field, account)

        settings.save()

        return f"Plan de cuentas IFRS robusto cargado. {created_count} nuevas cuentas creadas. Mapeos de configuración actualizados (Contabilidad)."

    @staticmethod
    def get_or_create_current_settings():
        from core.cache import load_singleton

        return load_singleton(AccountingSettings)

    @staticmethod
    def validate_account_deletion(account):
        from .selectors import balance_affecting_statuses

        if account.journal_items.filter(entry__status__in=balance_affecting_statuses()).exists():
            raise ValidationError(
                "No se puede eliminar una cuenta con movimientos contables asociados."
            )


class AccountingMapper:
    """
    Centralized mapper to generate standard Accounting Entries (JournalItems)
    from business entities (Orders, Deliveries, etc).
    """

    @staticmethod
    def get_entries_for_sale_order(order, settings):
        """
        SaleOrder: Receivable (Dr) vs Revenue (Cr) + Tax (Cr)
        """
        receivable_account = settings.default_receivable_account
        if not receivable_account:
            raise ValidationError("Falta configuración de cuenta por cobrar.")

        revenue_gross_grouping = {}  # Account -> Gross Amount
        for line in order.lines.all():
            rev_acc = line.product.get_income_account or settings.default_revenue_account
            if not rev_acc:
                raise ValidationError(
                    f"Falta configurar cuenta de ingresos para el producto {line.product.code}."
                )
            revenue_gross_grouping[rev_acc] = (
                revenue_gross_grouping.get(rev_acc, Decimal("0.00")) + line.subtotal
            )

        doc_id = order.display_id
        customer_name = order.customer.name

        items = [
            {
                "account": receivable_account,
                "debit": order.total,
                "credit": Decimal("0.00"),
                "partner": order.customer,
                "partner_name": customer_name,
                "label": GlosaBuilder.item(Roles.CXC, customer_name, doc_id),
            },
        ]

        # Distribute Total Net across accounts based on Gross grouping
        # This ensures Sum(Revenue) == total_net, preventing rounding imbalances
        total_net_remaining = order.total_net
        accounts = list(revenue_gross_grouping.items())

        tax_divisor = Decimal("1") + (settings.default_vat_rate / Decimal("100.00"))

        for i, (acc, gross_amount) in enumerate(accounts):
            if i == len(accounts) - 1:
                # Last account takes the remainder to ensure exact match
                net_amount = total_net_remaining
            else:
                # Calculate Net for this bucket: Gross / tax_divisor
                net_amount = (gross_amount / tax_divisor).quantize(
                    Decimal("1"), rounding="ROUND_HALF_UP"
                )

            if net_amount != 0:
                items.append(
                    {
                        "account": acc,
                        "debit": Decimal("0.00"),
                        "credit": net_amount,
                        "label": GlosaBuilder.item(Roles.INGRESO, "Productos", doc_id),
                    }
                )
                total_net_remaining -= net_amount

        if order.total_tax > 0:
            tax_acc = settings.default_tax_payable_account
            items.append(
                {
                    "account": tax_acc,
                    "debit": Decimal("0.00"),
                    "credit": order.total_tax,
                    "label": GlosaBuilder.item(Roles.IVA_DEBITO, doc_ref=doc_id),
                }
            )

        description = GlosaBuilder.build(GlosaBuilder.VENTA, doc_id, customer_name, order.total)
        return description, f"{EntityPrefix.SALE_ORDER}-{order.id}", items

    @staticmethod
    def get_entries_for_purchase_order(order, settings):
        """
        PurchaseOrder: Stock Input Bridge (Cr) vs Expense/Inventory (Dr) + Tax (Dr)
        """
        payable_account = settings.default_payable_account
        # For Orders we usually use the "Stock Input Bridge" or direct inventory
        clearing_account = settings.stock_input_account or settings.default_payable_account

        if not payable_account or not clearing_account:
            raise ValidationError("Falta configuración de cuentas para Compras.")

        doc_id = order.display_id
        supplier_name = order.supplier.name

        items = [
            {
                "account": payable_account,
                "debit": Decimal("0.00"),
                "credit": order.total,
                "partner": order.supplier,
                "partner_name": supplier_name,
                "label": GlosaBuilder.item(Roles.CXP, supplier_name, doc_id),
            },
            {
                "account": clearing_account,
                "debit": order.total_net,
                "credit": Decimal("0.00"),
                "label": GlosaBuilder.item(Roles.PUENTE_RECEPCION, doc_ref=doc_id),
            },
        ]

        if order.total_tax > 0:
            tax_acc = (
                settings.default_tax_receivable_account
            )  # For Purchases it is Usually Receivable (IVA Crédito)
            items.append(
                {
                    "account": tax_acc,
                    "debit": order.total_tax,
                    "credit": Decimal("0.00"),
                    "label": GlosaBuilder.item(Roles.IVA_CREDITO, doc_ref=doc_id),
                }
            )

        description = GlosaBuilder.build(GlosaBuilder.COMPRA, doc_id, supplier_name, order.total)
        return description, f"{EntityPrefix.PURCHASE_ORDER}-{order.id}", items

    @staticmethod
    def get_entries_for_delivery(delivery, settings):
        """
        SaleDelivery: Inventory (Cr) vs COGS (Dr)
        """
        from decimal import Decimal

        debits = {}  # account object -> amount (for COGS)
        credits = {}  # account object -> amount (for Inventory)

        for line in delivery.lines.all():
            if line.total_cost <= 0:
                continue

            product = line.product

            # Inventory Account Credit
            # If it's a manufacturable product without direct inventory tracking, we credit the components used.
            if not product.track_inventory and product.strategy.requires_manufacturing_profile:
                # Check if this product has a work order (advanced manufacturing)
                # If so, the cost was already expensed during OT finalization
                if line.sale_line.work_orders.filter(status="FINISHED").exists():
                    # Cost was already expensed during OT finalization
                    # Skip accounting entry creation to avoid duplication
                    continue

            # COGS Account (always from finished product)
            cogs_account = product.get_expense_account or settings.default_expense_account
            if not cogs_account:
                raise ValidationError(
                    f"Falta configuración de cuenta de costo/gasto para el producto {product.internal_code}."
                )

            # Add to groupings (Debits)
            debits[cogs_account] = debits.get(cogs_account, Decimal("0.00")) + line.total_cost

            if not product.track_inventory and product.strategy.requires_manufacturing_profile:
                # Continue with existing BOM explosion logic for express manufacturing
                from inventory.services import UoMService
                from production.models import BillOfMaterials

                active_bom = BillOfMaterials.objects.filter(product=product, active=True).first()

                if active_bom:
                    line_total_accounted = Decimal("0.00")
                    bom_lines = list(active_bom.lines.all())

                    if not bom_lines:
                        # Fallback if BOM has no lines
                        inventory_account = product.get_asset_account
                        if not inventory_account:
                            raise ValidationError(
                                f"Falta configuración de cuenta de inventario para el producto {product.internal_code}."
                            )
                        credits[inventory_account] = (
                            credits.get(inventory_account, Decimal("0.00")) + line.total_cost
                        )
                        continue

                    for bom_line in bom_lines:
                        component = bom_line.component
                        # Calculate component's contribution to cost (same logic as SalesService.confirm_delivery)
                        comp_qty = line.base_quantity * bom_line.quantity
                        try:
                            base_comp_qty = UoMService.convert_quantity(
                                comp_qty, from_uom=bom_line.uom, to_uom=component.uom
                            )
                        except ValidationError:
                            # Incompatible UoMs, skip but the cost will be missing from credits
                            continue

                        comp_cost = (base_comp_qty * component.cost_price).quantize(Decimal("0.01"))

                        # Asset account for this specific component
                        comp_inventory_account = component.get_asset_account
                        if not comp_inventory_account:
                            raise ValidationError(
                                f"Falta configuración de cuenta de inventario para el componente {component.internal_code}."
                            )

                        credits[comp_inventory_account] = (
                            credits.get(comp_inventory_account, Decimal("0.00")) + comp_cost
                        )
                        line_total_accounted += comp_cost

                    # Adjustment for rounding to ensure it matches exactly line.total_cost
                    diff = line.total_cost - line_total_accounted
                    if diff != 0:
                        last_comp = bom_lines[-1].component
                        last_acc = last_comp.get_asset_account
                        credits[last_acc] = credits.get(last_acc, Decimal("0.00")) + diff
                else:
                    # No active BOM, fallback to finished product's inventory account
                    inventory_account = product.get_asset_account
                    if not inventory_account:
                        raise ValidationError(
                            f"Falta configuración de cuenta de inventario para el producto {product.internal_code}."
                        )
                    credits[inventory_account] = (
                        credits.get(inventory_account, Decimal("0.00")) + line.total_cost
                    )
            else:
                # Standard case (Tracked Inventory or Service with explicit cost)
                inventory_account = product.get_asset_account
                if not inventory_account:
                    raise ValidationError(
                        f"Falta configuración de cuenta de inventario para el producto {product.internal_code}."
                    )
                credits[inventory_account] = (
                    credits.get(inventory_account, Decimal("0.00")) + line.total_cost
                )

        doc_id = delivery.display_id
        partner = delivery.sale_order.customer.name

        if not debits:
            # No cost to record (e.g., manufacturable products without BOM)
            description = GlosaBuilder.build(
                f"{GlosaBuilder.COSTO_DE_VENTA} (Diferido)", doc_id, partner, delivery.total_cost
            )
            return description, f"{EntityPrefix.SALE_DELIVERY}-{delivery.id}", []

        items = []
        # Create summarized items
        for account, amount in debits.items():
            items.append(
                {
                    "account": account,
                    "debit": amount,
                    "credit": Decimal("0.00"),
                    "label": GlosaBuilder.item(Roles.COSTO_VENTA, doc_ref=doc_id),
                }
            )

        for account, amount in credits.items():
            items.append(
                {
                    "account": account,
                    "debit": Decimal("0.00"),
                    "credit": amount,
                    "label": GlosaBuilder.item(Roles.INVENTARIO, doc_ref=doc_id),
                }
            )

        description = GlosaBuilder.build(
            GlosaBuilder.COSTO_DE_VENTA, doc_id, partner, delivery.total_cost
        )
        return description, f"{EntityPrefix.SALE_DELIVERY}-{delivery.id}", items

    @staticmethod
    def get_entries_for_sale_invoice(invoice, settings):
        """
        Sale Invoice: Receivable (Dr) vs Revenue (Cr) + Tax (Cr)
        Modified to support tax-exempt documents (no IVA)
        """
        order = invoice.sale_order
        receivable_account = settings.default_receivable_account
        if not receivable_account:
            raise ValidationError("Falta configuración de cuenta por cobrar.")

        revenue_gross_grouping = {}  # Account -> Gross Amount
        # ADR-0081: la factura se contabiliza por sus propias líneas (legacy: líneas de la orden)
        invoice_lines = list(invoice.lines.select_related("product"))
        for line in invoice_lines or order.lines.all():
            if line.product is None:
                rev_acc = settings.default_revenue_account
            else:
                rev_acc = line.product.get_income_account or settings.default_revenue_account
            if not rev_acc:
                raise ValidationError(
                    f"Falta configurar cuenta de ingresos para el producto {getattr(line.product, 'code', '')}."
                )
            revenue_gross_grouping[rev_acc] = (
                revenue_gross_grouping.get(rev_acc, Decimal("0.00")) + line.subtotal
            )

        doc_id = invoice.display_id
        customer_name = order.customer.name

        items = [
            {
                "account": receivable_account,
                "debit": invoice.total,
                "credit": Decimal("0.00"),
                "partner": order.customer,
                "partner_name": customer_name,
                "label": GlosaBuilder.item(Roles.CXC, customer_name, doc_id),
            },
        ]

        # Check if document is tax-exempt
        is_tax_exempt = invoice.is_tax_exempt

        if is_tax_exempt:
            # Tax-exempt documents: Total = Net (no IVA separation)
            for acc, gross_amount in revenue_gross_grouping.items():
                if gross_amount != 0:
                    items.append(
                        {
                            "account": acc,
                            "debit": Decimal("0.00"),
                            "credit": gross_amount,
                            "label": GlosaBuilder.item(
                                Roles.INGRESO, f"Exenta {invoice.number or ''}", doc_id
                            ),
                        }
                    )
        else:
            # Standard taxable documents: Separate Net and IVA
            # Distribute Total Net across accounts based on Gross grouping
            total_net_remaining = invoice.total_net
            accounts = list(revenue_gross_grouping.items())
            tax_divisor = Decimal("1") + (settings.default_vat_rate / Decimal("100.00"))

            for i, (acc, gross_amount) in enumerate(accounts):
                if i == len(accounts) - 1:
                    # Last account takes the remainder
                    net_amount = total_net_remaining
                else:
                    net_amount = (gross_amount / tax_divisor).quantize(
                        Decimal("1"), rounding="ROUND_HALF_UP"
                    )

                if net_amount != 0:
                    items.append(
                        {
                            "account": acc,
                            "debit": Decimal("0.00"),
                            "credit": net_amount,
                            "label": GlosaBuilder.item(Roles.INGRESO, doc_ref=doc_id),
                        }
                    )
                    total_net_remaining -= net_amount

            # Add IVA only for taxable documents
            if invoice.total_tax > 0:
                tax_acc = settings.default_tax_payable_account
                items.append(
                    {
                        "account": tax_acc,
                        "debit": Decimal("0.00"),
                        "credit": invoice.total_tax,
                        "label": GlosaBuilder.item(Roles.IVA_DEBITO, doc_ref=doc_id),
                    }
                )

        description = GlosaBuilder.build(
            GlosaBuilder.VENTA,
            doc_id,
            customer_name,
            invoice.total,
            extra=[f"Pedido {order.display_id}"],
        )
        return description, f"{invoice.dte_type[:3]}-{order.number}", items

    @staticmethod
    def get_entries_for_purchase_bill(invoice, settings):
        """
        Purchase Bill: Payable (Cr) vs Clearing (Dr) + Tax (Dr) or Capitalized Tax (Dr)
        Modified to support tax-exempt documents (no IVA)
        """
        order = invoice.purchase_order
        payable_account = settings.default_payable_account
        stock_input_account = settings.stock_input_account
        tax_account = settings.default_tax_receivable_account

        if not payable_account or not stock_input_account:
            raise ValidationError("Falta configuración de cuentas para Factura de Compra.")

        doc_id = invoice.display_id
        supplier_name = order.supplier.name

        items = [
            {
                "account": payable_account,
                "debit": Decimal("0.00"),
                "credit": invoice.total,
                "partner": order.supplier,
                "partner_name": supplier_name,
                "label": GlosaBuilder.item(Roles.CXP, supplier_name, doc_id),
            },
            {
                "account": stock_input_account,
                "debit": invoice.total_net,
                "credit": Decimal("0.00"),
                "label": GlosaBuilder.item(Roles.PUENTE_RECEPCION, doc_ref=doc_id),
            },
        ]

        # Handle Taxes vs Capitalization
        is_tax_exempt = invoice.is_tax_exempt
        is_boleta = invoice.dte_type == "BOLETA"

        if not is_tax_exempt:
            if is_boleta:
                # BOLETAS: Tax follows product cost flow — each strategy's
                # get_asset_account() or get_expense_account() determines destination.
                if invoice.total_tax > 0:
                    tax_by_account: dict[int, dict] = {}

                    # ADR-0081: líneas de la factura (legacy: líneas de la orden)
                    for line in list(invoice.lines.select_related("product")) or order.lines.all():
                        line_tax = (line.subtotal * (line.tax_rate / Decimal("100.0"))).quantize(
                            Decimal("1"), rounding="ROUND_HALF_UP"
                        )
                        if line_tax > 0 and getattr(line, "product", None) is not None:
                            strategy = line.product.strategy
                            account = strategy.get_asset_account(line.product)
                            if account is not None:
                                label = GlosaBuilder.item(Roles.IVA_CAPITALIZADO, doc_ref=doc_id)
                            else:
                                account = (
                                    strategy.get_expense_account(line.product)
                                    or settings.default_expense_account
                                )
                                label = GlosaBuilder.item(Roles.IVA_NO_RECUPERABLE, doc_ref=doc_id)
                            if account:
                                key = account.pk
                                if key not in tax_by_account:
                                    tax_by_account[key] = {
                                        "account": account,
                                        "debit": Decimal("0"),
                                        "label": label,
                                    }
                                tax_by_account[key]["debit"] += line_tax

                    for entry in tax_by_account.values():
                        if entry["debit"] > 0:
                            items.append(entry)
            else:
                # FACTURAS: Record VAT as tax receivable
                if invoice.total_tax > 0 and tax_account:
                    items.append(
                        {
                            "account": tax_account,
                            "debit": invoice.total_tax,
                            "credit": Decimal("0.00"),
                            "label": GlosaBuilder.item(Roles.IVA_CREDITO, doc_ref=doc_id),
                        }
                    )

        description = GlosaBuilder.build(
            GlosaBuilder.COMPRA,
            doc_id,
            supplier_name,
            invoice.total,
            extra=[f"OC {order.display_id}"],
        )
        return description, f"{EntityPrefix.INVOICE_COMPRA}-{invoice.id}", items

    @staticmethod
    def get_entries_for_receipt(receipt, settings):
        """
        Purchase Receipt: Inventory (Dr) vs Stock Input Bridge (Cr)
        """
        order = receipt.purchase_order
        stock_input_account = settings.stock_input_account

        if not stock_input_account:
            raise ValidationError("Falta configuración de cuenta puente de entrada de stock.")

        doc_id = receipt.display_id
        supplier_name = order.supplier.name

        items = []
        total_amount = Decimal("0.00")
        for line in receipt.lines.all():
            # ADR-0215: by attribute — a good without stock tracking is an expense.
            if not tracks_stock(line.product):
                target_account = line.product.get_expense_account
            else:
                target_account = line.product.get_asset_account

            if not target_account:
                continue

            line_total = line.total_cost
            total_amount += line_total

            if tracks_stock(line.product):
                role = f"{Roles.INVENTARIO}: {line.product.code}"
            elif not line.product.strategy.supports_returns:
                role = f"{Roles.GASTO}: {line.product.code} (Servicio)"
            else:
                role = f"{Roles.GASTO}: {line.product.code} (Consumible)"

            items.append(
                {
                    "account": target_account,
                    "debit": line_total,
                    "credit": Decimal("0.00"),
                    "label": role,
                }
            )

        if total_amount > 0:
            items.append(
                {
                    "account": stock_input_account,
                    "debit": Decimal("0.00"),
                    "credit": total_amount,
                    "label": GlosaBuilder.item(Roles.PUENTE_RECEPCION, doc_ref=doc_id),
                }
            )

        description = GlosaBuilder.build(
            GlosaBuilder.RECEPCION,
            doc_id,
            supplier_name,
            total_amount,
            extra=[f"OC {order.display_id}"],
        )
        return description, f"{EntityPrefix.PURCHASE_RECEIPT}-{receipt.id}", items


class BudgetService:
    @staticmethod
    def get_variance_report(budget: Budget, year: int, month: int):
        """
        Calculates a highly detailed variance report comparing a selected month and YTD
        against the budget definitions. Returns a hierarchical account tree.
        """
        from calendar import monthrange
        from datetime import date

        from django.db.models import Q, Sum

        # 1. Period definitions
        _, last_day = monthrange(year, month)
        month_start = date(year, month, 1)
        month_end = date(year, month, last_day)

        # YTD is from budget start to the end of the selected month
        ytd_start = budget.start_date
        ytd_end = month_end

        # 2. Get all relevant accounts (budgeted OR have actuals in period)
        budgeted_account_ids = budget.items.values_list("account_id", flat=True).distinct()
        actual_account_ids = (
            JournalItem.objects.filter(
                entry__status__in=balance_affecting_statuses(),
                entry__date__gte=ytd_start,
                entry__date__lte=ytd_end,
            )
            .values_list("account_id", flat=True)
            .distinct()
        )

        all_account_ids = set(budgeted_account_ids) | set(actual_account_ids)

        # Get all parent accounts too to build the tree
        relevant_accounts = Account.objects.filter(id__in=all_account_ids)
        hierarchy_accounts_ids = set()
        for acc in relevant_accounts:
            hierarchy_accounts_ids.add(acc.id)
            curr = acc.parent
            while curr:
                hierarchy_accounts_ids.add(curr.id)
                curr = curr.parent

        all_relevant_accounts = Account.objects.filter(id__in=hierarchy_accounts_ids)

        # Build id/children maps once so the tree walk is memory-based (no queries per node)
        relevant_list = list(all_relevant_accounts)
        account_map = {a.id: a for a in relevant_list}
        children_map = {}
        for a in relevant_list:
            if a.parent_id is not None:
                children_map.setdefault(a.parent_id, []).append(a)

        # 3. Pre-fetch Data for performance
        # Monthly Actuals
        m_actuals_qs = (
            JournalItem.objects.filter(
                entry__status__in=balance_affecting_statuses(),
                entry__date__gte=month_start,
                entry__date__lte=month_end,
            )
            .values("account_id")
            .annotate(debit=Sum("debit"), credit=Sum("credit"))
        )
        m_actuals = {i["account_id"]: i for i in m_actuals_qs}

        # YTD Actuals
        y_actuals_qs = (
            JournalItem.objects.filter(
                entry__status__in=balance_affecting_statuses(),
                entry__date__gte=ytd_start,
                entry__date__lte=ytd_end,
            )
            .values("account_id")
            .annotate(debit=Sum("debit"), credit=Sum("credit"))
        )
        y_actuals = {i["account_id"]: i for i in y_actuals_qs}

        # Monthly Budget
        m_budget_qs = (
            budget.items.filter(year=year, month=month)
            .values("account_id")
            .annotate(total=Sum("amount"))
        )
        m_budget = {i["account_id"]: float(i["total"]) for i in m_budget_qs}

        # YTD Budget
        y_budget_qs = (
            budget.items.filter(Q(year__lt=year) | Q(year=year, month__lte=month))
            .values("account_id")
            .annotate(total=Sum("amount"))
        )
        y_budget = {i["account_id"]: float(i["total"]) for i in y_budget_qs}

        # 4. Tree Building Logic
        def get_node_data(account_id):
            acc = account_map[account_id]

            # Helper to calculate balance based on type
            def calc_bal(data):
                if not data:
                    return 0.0
                d = float(data.get("debit") or 0)
                c = float(data.get("credit") or 0)
                if acc.account_type in [AccountType.ASSET, AccountType.EXPENSE]:
                    return d - c
                return c - d

            # If leaf, direct data. If group, sum of children.
            if not children_map.get(account_id):
                ma = calc_bal(m_actuals.get(account_id))
                mb = m_budget.get(account_id, 0.0)
                ya = calc_bal(y_actuals.get(account_id))
                yb = y_budget.get(account_id, 0.0)
            else:
                # Recurse children
                ma = mb = ya = yb = 0.0
                for child in children_map[account_id]:
                    cma, cmb, cya, cyb = get_node_sums(child.id)
                    ma += cma
                    mb += cmb
                    ya += cya
                    yb += cyb

            mv = ma - mb
            mp = (ma / mb * 100) if mb != 0 else (100.0 if ma != 0 else 0.0)

            yv = ya - yb
            yp = (ya / yb * 100) if yb != 0 else (100.0 if ya != 0 else 0.0)

            return {
                "id": acc.id,
                "code": acc.code,
                "name": acc.name,
                "type": acc.account_type,
                "month_actual": ma,
                "month_budget": mb,
                "month_variance": mv,
                "month_percentage": mp,
                "ytd_actual": ya,
                "ytd_budget": yb,
                "ytd_variance": yv,
                "ytd_percentage": yp,
                "is_unbudgeted": account_id not in budgeted_account_ids and (ma != 0 or ya != 0),
            }

        # Optimization: Memoize recursive sums
        memo_sums = {}

        def get_node_sums(account_id):
            if account_id in memo_sums:
                return memo_sums[account_id]

            acc = account_map[account_id]
            if not children_map.get(account_id):

                def calc_bal(data):
                    if not data:
                        return 0.0
                    d = float(data.get("debit") or 0)
                    c = float(data.get("credit") or 0)
                    if acc.account_type in [AccountType.ASSET, AccountType.EXPENSE]:
                        return d - c
                    return c - d

                res = (
                    calc_bal(m_actuals.get(account_id)),
                    m_budget.get(account_id, 0.0),
                    calc_bal(y_actuals.get(account_id)),
                    y_budget.get(account_id, 0.0),
                )
            else:
                ma = mb = ya = yb = 0.0
                for child in children_map[account_id]:
                    cma, cmb, cya, cyb = get_node_sums(child.id)
                    ma += cma
                    mb += cmb
                    ya += cya
                    yb += cyb
                res = (ma, mb, ya, yb)

            memo_sums[account_id] = res
            return res

        def build_recursive_tree(account_id):
            data = get_node_data(account_id)
            node = {**data, "children": []}
            for child in sorted(children_map.get(account_id, []), key=lambda c: c.code):
                node["children"].append(build_recursive_tree(child.id))
            return node

        # Start from top-level accounts in our relevant set
        tree = []
        for root in sorted((a for a in relevant_list if a.parent_id is None), key=lambda a: a.code):
            tree.append(build_recursive_tree(root.id))

        return tree

    @staticmethod
    def get_execution_report(budget: Budget):
        """
        Calculates the execution status of the budget.
        Groups by account to show total execution vs total budgeted for the period.
        """
        from django.db.models import Sum

        # Aggregate budgeted amounts by account (considering all years in the budget period)
        budgeted_qs = list(budget.items.values("account").annotate(total_budgeted=Sum("amount")))
        account_ids = [b["account"] for b in budgeted_qs]
        accounts = {a.id: a for a in Account.objects.filter(id__in=account_ids)}

        # Single grouped query for actuals across all budgeted accounts
        actual_rows = (
            JournalItem.objects.filter(
                entry__status__in=balance_affecting_statuses(),
                entry__date__gte=budget.start_date,
                entry__date__lte=budget.end_date,
                account_id__in=account_ids,
            )
            .values("account_id")
            .annotate(debit=Sum("debit"), credit=Sum("credit"))
        )
        actuals = {r["account_id"]: r for r in actual_rows}

        report = []
        total_budgeted = 0
        total_actual = 0

        for b_item in budgeted_qs:
            account = accounts[b_item["account"]]
            budgeted_amount = float(b_item["total_budgeted"])

            result = actuals.get(account.id, {})
            debit = result.get("debit") or 0
            credit = result.get("credit") or 0

            if account.account_type in [AccountType.ASSET, AccountType.EXPENSE]:
                actual = float(debit - credit)
            else:
                actual = float(credit - debit)

            report.append(
                {
                    "account_id": account.id,
                    "account_code": account.code,
                    "account_name": account.name,
                    "budgeted": budgeted_amount,
                    "actual": actual,
                    "variance": actual - budgeted_amount,
                    "percentage": (actual / budgeted_amount * 100) if budgeted_amount != 0 else 0,
                }
            )

            total_budgeted += budgeted_amount
            total_actual += actual

        return {
            "items": report,
            "summary": {
                "total_budgeted": total_budgeted,
                "total_actual": total_actual,
                "total_variance": total_actual - total_budgeted,
            },
        }

    @staticmethod
    @transaction.atomic
    def set_budget_items(budget: Budget, items_data: list):
        """
        Bulk update or replace budget items.
        Expected item: { account: 1, year: 2024, month: 1, amount: 1000 }
        """
        # For simple management, we replace all items.
        # In the future, we could do partial updates.
        budget.items.all().delete()

        new_items = []
        for item in items_data:
            amount = float(item.get("amount", 0))
            if amount != 0:
                new_items.append(
                    BudgetItem(
                        budget=budget,
                        account_id=item["account"],
                        year=item.get("year", budget.start_date.year),
                        month=item.get("month", 1),
                        amount=amount,
                    )
                )

        BudgetItem.objects.bulk_create(new_items)
        return len(new_items)

    @staticmethod
    def get_previous_year_actuals(budget: Budget):
        """
        Fetches actual execution data from the previous year relative to the budget's start date.
        Returns a list of dicts: [ { account: id, month: 1..12, amount: val }, ... ]
        """
        from datetime import date

        from django.db.models import Sum
        from django.db.models.functions import ExtractMonth

        prev_year = budget.start_date.year - 1
        start_prev = date(prev_year, 1, 1)
        end_prev = date(prev_year, 12, 31)

        # Get all posted items for that year
        items_qs = JournalItem.objects.filter(
            entry__status__in=balance_affecting_statuses(),
            entry__date__gte=start_prev,
            entry__date__lte=end_prev,
        ).annotate(month=ExtractMonth("entry__date"))

        # Group by account and month
        grouped = items_qs.values("account", "month").annotate(
            debit_sub=Sum("debit"), credit_sub=Sum("credit")
        )

        results = []
        # We need account types to calculate balance correctly
        accounts_map = {
            a.id: a for a in Account.objects.filter(id__in=[g["account"] for g in grouped])
        }

        for g in grouped:
            acc = accounts_map.get(g["account"])
            if not acc:
                continue

            debit = g["debit_sub"] or 0
            credit = g["credit_sub"] or 0

            if acc.account_type in [AccountType.ASSET, AccountType.EXPENSE]:
                amount = debit - credit
            else:
                amount = credit - debit

            if amount != 0:
                results.append(
                    {
                        "account": acc.id,
                        "year": budget.start_date.year,  # We return it mapped to the current budget year
                        "month": g["month"],
                        "amount": float(amount),
                    }
                )

        return results

    @staticmethod
    def generate_execution_csv(budget: Budget):
        """
        Generates a CSV string with the execution report data.
        """
        import csv
        import io

        report_data = BudgetService.get_execution_report(budget)

        output = io.StringIO()
        writer = csv.writer(output)

        # Header
        writer.writerow(
            [
                "Codigo Cuenta",
                "Nombre Cuenta",
                "Presupuestado",
                "Ejecutado",
                "Desviacion",
                "% Ejecucion",
            ]
        )

        for item in report_data["items"]:
            writer.writerow(
                [
                    item["account_code"],
                    item["account_name"],
                    item["budgeted"],
                    item["actual"],
                    item["variance"],
                    f"{item['percentage']:.2f}%",
                ]
            )

        # Summary Row
        summary = report_data["summary"]
        writer.writerow([])
        writer.writerow(
            [
                "TOTALES",
                "",
                summary["total_budgeted"],
                summary["total_actual"],
                summary["total_variance"],
                "",
            ]
        )

        return output.getvalue()
