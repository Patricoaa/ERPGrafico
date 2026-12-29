from decimal import Decimal
from typing import TYPE_CHECKING

from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from accounting.glosa_builder import GlosaBuilder, Roles
from accounting.models import JournalEntry, JournalItem
from accounting.services import JournalEntryService
from core.prefix_registry import EntityPrefix
from inventory.models import StockMove, Warehouse
from inventory.product_traits import tracks_stock
from inventory.services import StockService, UoMService

from .models import SaleOrder, SaleReturn, SaleReturnLine

if TYPE_CHECKING:
    from billing.models import Invoice


def is_stock_returnable(product) -> bool:
    """Only products with finished-goods stock tracking can enter a physical sales return."""
    return bool(product and tracks_stock(product))


def _cost_accounts(product) -> tuple:
    """(inventario, costo de venta) del producto: las mismas que usa el asiento del despacho."""
    from accounting.models import AccountingSettings

    inventory_account = product.get_asset_account
    if not inventory_account:
        raise ValidationError(
            f"Falta configuración de cuenta de inventario para el producto {product.internal_code}."
        )
    cogs_account = (
        product.get_expense_account or AccountingSettings.get_solo().default_expense_account
    )
    if not cogs_account:
        raise ValidationError(
            f"Falta configuración de cuenta de costo/gasto para el producto {product.internal_code}."
        )
    return inventory_account, cogs_account


def _engine_return_price(
    product, quantity: Decimal, item: dict, index: int, on_date
) -> tuple[Decimal, Decimal]:
    """(neto, bruto) del motor a la fecha de la devolución (ADR-0163).

    Sin precio de lista (base OPEN o sin base) el payload debe traer ``unit_price_gross``.
    """
    from datetime import date as date_type

    from accounting.vat import net_from_gross
    from inventory.models import UoM
    from inventory.services import PricingService

    if not isinstance(on_date, date_type):
        on_date = date_type.fromisoformat(str(on_date))
    uom = UoM.objects.filter(pk=item.get("uom_id")).first() if item.get("uom_id") else None
    try:
        gross = PricingService.resolve_product_price(
            product, quantity, date=on_date, uom=uom
        ).price_gross
    except PricingService.NoBasePrice:
        gross = None
    if gross is None:
        raise ValidationError(
            {
                f"items.{index}.unit_price_gross": [
                    f"El producto {product.name} no tiene precio "
                    "de lista: indique el precio de la devolución."
                ]
            }
        )
    return net_from_gross(gross), gross


class ReturnService:
    @staticmethod
    @transaction.atomic
    def annul_return(return_doc_id: int):
        """
        Annuls a return:
        1. Reverse/Cancel Accounting Entry.
        2. Reverse/Cancel Stock Moves.
        3. Set status to CANCELLED.
        """
        try:
            doc = SaleReturn.objects.get(id=return_doc_id)
        except SaleReturn.DoesNotExist as err:
            raise ValidationError("Devolución no encontrada.") from err

        if doc.status == SaleReturn.Status.CANCELLED:
            return doc

        # 1. Reverse Accounting
        if doc.journal_entry:
            JournalEntryService.reverse_entry(
                doc.journal_entry,
                description=f"Anulación {doc.display_id}",
                allow_automatic=True,
            )

        # 1. Reverse Stock Moves (ADR-0085): reversa los StockMove originados por la devolución.

        for move in list(StockMove.for_document(doc)):
            StockService.create_move(
                product=move.product,
                quantity=abs(move.quantity),
                source_location=move.destination_location,
                destination_location=move.source_location,
                unit_cost=move.unit_cost,
                description=f"Anulación {doc.display_id}",
                source_document=doc,
                date=timezone.localdate(),
            )

        doc.status = SaleReturn.Status.CANCELLED
        doc.save()
        return doc

    @staticmethod
    @transaction.atomic
    def create_return_from_note_request(
        order: SaleOrder,
        items: list,  # [{'product_id': 1, 'quantity': 10, 'uom_id': 2}, ...]
        warehouse_id: int,
        date: str = None,
        notes: str = "",
        credit_note: "Invoice" = None,
    ) -> SaleReturn:
        """
        Creates a DRAFT SaleReturn from a Credit Note request (or standalone return).
        """
        if not date:
            date = timezone.localdate()

        try:
            warehouse = Warehouse.objects.get(id=warehouse_id)
        except Warehouse.DoesNotExist as err:
            raise ValidationError(f"Bodega con ID {warehouse_id} no existe.") from err

        from inventory.models import Product

        resolved_items = []
        for index, item in enumerate(items):
            product_id = item["product_id"]
            quantity = Decimal(str(item["quantity"]))
            if quantity <= 0:
                continue
            try:
                product = Product.objects.get(id=product_id)
            except Product.DoesNotExist:
                continue
            if not is_stock_returnable(product):
                raise ValidationError(
                    f"El producto '{product.name}' no controla stock y no puede registrarse en una devolución física."
                )
            resolved_items.append((index, item, product, quantity))

        if not resolved_items:
            raise ValidationError("Debe especificar al menos un producto con stock a devolver.")

        # Create Return Header
        ret_doc = SaleReturn.objects.create(
            sale_order=order,
            warehouse=warehouse,
            date=date,
            status=SaleReturn.Status.DRAFT,
            notes=notes,
            credit_note=credit_note,
        )

        # Create Return Lines
        for index, item, product, quantity in resolved_items:
            # TRY TO FIND ORIGINAL COST (from last successful delivery of this product in this order)
            # This ensures accounting reversal uses the cost at sale time, not current WAC.
            from sales.models import SaleDeliveryLine

            original_delivery_line = (
                SaleDeliveryLine.objects.filter(
                    delivery__sale_order=order, product=product, delivery__status="CONFIRMED"
                )
                .order_by("-delivery__delivery_date", "-id")
                .first()
            )

            original_cost = (
                original_delivery_line.unit_cost if original_delivery_line else product.cost_price
            )

            # Precio: el del payload, el de la línea de origen o el del motor a la fecha de la devolución.
            unit_price = item.get("unit_price")
            unit_price_gross = item.get("unit_price_gross")

            if unit_price is None and unit_price_gross is not None:
                from accounting.vat import net_from_gross

                unit_price_gross = Decimal(str(unit_price_gross))
                unit_price = net_from_gross(unit_price_gross)
            elif unit_price is None and original_delivery_line:
                unit_price = original_delivery_line.unit_price
                unit_price_gross = original_delivery_line.unit_price_gross
            elif unit_price is None:
                unit_price, unit_price_gross = _engine_return_price(
                    product, quantity, item, index, date
                )

            # Create Line
            SaleReturnLine.objects.create(
                return_doc=ret_doc,
                product=product,
                quantity=quantity,
                uom_id=item.get("uom_id"),
                unit_price=unit_price,
                unit_price_gross=unit_price_gross,
                unit_cost=original_cost,
            )

        # VALIDATION: Check total returned quantity against Credit Note limits
        if credit_note:
            from billing.selectors import InvoiceSelectorExt

            InvoiceSelectorExt.validate_return_within_note(
                credit_note, {line.product_id for line in ret_doc.lines.all()}
            )

        ret_doc.save()  # Trigger totals calc
        return ret_doc

    @staticmethod
    @transaction.atomic
    def confirm_return(return_doc: SaleReturn):
        """
        Confirms the Return:
        1. Generates Stock Moves (IN).
        2. Generates Accounting Entry (COGS Reversal).
        """
        if return_doc.status != SaleReturn.Status.DRAFT:
            return return_doc

        # 1. Stock Moves (ADR-0085): devolución de venta es una recepción a cliente (IN a inventario) → MOVIMIENTO IN (CUSTOMER→INTERNAL)
        from inventory.models import Location

        customer_loc, _ = Location.objects.get_or_create(
            location_type="CUSTOMER", defaults={"name": "Clientes"}
        )
        internal_loc, _ = Location.objects.get_or_create(
            location_type="INTERNAL",
            warehouse=return_doc.warehouse,
            defaults={"name": return_doc.warehouse.name if return_doc.warehouse else "Interno"},
        )

        created_moves = []
        cost_by_accounts: dict[tuple, Decimal] = {}  # (inventario, costo de venta) -> monto
        for line in return_doc.lines.all():
            product = line.product
            if is_stock_returnable(product):
                qty_base = UoMService.convert_quantity(
                    line.quantity, from_uom=line.uom or product.uom, to_uom=product.uom
                )
                move = StockService.create_move(
                    product=product,
                    quantity=qty_base,
                    source_location=customer_loc,
                    destination_location=internal_loc,
                    unit_cost=line.unit_cost,
                    description=f"Devolución {EntityPrefix.SALE_ORDER}-{return_doc.sale_order.number}",
                    journal_entry=return_doc.journal_entry if return_doc.journal_entry else None,
                    source_document=return_doc,
                    date=return_doc.date,
                )
                line.stock_move = move
                line.save(update_fields=["stock_move"])
                created_moves.append(move)
                line_cost = (qty_base * line.unit_cost).quantize(Decimal("0.01"))
                if line_cost > 0:
                    accounts = _cost_accounts(product)
                    cost_by_accounts[accounts] = (
                        cost_by_accounts.get(accounts, Decimal("0")) + line_cost
                    )

        # 2. Accounting Entry (COGS Reversal)
        if cost_by_accounts:
            doc_id = return_doc.display_id
            customer_name = return_doc.sale_order.customer.name

            entry = JournalEntry.objects.create(
                date=return_doc.date,
                description=GlosaBuilder.build(
                    GlosaBuilder.DEVOLUCION_FISICA,
                    doc_id,
                    customer_name,
                    sum(cost_by_accounts.values()),
                ),
                reference=return_doc.display_id,
                status=JournalEntry.State.DRAFT,
                source_content_type=ContentType.objects.get_for_model(SaleReturn),
                source_object_id=return_doc.id,
            )

            for (inventory_account, cogs_account), amount in cost_by_accounts.items():
                # Debit Inventory (Asset increases)
                JournalItem.objects.create(
                    entry=entry,
                    account=inventory_account,
                    debit=amount,
                    credit=0,
                    label=GlosaBuilder.item(Roles.INVENTARIO, doc_ref=doc_id),
                )
                # Credit COGS (Expense decreases)
                JournalItem.objects.create(
                    entry=entry,
                    account=cogs_account,
                    debit=0,
                    credit=amount,
                    label=GlosaBuilder.item(Roles.COSTO_VENTA, doc_ref=doc_id),
                )

            JournalEntryService.post_entry(entry)
            return_doc.journal_entry = entry

            # Link moves to journal entry — requires internal flag since StockMoves are immutable post-creation
            for m in created_moves:
                m.journal_entry = entry
                m._allow_update = True
                m.save(update_fields=["journal_entry"])

        return_doc.status = SaleReturn.Status.CONFIRMED
        return_doc.save()
        return return_doc


class SalesReturnService:
    """Alias/facade for merchandise return operations called from views."""

    @staticmethod
    @transaction.atomic
    def register_merchandise_return(
        order: SaleOrder, return_items: list, warehouse, notes: str = ""
    ):
        """
        Creates and immediately confirms a merchandise return for a sale order.
        Called from the register_merchandise_return view action.
        """
        ret_doc = ReturnService.create_return_from_note_request(
            order=order,
            items=return_items,
            warehouse_id=warehouse.id,
            date=timezone.localdate().isoformat(),
            notes=notes,
        )
        return ReturnService.confirm_return(ret_doc)

    @staticmethod
    def register_merchandise_return_from_request(request, order: SaleOrder):
        """Parse request and call register_merchandise_return."""
        return_items = request.data.get("return_items", [])
        warehouse_id = request.data.get("warehouse_id")
        notes = request.data.get("notes", "")

        if not warehouse_id:
            raise ValidationError("Se requiere especificar la bodega.")
        if not return_items:
            raise ValidationError("Debe especificar al menos un producto a devolver.")

        warehouse = Warehouse.objects.get(id=warehouse_id)
        return SalesReturnService.register_merchandise_return(order, return_items, warehouse, notes)
