import itertools
import logging
from decimal import Decimal
from typing import Tuple

from django.core.exceptions import ValidationError
from django.db import models, transaction
from django.db.models import QuerySet
from django.utils import timezone
from simple_history.utils import bulk_create_with_history

from accounting.glosa_builder import GlosaBuilder
from accounting.models import JournalEntry, JournalItem
from accounting.services import JournalEntryService
from accounting.vat import gross_from_net, net_from_gross

from .barcodes import check_sku_is_not_a_barcode, sync_barcodes
from .models import (
    InventoryCount,
    InventoryCountLine,
    InventoryDocument,
    InventoryDocumentDetail,
    Product,
    ProductAttributeValue,
    StockMove,
    UoM,
    Warehouse,
    next_internal_codes,
)
from .pricing_engine import NoBasePrice, PriceResolution  # noqa: F401  (reexport: ADR-0163)
from .pricing_write import apply_product_pricing, ensure_sellable_has_base
from .variant_naming import refresh_auto_names, set_variant_name
from .variant_set import (
    MAX_VARIANTS,
    assert_can_be_template,
    assert_has_room,
    assert_same_attributes,
    assert_variant_fits,
    review_rows,
    variants_with_values,
)
from .variant_sharing import (
    VARIANT_INITIAL_FIELDS,
    VARIANT_SHARED_FIELDS,
    assert_shared_fields_are_kept,
    assert_type_is_kept,
    frozen_values,
    propagate_to_variants,
)
from .variant_updates import apply_variant_updates

logger = logging.getLogger(__name__)


class InventoryService:
    @staticmethod
    @transaction.atomic
    def recalcular_stock(product_id: int, warehouse_id: int):
        """
        Recalcula el stock total a partir del histórico de StockMove y actualiza la entidad Stock.
        """
        from django.db.models import Sum

        from .models import Stock

        # Calculate in memory to avoid N+1 and complex DB locks
        # In the new Location model: Stock is sum of moves WHERE destination_location is an INTERNAL location of this warehouse
        # MINUS sum of moves WHERE source_location is an INTERNAL location of this warehouse

        in_qty = StockMove.objects.filter(
            product_id=product_id,
            destination_location__warehouse_id=warehouse_id,
            destination_location__location_type="INTERNAL",
        ).aggregate(total=Sum("quantity"))["total"] or Decimal("0")

        out_qty = StockMove.objects.filter(
            product_id=product_id,
            source_location__warehouse_id=warehouse_id,
            source_location__location_type="INTERNAL",
        ).aggregate(total=Sum("quantity"))["total"] or Decimal("0")

        total_qty = in_qty - out_qty

        stock, _ = Stock.objects.get_or_create(
            product_id=product_id, warehouse_id=warehouse_id, defaults={"quantity": total_qty}
        )
        if stock.quantity != total_qty:
            stock.quantity = total_qty
            stock.save(update_fields=["quantity", "updated_at"])

        return stock

    @staticmethod
    @transaction.atomic
    def actualizar_stock(product_id: int, warehouse_id: int, quantity_change: Decimal):
        """
        Actualiza el stock sumando (o restando) la cantidad indicada de manera atómica.
        """
        from django.db.models import F

        from .models import Stock

        stock, created = Stock.objects.get_or_create(
            product_id=product_id, warehouse_id=warehouse_id, defaults={"quantity": quantity_change}
        )
        if not created:
            stock.quantity = F("quantity") + quantity_change
            stock.save(update_fields=["quantity", "updated_at"])
            stock.refresh_from_db(fields=["quantity"])

        return stock

    @staticmethod
    @transaction.atomic
    def confirmar_documento(document, user=None, journal_entry=None, generate_accounting=False):
        from accounting.glosa_builder import GlosaBuilder

        from .models import InventoryDocument, InventoryDocumentDetail, Location

        if document.status not in [
            InventoryDocument.Status.DRAFT,
            InventoryDocument.Status.APPROVED,
        ]:
            raise ValidationError(
                "Solo se pueden confirmar documentos en estado borrador o aprobado."
            )

        # Antes de cargar los detalles: sus ubicaciones deben leerse ya con la cuenta.
        if generate_accounting and not journal_entry:
            from accounting.models import AccountingSettings

            acc_settings = AccountingSettings.get_solo()
            if acc_settings:
                for loc_name, acc_field in [
                    ("Ajuste por Sobrante/Ganancia", acc_settings.adjustment_income_account),
                    ("Ajuste por Merma/Pérdida", acc_settings.adjustment_expense_account),
                    ("Capital de Socios", acc_settings.partner_capital_contribution_account),
                ]:
                    if acc_field:
                        Location.objects.filter(
                            location_type="VIRTUAL", name=loc_name, account__isnull=True
                        ).update(account=acc_field)

        generated_moves = []
        for detail in document.details.select_related(
            "product", "source_location", "destination_location"
        ):
            # Infer Locations if they are missing (Dual-Write Support)
            src_loc = detail.source_location
            dst_loc = detail.destination_location

            if not src_loc or not dst_loc:
                internal_loc = Location.objects.filter(
                    location_type="INTERNAL", warehouse=detail.warehouse
                ).first()
                if document.document_type == InventoryDocument.Type.TRANSFER:
                    src_internal = Location.objects.filter(
                        location_type="INTERNAL", warehouse=detail.source_warehouse
                    ).first()
                    src_loc = src_internal
                    dst_loc = internal_loc
                elif document.document_type == InventoryDocument.Type.RECEIPT:
                    src_loc = Location.objects.filter(location_type="VENDOR").first()
                    dst_loc = internal_loc
                elif document.document_type == InventoryDocument.Type.DELIVERY:
                    src_loc = internal_loc
                    dst_loc = Location.objects.filter(location_type="CUSTOMER").first()
                elif document.document_type == InventoryDocument.Type.PARTNER_CONTRIBUTION:
                    src_loc = Location.objects.filter(
                        location_type="VIRTUAL", name="Capital de Socios"
                    ).first()
                    dst_loc = internal_loc
                elif document.document_type == InventoryDocument.Type.PARTNER_WITHDRAWAL:
                    src_loc = internal_loc
                    dst_loc = Location.objects.filter(
                        location_type="VIRTUAL", name="Capital de Socios"
                    ).first()
                elif document.document_type == InventoryDocument.Type.PRODUCTION:
                    if detail.quantity > 0:
                        src_loc = (
                            Location.objects.filter(
                                location_type="VIRTUAL", name="Producción"
                            ).first()
                            or Location.objects.filter(location_type="VIRTUAL").first()
                        )
                        dst_loc = internal_loc
                    else:
                        src_loc = internal_loc
                        dst_loc = (
                            Location.objects.filter(
                                location_type="VIRTUAL", name="Producción"
                            ).first()
                            or Location.objects.filter(location_type="VIRTUAL").first()
                        )
                else:  # ADJUSTMENT
                    if detail.quantity > 0:
                        src_loc = (
                            Location.objects.filter(
                                location_type="VIRTUAL", name="Ajuste por Sobrante/Ganancia"
                            ).first()
                            or Location.objects.filter(location_type="VIRTUAL").first()
                        )
                        dst_loc = internal_loc
                    else:
                        src_loc = internal_loc
                        dst_loc = (
                            Location.objects.filter(
                                location_type="VIRTUAL", name="Ajuste por Merma/Pérdida"
                            ).first()
                            or Location.objects.filter(location_type="VIRTUAL").first()
                        )

            if document.document_type == InventoryDocument.Type.TRANSFER:
                if not src_loc:
                    raise ValidationError("Las transferencias requieren una ubicación de origen.")
                qty = detail.quantity
            else:
                qty = detail.quantity

            move = StockService.create_move(
                product=detail.product,
                quantity=abs(qty),
                source_location=src_loc,
                destination_location=dst_loc,
                unit_cost=detail.unit_cost,
                description=f"{document.get_document_type_display()} {document.display_id}"
                + (f" - {document.reference}" if document.reference else ""),
                journal_entry=journal_entry,
            )
            InventoryDocumentDetail.objects.filter(pk=detail.pk).update(stock_move=move)
            detail.stock_move = move
            generated_moves.append(move)

        # Accounting Generation
        if generate_accounting and not journal_entry:
            items = []
            total_value = 0

            for move in generated_moves:
                src = move.source_location
                dst = move.destination_location

                value = abs(move.quantity * (move.unit_cost or move.product.cost_price))
                if value == 0:
                    continue

                total_value += value

                # Determine Accounts
                credit_account = (
                    move.product.get_asset_account
                    if src.location_type == "INTERNAL"
                    else src.account
                )
                debit_account = (
                    move.product.get_asset_account
                    if dst.location_type == "INTERNAL"
                    else dst.account
                )

                if not credit_account or not debit_account:
                    missing = []
                    if not credit_account:
                        if src.location_type == "INTERNAL":
                            missing.append(
                                f"cuenta de inventario para el producto '{move.product.name}'"
                            )
                        else:
                            missing.append(
                                f"cuenta contable asociada a la ubicación origen '{src.name}'"
                            )
                    if not debit_account:
                        if dst.location_type == "INTERNAL":
                            missing.append(
                                f"cuenta de inventario para el producto '{move.product.name}'"
                            )
                        else:
                            missing.append(
                                f"cuenta contable asociada a la ubicación destino '{dst.name}'"
                            )

                    error_msg = f"No se pudieron resolver las cuentas contables: Falta {', y '.join(missing)}."
                    raise ValidationError(error_msg)

                if credit_account != debit_account:
                    items.append(
                        JournalItem(
                            account=debit_account,
                            debit=value,
                            credit=0,
                            label=f"{document.get_document_type_display()} {move.product.name}",
                        )
                    )
                    items.append(
                        JournalItem(
                            account=credit_account,
                            debit=0,
                            credit=value,
                            label=f"{document.get_document_type_display()} {move.product.name}",
                        )
                    )

            if items:
                entry = JournalEntry.objects.create(
                    date=timezone.localdate(),
                    description=GlosaBuilder.build(
                        GlosaBuilder.AJUSTE_STOCK,
                        document.reference or str(document.id),
                        document.notes,
                        total_value,
                    ),
                    is_manual=False,
                )
                for item in items:
                    item.entry = entry
                JournalItem.objects.bulk_create(items)
                # Publicar después de las líneas: el cambio de estado recalcula los saldos (ADR-0115).
                JournalEntryService.post_entry(entry)

                # Update moves with the generated entry
                for move in generated_moves:
                    move.journal_entry = entry
                    move._allow_update = True
                    move.save(update_fields=["journal_entry"])

        document.status = InventoryDocument.Status.CONFIRMED
        if user:
            document.confirmed_by = user
        document.save(update_fields=["status", "confirmed_by"])
        return document, generated_moves

    @staticmethod
    @transaction.atomic
    def anular_documento(document):
        from .models import InventoryDocument

        if document.status != InventoryDocument.Status.CONFIRMED:
            raise ValidationError("Solo se pueden anular documentos confirmados.")

        for detail in document.details.select_related(
            "product", "source_location", "destination_location"
        ):
            StockService.create_move(
                product=detail.product,
                quantity=detail.quantity,
                source_location=detail.destination_location,
                destination_location=detail.source_location,
                unit_cost=detail.unit_cost,
                description=f"Anulación {document.get_document_type_display()} {document.display_id}"
                + (f" - {document.reference}" if document.reference else ""),
            )

        document.status = InventoryDocument.Status.CANCELLED
        document.save(update_fields=["status"])
        return document


class StockService:
    @staticmethod
    def create_move(
        *,
        product,
        quantity,
        source_location,
        destination_location,
        unit_cost=None,
        description="",
        journal_entry=None,
        source_uom=None,
        source_quantity=None,
        source_document=None,
        date=None,
    ):
        """Create a `StockMove` — the single writer for the kardex (ADR-0085).

        Every stock move, whether driven by a business document (delivery,
        receipt, return, note, work order) or by a standalone `InventoryDocument`
        (adjustment, transfer, partner capital), goes through here. Callers pass
        the locations and the signed quantity resolved for their flow; this
        primitive does not infer them. `source_document` is the owning business
        document (a `GenericForeignKey`), used by the relation providers and the
        kardex to attribute the move.
        """
        from .models import StockMove

        kwargs = {
            "product": product,
            "quantity": quantity,
            "source_location": source_location,
            "destination_location": destination_location,
            "unit_cost": unit_cost if unit_cost is not None else Decimal("0"),
            "description": description,
            "journal_entry": journal_entry,
            "source_uom": source_uom,
            "source_quantity": source_quantity,
        }
        if date is not None:
            kwargs["date"] = date
        if source_document is not None:
            kwargs["source_document"] = source_document
        return StockMove.objects.create(**kwargs)

    @staticmethod
    @transaction.atomic
    def adjust_stock(
        product: Product,
        warehouse: Warehouse,
        quantity: Decimal,
        unit_cost: Decimal = None,
        description: str = "Ajuste Manual",
        adjustment_reason: str = None,
        uom: UoM = None,
        partner_contact=None,
    ):
        """
        Creates a Stock Move (Adjustment) and the corresponding Journal Entry.
        Handles cost ponderation for entries and uses specific accounts from AccountingSettings.
        """
        if quantity == 0:
            return None

        from accounting.models import AccountingSettings

        from .models import InventoryDocument, InventoryDocumentDetail

        settings = AccountingSettings.get_solo()
        if not settings:
            raise ValidationError("No se encontró la configuración contable global.")

        # UoM Conversion Logic
        if uom and product.uom and uom != product.uom:
            # Validate compatibility
            if uom.category != product.uom.category:
                raise ValidationError(
                    f"La unidad {uom.name} no es compatible con la unidad base del producto {product.uom.name}"
                )

            # Convert Quantity
            qty_in_base = StockService.convert_quantity(quantity, uom, product.uom)

            # Convert Unit Cost (Inverse of quantity conversion)
            # CostBase = CostInput * (QtyInput / QtyBase) ???
            # Total Value = QtyInput * CostInput
            # Total Value = QtyBase * CostBase
            # CostBase = (QtyInput * CostInput) / QtyBase
            # CostBase = (QtyInput * CostInput) / (QtyInput * Factor) = CostInput / Factor

            # Factor = FromRatio / ToRatio
            factor = Decimal(str(uom.ratio)) / Decimal(str(product.uom.ratio))
            cost_in_base = unit_cost / factor

            # Append to description for traceability
            description += f" (Conv: {quantity} {uom.name} @ {unit_cost})"

            # Reassign for processing
            quantity = qty_in_base
            unit_cost = cost_in_base

        # Validation: Negative Stock
        current_stock = product.qty_on_hand
        future_stock = current_stock + quantity

        # Allow negative stock ONLY if the system explicitly allows it (not implemented yet, so strict by default)
        # Note: 'quantity' is signed here. If it's an OUT move, quantity is negative.
        if future_stock < 0:
            raise ValidationError(
                f"No hay suficiente stock para realizar este ajuste. Stock actual: {current_stock}, Solicitado: {abs(quantity)}."
            )

        # Validation: Revaluation logic
        # Interpretation: Revaluation implies adjusting value of existing stock.
        # If stock is 0, it should be 'INITIAL' or 'CORRECTION' not 'REVALUATION'.
        if adjustment_reason == StockMove.AdjustmentReason.REVALUATION and current_stock <= 0:
            raise ValidationError(
                "No se puede realizar una revalorización sobre un stock nulo o negativo. Use 'Inventario Inicial' o 'Corrección'."
            )

        # 1. Logic for unit_cost and cost pondering
        if unit_cost is None or unit_cost == 0:
            if quantity > 0 and product.cost_price == 0:
                raise ValidationError(
                    f"Debe especificar un costo unitario para esta entrada de stock del producto {product.name}."
                )
            unit_cost = product.cost_price

        # Update product weighted average cost for entries
        if quantity > 0:
            old_qty = product.qty_on_hand
            old_cost = product.cost_price
            new_qty = old_qty + quantity

            if new_qty > 0:
                # Weighted Average Formula: (old_stock * old_cost + new_stock * new_cost) / total_stock
                # But only if new_qty > 0 to avoid division by zero
                # If we were at 0 or negative, the new unit_cost becomes the reference
                if old_qty <= 0:
                    product.cost_price = unit_cost
                else:
                    new_cost = ((old_qty * old_cost) + (quantity * unit_cost)) / new_qty
                    product.cost_price = new_cost.quantize(Decimal("0.01"))
                product.save()

        # 2. Create Inventory Document (ADJUSTMENT)
        doc = InventoryDocument.objects.create(
            document_type=InventoryDocument.Type.ADJUSTMENT,
            status=InventoryDocument.Status.DRAFT,
            date=timezone.localdate(),
            reference=adjustment_reason or "Ajuste Manual",
            notes=description,
        )

        InventoryDocumentDetail.objects.create(
            document=doc,
            product=product,
            warehouse=warehouse,
            quantity=quantity,
            unit_cost=unit_cost,
        )

        # We confirm the document which creates the StockMove natively
        # and generates accounting automatically via the Universal Accounting Engine
        doc, generated_moves = InventoryService.confirmar_documento(doc, generate_accounting=True)

        # Get the generated move for returning
        move = generated_moves[0] if generated_moves else None

        if not move:  # Fallback if move_type was something else
            move = (
                StockMove.objects.filter(product=product, warehouse=warehouse)
                .order_by("-id")
                .first()
            )

        return move

    @staticmethod
    @transaction.atomic
    def create_document(validated_data):
        """
        Crea un InventoryDocument con sus detalles, resolviendo ubicaciones
        internas y virtuales según el tipo de documento.

        Delegado desde InventoryDocumentSerializer.create() para mantener la
        lógica de escritura en la capa de servicio (ARCH-RULE-C).
        """
        from .models import InventoryDocument, InventoryDocumentDetail, Location

        details_data = validated_data.pop("details", [])
        document = InventoryDocument.objects.create(**validated_data)
        doc_type = document.document_type

        # Cache virtual locations
        loc_vendor = Location.objects.filter(location_type="VENDOR").first()
        loc_customer = Location.objects.filter(location_type="CUSTOMER").first()
        loc_gain = Location.objects.filter(
            location_type="VIRTUAL", name="Ajuste por Sobrante/Ganancia"
        ).first()
        loc_loss = Location.objects.filter(
            location_type="VIRTUAL", name="Ajuste por Merma/Pérdida"
        ).first()
        loc_capital = Location.objects.filter(
            location_type="VIRTUAL", name="Capital de Socios"
        ).first()

        for detail_data in details_data:
            # Resolve warehouse_id to INTERNAL Location if provided
            warehouse_id = detail_data.pop("warehouse_id", None)
            source_warehouse_id = detail_data.pop("source_warehouse_id", None)

            src = detail_data.get("source_location")
            dst = detail_data.get("destination_location")

            if not src or not dst:
                internal_loc = (
                    Location.objects.filter(
                        location_type="INTERNAL", warehouse_id=warehouse_id
                    ).first()
                    if warehouse_id
                    else None
                )

                src_internal = (
                    Location.objects.filter(
                        location_type="INTERNAL", warehouse_id=source_warehouse_id
                    ).first()
                    if source_warehouse_id
                    else None
                )

                if doc_type == InventoryDocument.Type.RECEIPT:
                    src = loc_vendor
                    dst = internal_loc
                elif doc_type == InventoryDocument.Type.DELIVERY:
                    src = internal_loc
                    dst = loc_customer
                elif doc_type == InventoryDocument.Type.TRANSFER:
                    src = src_internal
                    dst = internal_loc
                elif doc_type == InventoryDocument.Type.PARTNER_CONTRIBUTION:
                    src = loc_capital
                    dst = internal_loc
                elif doc_type == InventoryDocument.Type.PARTNER_WITHDRAWAL:
                    src = internal_loc
                    dst = loc_capital
                else:  # ADJUSTMENT
                    qty = detail_data.get("quantity", 0)
                    if qty and float(str(qty)) > 0:
                        src = loc_gain
                        dst = internal_loc
                    else:
                        src = internal_loc
                        dst = loc_loss

                detail_data["source_location"] = src
                detail_data["destination_location"] = dst

            InventoryDocumentDetail.objects.create(document=document, **detail_data)

        return document

    @staticmethod
    def update_average_cost(product, quantity, unit_cost):
        """
        Updates product cost price using Weighted Average Cost (PMP).
        Quantity and unit_cost MUST be in base units.

        Formula: PMP = (qty_on_hand * old_cost + new_qty * new_cost) / (qty_on_hand + new_qty)

        IMPORTANT: This must be called BEFORE creating the new StockMove, so that
        qty_on_hand reflects only existing stock.
        """
        # Use net stock from moves (positive = in stock, negative = consumed)
        result = StockMove.objects.filter(product=product).aggregate(total=models.Sum("quantity"))
        current_stock = result["total"] or Decimal("0")

        if current_stock <= 0:
            # No existing stock: new cost becomes the reference
            product.cost_price = unit_cost.quantize(Decimal("1"))
        else:
            # Weighted average: (existing value + new value) / total qty
            current_value = current_stock * product.cost_price
            new_value = quantity * unit_cost
            total_qty = current_stock + quantity

            if total_qty > 0:
                product.cost_price = ((current_value + new_value) / total_qty).quantize(
                    Decimal("1")
                )

        # Save only cost_price to minimize history entries
        product.save(update_fields=["cost_price"])

    @staticmethod
    @transaction.atomic
    def process_partner_capital(
        product,
        warehouse,
        partner_contact,
        quantity: Decimal,
        is_contribution: bool,
        description: str,
        user=None,
        uom=None,
        unit_cost: Decimal | None = None,
    ):
        """
        Creates an InventoryDocument (PARTNER_CONTRIBUTION/WITHDRAWAL), confirms it,
        and generates the corresponding PartnerTransaction and JournalEntry.
        Quantity should be positive. If it's a withdrawal, the doc generation subtracts.

        `uom` es la unidad de `quantity` (por defecto, la base). `unit_cost` es el valor que
        se acuerda para un aporte, en esa misma unidad; un retiro sale siempre al costo del
        producto (ADR-0266).
        """
        from decimal import Decimal

        from django.core.exceptions import ValidationError

        from accounting.models import AccountingSettings
        from contacts.partner_models import PartnerTransaction

        from .models import InventoryDocument, InventoryDocumentDetail

        if quantity <= 0:
            raise ValidationError("La cantidad debe ser mayor a 0.")

        settings = AccountingSettings.get_solo()
        if not settings:
            raise ValidationError("No se encontró la configuración contable global.")

        input_quantity = quantity
        quantity = StockService.convert_quantity(quantity, uom, product.uom)
        if quantity <= 0:
            raise ValidationError("La cantidad es menor que la mínima de la unidad base.")

        if is_contribution and unit_cost is not None:
            total_value = (input_quantity * unit_cost).quantize(Decimal("1"))
            unit_cost = (total_value / quantity).quantize(Decimal("0.01"))
            # Antes del movimiento: el promedio pondera con el stock previo.
            StockService.update_average_cost(product, quantity, total_value / quantity)
        else:
            unit_cost = product.cost_price
            total_value = abs(quantity * unit_cost)

        # 1. Create Document
        doc_type = (
            InventoryDocument.Type.PARTNER_CONTRIBUTION
            if is_contribution
            else InventoryDocument.Type.PARTNER_WITHDRAWAL
        )

        doc = InventoryDocument.objects.create(
            document_type=doc_type,
            status=InventoryDocument.Status.DRAFT,
            date=timezone.localdate(),
            reference="Aporte en Especie" if is_contribution else "Retiro en Especie",
            notes=description,
            partner=partner_contact,
            created_by=user,
        )

        InventoryDocumentDetail.objects.create(
            document=doc,
            product=product,
            warehouse=warehouse,
            quantity=quantity,
            unit_cost=unit_cost,
        )

        # 2. Build Accounting Context manually (Decoupled from Virtual Location)
        asset_account = product.get_asset_account
        if not asset_account:
            raise ValidationError(f"Falta cuenta de inventario para el producto '{product.name}'.")

        from contacts.partner_service import PartnerService

        # Contrapartida del inventario: (tipo de transacción del socio, cuenta, monto).
        if is_contribution:
            if not settings.partner_capital_contribution_account:
                raise ValidationError(
                    "Falta configurar la cuenta 'Aportes de "
                    "Capital' en los ajustes de contabilidad."
                )
            parts = [
                (
                    PartnerTransaction.Type.CAPITAL_CONTRIBUTION_INVENTORY,
                    PartnerService._resolve_partner_contribution_account(partner_contact),
                    total_value,
                )
            ]
        else:
            # Primero paga dividendos pendientes; el exceso es retiro provisorio, igual que
            # en un retiro de dinero (`PartnerService.record_dividend_payment`).
            parts = []
            dividends = min(
                total_value, max(partner_contact.partner_dividends_payable_balance, Decimal("0"))
            )
            if dividends > 0:
                if not settings.partner_dividends_payable_account:
                    raise ValidationError(
                        "Falta configurar la cuenta 'Dividendos "
                        "por Pagar' en ajustes de contabilidad."
                    )
                parts.append(
                    (
                        PartnerTransaction.Type.DIVIDEND_PAYMENT,
                        PartnerService._resolve_partner_dividends_account(partner_contact),
                        dividends,
                    )
                )
            if total_value > dividends or not parts:
                if settings.partner_provisional_withdrawal_account:
                    account = PartnerService._resolve_partner_withdrawal_account(partner_contact)
                elif settings.partner_capital_contribution_account:
                    account = PartnerService._resolve_partner_contribution_account(partner_contact)
                else:
                    raise ValidationError(
                        "Falta configurar la cuenta 'Retiros Provisionales' "
                        "o 'Aportes de Capital' en ajustes contables."
                    )
                parts.append(
                    (
                        PartnerTransaction.Type.PROVISIONAL_WITHDRAWAL,
                        account,
                        total_value - dividends,
                    )
                )

        # 3. Create Journal Entry
        entry = None
        if total_value > 0:
            from django.contrib.contenttypes.models import ContentType

            entry_data = {
                "date": timezone.localdate(),
                "description": GlosaBuilder.build(
                    GlosaBuilder.AJUSTE_STOCK, str(doc.id), doc.notes, total_value
                ),
                "is_manual": False,
                "source_content_type": ContentType.objects.get_for_model(InventoryDocument),
                "source_object_id": doc.id,
            }
            label = f"{doc.get_document_type_display()} {product.name}"
            zero = Decimal("0.00")
            side, other = ("credit", "debit") if is_contribution else ("debit", "credit")
            items_data = [
                {"account": asset_account, other: total_value, side: zero, "label": label}
            ]
            items_data += [
                {"account": account, side: amount, other: zero, "label": label}
                for _type, account, amount in parts
            ]
            entry = JournalEntryService.create_entry(entry_data, items_data)
            JournalEntryService.post_entry(entry)

        # 4. Confirm Document
        doc, generated_moves = InventoryService.confirmar_documento(
            doc, user=user, journal_entry=entry, generate_accounting=False
        )
        move = generated_moves[0] if generated_moves else None

        if not move:
            raise ValidationError("No se pudo generar el movimiento de inventario.")

        # 5. Create PartnerTransaction
        for transaction_type, _account, amount in parts:
            PartnerTransaction.objects.create(
                partner=partner_contact,
                transaction_type=transaction_type,
                amount=amount,
                date=timezone.localdate(),
                description=f"{description} - {product.internal_code}",
                journal_entry=entry,
                stock_move=move,
                created_by=user,
            )

        return doc

    @staticmethod
    def convert_quantity(quantity: Decimal, from_uom, to_uom) -> Decimal:
        """
        Converts quantity from one UoM to another.
        """
        if not from_uom or not to_uom:
            return quantity

        if from_uom == to_uom:
            return quantity

        if from_uom.category_id != to_uom.category_id:
            # Fallback or error? For now we will assume if categories match we convert, else we might return as is or error
            # But models constraints should prevent this.
            if from_uom.category != to_uom.category:
                raise ValidationError(
                    f"No se puede convertir de {from_uom.name} a {to_uom.name} (Categorías distintas)"
                )

        # Conversion: Qty * (FromRatio / ToRatio)
        converted_qty = (quantity * from_uom.ratio) / to_uom.ratio

        # Apply rounding if to_uom has it
        if hasattr(to_uom, "rounding") and to_uom.rounding:
            rounding = Decimal(str(to_uom.rounding))
            return converted_qty.quantize(rounding)

        return converted_qty


class PricingService:
    NoBasePrice = NoBasePrice

    @staticmethod
    def get_product_price(
        product: Product, quantity: Decimal, date=None, uom: UoM = None
    ) -> Decimal | None:
        """Precio bruto para la cantidad, fecha y unidad; None si la base es OPEN.

        Lanza `NoBasePrice` si el producto no tiene base.
        """
        return PricingService.resolve_product_price(
            product, quantity, date=date, uom=uom
        ).price_gross

    @staticmethod
    def resolve_product_price(
        product: Product, quantity: Decimal, date=None, uom: UoM = None
    ) -> PriceResolution:
        """Precio final, precio de lista y regla aplicada (ADR-0163: mismo motor que los listados)."""
        from .pricing_engine import IncompatibleUoM, resolve_price
        from .pricing_inputs import load_pricing_inputs, uom_ref

        on_date = date or timezone.localdate()
        ctx, rules = load_pricing_inputs([product], on_date)[product.id]
        line_uom = uom_ref(uom) if uom is not None else ctx.base_uom
        try:
            return resolve_price(ctx, rules, Decimal(str(quantity)), line_uom, on_date)
        except IncompatibleUoM as err:
            raise ValidationError(
                f"No se puede convertir de '{uom.name}' a '{product.uom.name}'. "
                f"Las unidades deben pertenecer a la misma categoría."
            ) from err

    class ProductNotFound(Exception):
        pass

    @staticmethod
    def get_effective_sale_price(product_id, quantity, uom_id=None):
        from decimal import Decimal

        from inventory.models import Product, UoM

        try:
            product = Product.objects.get(pk=product_id)
        except Product.DoesNotExist as err:
            raise PricingService.ProductNotFound(f"Product {product_id} not found") from err

        uom = None
        if uom_id:
            try:
                uom = UoM.objects.get(pk=uom_id)
            except UoM.DoesNotExist:
                pass

        resolution = PricingService.resolve_product_price(product, Decimal(str(quantity)), uom=uom)
        if resolution.source == "OPEN":
            return {
                "price": None,
                "price_gross": None,
                "price_net": None,
                "source": "OPEN",
                "rule_id": None,
            }
        price_net = net_from_gross(resolution.price_gross)
        return {
            "price": float(price_net),
            "price_gross": float(resolution.price_gross),
            "price_net": float(price_net),
            "source": resolution.source,
            "rule_id": resolution.rule.pk if resolution.rule is not None else None,
        }

    @staticmethod
    def get_effective_price(product, quantity, uom_id):
        return PricingService.get_effective_sale_price(product.id, quantity, uom_id)


class UoMService:
    """
    Servicio centralizado para gestión de Unidades de Medida (UoM).

    Proporciona funcionalidades de:
    - Conversión entre unidades de la misma categoría
    - Validación de compatibilidad de UoMs
    - Obtención de UoMs permitidos según contexto
    - Formateo inteligente de cantidades para display
    """

    @staticmethod
    def get_cached_uom_name(uid: int) -> str | None:
        """
        Retorna el nombre de la Unidad de Medida (UoM) usando caché en memoria
        para evitar N+1 (Mecánicamente extraído fuera de los serializadores).
        """
        from functools import lru_cache

        from inventory.models import UoM

        @lru_cache(maxsize=32)
        def _get_uom_name(uom_id):
            try:
                return UoM.objects.get(pk=int(uom_id)).name
            except (UoM.DoesNotExist, TypeError, ValueError):
                return None

        return _get_uom_name(uid)

    @staticmethod
    def get_cached_uom_abbr(uid: int) -> str | None:
        """
        Retorna la abreviación de la UoM usando caché en memoria.
        Fallback a name si abbreviation está vacío.
        """
        from functools import lru_cache

        from inventory.models import UoM

        @lru_cache(maxsize=32)
        def _get_uom_abbr(uom_id):
            try:
                uom = UoM.objects.get(pk=int(uom_id))
                return uom.abbreviation or uom.name
            except (UoM.DoesNotExist, TypeError, ValueError):
                return None

        return _get_uom_abbr(uid)

    @staticmethod
    def convert_quantity(qty: Decimal, from_uom: UoM, to_uom: UoM) -> Decimal:
        """
        Convierte cantidad entre UoMs de la misma categoría.

        Args:
            qty: Cantidad en unidad origen
            from_uom: UoM origen
            to_uom: UoM destino

        Returns:
            Cantidad convertida en unidad destino

        Raises:
            ValidationError: Si las UoMs son de categorías diferentes

        Examples:
            >>> convert_quantity(Decimal('1.5'), kg_uom, g_uom)
            Decimal('1500')
            >>> convert_quantity(Decimal('2'), rollo_uom, metro_uom)  # 1 rollo = 50m
            Decimal('100')
        """
        if not UoMService.validate_uom_compatibility(from_uom, to_uom):
            raise ValidationError(
                f"No se puede convertir de '{from_uom.name}' ({from_uom.category.name}) "
                f"a '{to_uom.name}' ({to_uom.category.name}). "
                f"Las unidades deben pertenecer a la misma categoría."
            )

        # Si son la misma UoM, no hay conversión
        if from_uom.id == to_uom.id:
            return qty

        # Conversión usando ratios
        # Fórmula: qty_to = qty_from * (ratio_from / ratio_to)
        # Ejemplo: 1.5 kg a g -> 1.5 * (1.0 / 0.001) = 1500 g
        from_ratio = Decimal(str(from_uom.ratio))
        to_ratio = Decimal(str(to_uom.ratio))

        if to_ratio == 0:
            raise ValidationError(f"La UoM '{to_uom.name}' tiene un ratio inválido (0).")

        converted_qty = qty * (from_ratio / to_ratio)

        # Aplicar redondeo de la UoM destino
        rounding = Decimal(str(to_uom.rounding))
        return converted_qty.quantize(rounding)

    @staticmethod
    def unit_factor(from_uom: UoM | None, to_uom: UoM | None) -> Decimal:
        """Cuántas `to_uom` hay en una `from_uom`; 1 si falta alguna."""
        if not from_uom or not to_uom or from_uom.pk == to_uom.pk:
            return Decimal("1")
        if not UoMService.validate_uom_compatibility(from_uom, to_uom):
            raise ValidationError(
                f"No se puede convertir de '{from_uom.name}' a '{to_uom.name}': "
                "las unidades deben pertenecer a la misma categoría."
            )
        return Decimal(str(from_uom.ratio)) / Decimal(str(to_uom.ratio))

    @staticmethod
    def validate_uom_compatibility(uom1: UoM, uom2: UoM) -> bool:
        """
        Valida que dos UoMs pertenezcan a la misma categoría.

        Args:
            uom1: Primera UoM
            uom2: Segunda UoM

        Returns:
            True si son compatibles (misma categoría), False en caso contrario
        """
        return uom1.category_id == uom2.category_id

    @staticmethod
    def get_allowed_uoms_for_context(product: Product, context: str) -> QuerySet:
        """
        Retorna UoMs permitidos según contexto.

        Args:
            product: Producto para el cual obtener UoMs
            context: Contexto de uso ('sale', 'purchase', 'bom', 'stock')

        Returns:
            QuerySet de UoMs permitidos

        Context behaviors:
            - 'sale': uom base + allowed_sale_uoms (restrictivo)
            - 'purchase': TODA la categoría del uom base (flexible)
            - 'bom': TODA la categoría del uom base (flexible)
            - 'stock': solo uom base
        """
        if not product.uom:
            return UoM.objects.none()

        if context == "stock":
            # Solo la unidad base
            return UoM.objects.filter(id=product.uom.id)

        elif context == "sale":
            # Base + allowed_sale_uoms (restrictivo)
            allowed_ids = [product.uom.id]
            allowed_ids.extend(product.allowed_sale_uoms.values_list("id", flat=True))
            return UoM.objects.filter(id__in=allowed_ids, is_active=True)

        elif context in ["purchase", "bom"]:
            # Toda la categoría (flexible)
            return UoM.objects.filter(category=product.uom.category, is_active=True).order_by(
                "ratio"
            )

        else:
            raise ValueError(
                f"Contexto inválido: '{context}'. Use: 'sale', 'purchase', 'bom', o 'stock'"
            )

    @staticmethod
    def get_smart_display_uom(
        qty: Decimal, base_uom: UoM, preloaded_smaller: list | None = None
    ) -> Tuple[Decimal, UoM]:
        """
        Determina la mejor UoM para mostrar una cantidad.

        Lógica:
        1. Si qty >= 1 en base_uom -> retorna (qty, base_uom)
        2. Si qty < 1 -> busca UoM más pequeño donde qty >= 1
        3. Si no encuentra -> retorna (qty, base_uom) en decimales

        Args:
            qty: Cantidad en unidad base
            base_uom: UoM base del producto
            preloaded_smaller: Lista pre-cargada de UoMs más pequeñas (orden desc por ratio)
                para evitar N+1 en reportes; si es None se consulta la BD.

        Returns:
            Tupla (cantidad_convertida, uom_display)

        Examples:
            >>> get_smart_display_uom(Decimal('0.5'), kg_uom)
            (Decimal('500'), g_uom)
            >>> get_smart_display_uom(Decimal('100'), kg_uom)
            (Decimal('100'), kg_uom)
        """
        # Si qty >= 1, usar la unidad base
        if qty >= 1:
            return (qty, base_uom)

        # Buscar UoMs más pequeños de la misma categoría
        if preloaded_smaller is not None:
            smaller_uoms = preloaded_smaller
        else:
            smaller_uoms = UoM.objects.filter(
                category=base_uom.category, ratio__lt=base_uom.ratio, is_active=True
            ).order_by("-ratio")  # De mayor a menor (más cercano a base primero)

        for smaller_uom in smaller_uoms:
            try:
                converted_qty = UoMService.convert_quantity(qty, base_uom, smaller_uom)
                # Si la cantidad convertida es >= 1, usar esta UoM
                if converted_qty >= 1:
                    return (converted_qty, smaller_uom)
            except ValidationError:
                continue

        # Fallback: retornar en base con decimales
        return (qty, base_uom)

    @staticmethod
    def format_quantity_display(
        qty: Decimal,
        base_uom: UoM,
        smart_convert: bool = True,
        preloaded_smaller: list | None = None,
    ) -> str:
        """
        Formatea cantidad con unidad para display.

        Usa abbreviation para sufijo compacto, name_plural cuando qty != 1,
        name_singular como fallback.

        Args:
            qty: Cantidad en unidad base
            base_uom: UoM base del producto
            smart_convert: Si True, convierte cantidades < 1 a unidad menor
            preloaded_smaller: Lista pre-cargada de UoMs más pequeñas (evita N+1)

        Returns:
            String formateado con cantidad y unidad

        Examples:
            >>> format_quantity_display(Decimal('100'), kg_uom)
            '100 kg'
            >>> format_quantity_display(Decimal('0.5'), kg_uom, smart_convert=True)
            '500 g'
            >>> format_quantity_display(Decimal('0.5'), kg_uom, smart_convert=False)
            '0.5 kg'
        """
        if smart_convert and qty < 1:
            display_qty, display_uom = UoMService.get_smart_display_uom(
                qty, base_uom, preloaded_smaller=preloaded_smaller
            )
        else:
            display_qty, display_uom = qty, base_uom

        # Formatear cantidad (eliminar ceros innecesarios)
        # NOTA: Decimal.normalize() usa notación científica para enteros
        # (ej: Decimal('100').normalize() → '1E+2'). Para evitarlo,
        # usamos quantize(1) en cantidades enteras.
        qty_str = str(
            display_qty.quantize(Decimal("1."))
            if display_qty == display_qty.to_integral()
            else display_qty.normalize()
        )

        # Seleccionar nombre según cantidad: abbreviation > plural/singular > name
        if display_uom.abbreviation:
            unit_str = display_uom.abbreviation
        elif Decimal(qty_str) == 1:
            unit_str = display_uom.name_singular or display_uom.name
        else:
            unit_str = display_uom.name_plural or display_uom.name

        return f"{qty_str} {unit_str}"

    @staticmethod
    def get_conversion_hint(qty: Decimal, from_uom: UoM, to_uom: UoM) -> str:
        """
        Genera un hint de conversión para mostrar al usuario.

        Args:
            qty: Cantidad en unidad origen
            from_uom: UoM origen
            to_uom: UoM destino (típicamente la base)

        Returns:
            String con hint de conversión

        Example:
            >>> get_conversion_hint(Decimal('2'), rollo_uom, metro_uom)
            '2 Rollos = 100 Metros (stock)'
        """
        if from_uom.id == to_uom.id:
            return ""

        try:
            converted_qty = UoMService.convert_quantity(qty, from_uom, to_uom)
            from_label = from_uom.display_abbr
            to_label = to_uom.display_abbr

            def _fmt_no_sci(val: Decimal) -> str:
                return str(
                    val.quantize(Decimal("1.")) if val == val.to_integral() else val.normalize()
                )

            from_str = f"{_fmt_no_sci(qty)} {from_label}"
            to_str = f"{_fmt_no_sci(converted_qty)} {to_label}"
            return f"{from_str} = {to_str} (stock)"
        except ValidationError:
            return ""


def net_write_to_gross(data: dict, net_key: str, gross_key: str, *, clear_on_none: bool) -> dict:
    """ADR-0151: una escritura solo-neto se convierte a bruto (el bruto manda si vienen ambos).

    Se pre-convierte porque save() no ve el bruto viejo y lo re-derivaría sobre el neto nuevo.
    Con ``clear_on_none``, un neto None explícito (sin bruto) limpia también el bruto.
    """
    if clear_on_none and gross_key in data and data[gross_key] is None and net_key not in data:
        # Bruto None explícito sin neto: limpia ambos (si no, save() re-derivaría el bruto del neto viejo).
        data[net_key] = None
        return data
    if gross_key in data and data[gross_key] == 0 and net_key not in data:
        # Bruto 0 explícito sin neto es autoritativo (no "sin definir"): save() trataría 0 como
        # ausente y re-derivaría el bruto del neto viejo de la instancia.
        data[net_key] = data[gross_key]
        return data
    if data.get(gross_key) is not None or net_key not in data:
        return data
    net = data[net_key]
    if net is not None:
        data[gross_key] = gross_from_net(net)
    elif clear_on_none:
        data[gross_key] = None
    return data


class ProductService:
    @staticmethod
    @transaction.atomic
    def create_product(validated_data: dict) -> "Product":
        """
        Creates a Product and its related graph (BOMs, pricing rules, attribute values,
        allowed sale UoMs, and initial variant generation) atomically.

        The serializer must extract all nested/M2M fields before calling this method,
        passing them as part of ``validated_data``.
        """
        from production.models import BillOfMaterials
        from production.services import BillOfMaterialsService

        boms_data = validated_data.pop("boms", [])
        allowed_sale_uoms = validated_data.pop("allowed_sale_uoms", [])
        attribute_values = validated_data.pop("attribute_values", [])
        variant_generation_selection = validated_data.pop("variant_generation_selection", None)
        new_variants = validated_data.pop("new_variants", None)
        pricing = validated_data.pop("pricing", None)
        barcodes = validated_data.pop("barcodes", None)

        assert_can_be_template(validated_data)
        product = Product(**validated_data)
        if product.parent_template_id:
            set_variant_name(product, product.name, attribute_values)
        product.save()
        check_sku_is_not_a_barcode(product)
        sync_barcodes(product, barcodes)
        apply_product_pricing(product, pricing)

        if allowed_sale_uoms:
            product.allowed_sale_uoms.set(allowed_sale_uoms)

        if attribute_values:
            product.attribute_values.set(attribute_values)
        if product.parent_template_id and product.is_active:
            assert_variant_fits(product)

        for bom_data in boms_data:
            lines_data = bom_data.pop("lines", [])
            bom = BillOfMaterials.objects.create(product=product, **bom_data)
            BillOfMaterialsService.create_lines(bom, lines_data)

        if variant_generation_selection:
            if not product.has_variants:
                raise ValidationError("Active la opción de variantes antes de generarlas.")
            ProductService.generate_variants(product, variant_generation_selection)
        if new_variants:
            ProductService.save_variants(product, new_variants)

        ensure_sellable_has_base(product)  # I3
        return product

    @staticmethod
    @transaction.atomic
    def update_product(instance: "Product", validated_data: dict) -> "Product":
        """
        Updates a Product and its related graph atomically.

        Handles:
        - Standard scalar field updates
        - M2M sync (allowed_sale_uoms, attribute_values)
        - Variant field propagation to child variants
        - BOM sync (create/update/delete)
        - Pricing rules upsert (`pricing`, ADR-0163)
        - Inline variant_updates (`name`, `code`, `barcodes` and `pricing` per variant)
        """
        from production.models import BillOfMaterials
        from production.services import BillOfMaterialsService

        boms_data = validated_data.pop("boms", None)
        allowed_sale_uoms = validated_data.pop("allowed_sale_uoms", None)
        attribute_values = validated_data.pop("attribute_values", None)
        variant_generation_selection = validated_data.pop("variant_generation_selection", None)
        variant_updates = validated_data.pop("variant_updates", None)
        pricing = validated_data.pop("pricing", None)
        barcodes = validated_data.pop("barcodes", None)

        if instance.parent_template_id:
            assert_shared_fields_are_kept(instance, validated_data, allowed_sale_uoms)
        else:
            assert_type_is_kept(instance, validated_data)
        assert_can_be_template(validated_data, instance)
        restored = validated_data.get("is_active", instance.is_active) and not instance.is_active
        previous_name = instance.name
        previous_can_be_sold = instance.can_be_sold
        previous_frozen = frozen_values(instance)
        # Standard scalar update
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if instance.parent_template_id and (
            "name" in validated_data or attribute_values is not None
        ):
            values = attribute_values
            if values is None:
                values = instance.attribute_values.all()
            requested = validated_data.get("name", instance.variant_display_name)
            set_variant_name(instance, requested, values)
        instance.save()
        if "code" in validated_data:
            check_sku_is_not_a_barcode(instance)
        sync_barcodes(instance, barcodes)
        apply_product_pricing(instance, pricing)

        if allowed_sale_uoms is not None:
            instance.allowed_sale_uoms.set(allowed_sale_uoms)

        values_changed = attribute_values is not None and (
            {v.pk for v in attribute_values}
            != set(instance.attribute_values.values_list("pk", flat=True))
        )
        if values_changed:
            instance.attribute_values.set(attribute_values)
        if instance.parent_template_id and instance.is_active and (restored or values_changed):
            assert_variant_fits(instance)

        if variant_generation_selection:
            if not instance.has_variants:
                raise ValidationError("Active la opción de variantes antes de generarlas.")
            ProductService.generate_variants(instance, variant_generation_selection)

        if not instance.parent_template_id:
            propagate_to_variants(
                instance,
                before=previous_frozen,
                can_be_sold_changed=instance.can_be_sold != previous_can_be_sold,
            )
            if instance.name != previous_name:
                refresh_auto_names(Product.objects.filter(parent_template=instance))

        # BOM sync: delete missing, update existing, create new
        if boms_data is not None:
            existing_boms = {b.id: b for b in instance.boms.all()}
            incoming_ids = [b.get("id") for b in boms_data if b.get("id")]

            for bom_id, bom_obj in existing_boms.items():
                if bom_id not in incoming_ids:
                    bom_obj.delete()

            for bom_item in boms_data:
                bom_id = bom_item.get("id")
                lines_data = bom_item.pop("lines", [])
                bom_item.pop("id", None)

                if bom_id and bom_id in existing_boms:
                    bom = existing_boms[bom_id]
                    for attr, value in bom_item.items():
                        setattr(bom, attr, value)
                    bom.save()
                    BillOfMaterialsService.replace_lines(bom, lines_data)
                else:
                    bom = BillOfMaterials.objects.create(product=instance, **bom_item)
                    BillOfMaterialsService.create_lines(bom, lines_data)

        apply_variant_updates(instance, variant_updates)

        ensure_sellable_has_base(instance)  # I3 (también si solo cambia can_be_sold)
        return instance

    @staticmethod
    def bulk_annotate_reserved_qty(products):
        """
        Calculates reserved quantity for a list of products in bulk to avoid N+1 queries.
        Injects an 'annotated_qty_reserved' attribute into each product instance.
        Performs exactly 3 queries regardless of the number of products.
        """
        if not products:
            return

        from decimal import Decimal

        from .reservations import (
            draft_cart_reservations,
            open_ot_reservations,
            pending_sale_reservations,
        )

        # The components of each product's prefetched BOMs are annotated too: the manufacturable
        # quantity subtracts what they have reserved (ADR-0237), with no query per component.
        targets = list(products)
        for product in products:
            cache = getattr(product, "_prefetched_objects_cache", {})
            for bom in cache.get("boms", []):
                bom_cache = getattr(bom, "_prefetched_objects_cache", {})
                for line in bom_cache.get("lines", []):
                    component = line._state.fields_cache.get("component")  # only if prefetched
                    if component is not None:
                        targets.append(component)
                    line_cache = getattr(line, "_prefetched_objects_cache", {})
                    for sub in line_cache.get("substitutes", []):
                        sub_component = sub._state.fields_cache.get("component")
                        if sub_component is not None:
                            targets.append(sub_component)

        products = targets
        product_ids = list({p.id for p in products})
        reserved_map = {pid: Decimal("0.0") for pid in product_ids}

        for source in (pending_sale_reservations, draft_cart_reservations, open_ot_reservations):
            for product_id, quantity in source(product_ids).items():
                reserved_map[product_id] += quantity

        # Inject into products
        for p in products:
            p.annotated_qty_reserved = reserved_map[p.id]

    @staticmethod
    def bulk_annotate_pricing(products):
        """
        Anota `annotated_effective_price` (bruto) y `annotated_effective_price_net` en cada producto,
        para cantidad 1 en su unidad base. Mismo motor que la línea de venta (ADR-0163); un número de
        queries constante (ADR-0118). OPEN o sin base → None en ambos (sin base se registra un aviso).
        """
        if not products:
            return

        from accounting.utils import get_vat_multiplier

        from .pricing_engine import resolve_price
        from .pricing_inputs import load_pricing_inputs

        vat_mult = get_vat_multiplier()  # una vez por lista, no por fila
        today = timezone.localdate()
        inputs = load_pricing_inputs(products, today)
        for p in products:
            ctx, rules = inputs[p.id]
            try:
                gross = resolve_price(
                    ctx, rules, Decimal("1"), ctx.base_uom, today, vat_mult
                ).price_gross
            except NoBasePrice:
                logger.warning("Producto %s sin precio base", p.id)
                gross = None
            p.annotated_effective_price = gross
            p.annotated_effective_price_net = (
                net_from_gross(gross, vat_mult) if gross is not None else None
            )

    @staticmethod
    def check_archiving_restrictions(product: Product):
        """
        Checks for dependencies that prevent archiving a product.
        Returns a list of dicts with {type, label, description, count, link} for feedback.
        """
        restrictions = []

        # 0. Variantes activas: se quedarían vendiéndose sin plantilla
        active_variants = product.variants.filter(is_active=True).count()
        if active_variants:
            restrictions.append(
                {
                    "type": "variants",
                    "label": "Variantes activas",
                    "description": f"El producto tiene {active_variants} variante(s) activa(s).",
                    "action_hint": "Archive primero sus variantes.",
                    "count": active_variants,
                    "link": "/inventory/products",
                }
            )

        # 1. Stock
        on_hand = product.qty_on_hand
        if on_hand > 0:
            restrictions.append(
                {
                    "type": "stock",
                    "label": "Stock Activo",
                    "description": f"El producto tiene {on_hand} {product.uom.name if product.uom else ''} en inventario.",
                    "action_hint": "Ajuste el stock a cero para proceder.",
                    "count": float(on_hand),
                    "link": "/inventory/stock",
                }
            )

        # 2. BOM as component
        from production.models import BillOfMaterialsLine

        bom_lines = BillOfMaterialsLine.objects.filter(component=product, bom__active=True)
        if bom_lines.exists():
            restrictions.append(
                {
                    "type": "bom_component",
                    "label": "Componente de BOM",
                    "description": f"Este producto es parte de {bom_lines.count()} Lista(s) de Materiales activa(s).",
                    "action_hint": "Elimine el producto de los BOMs o desactive los BOMs para proceder.",
                    "count": bom_lines.count(),
                    "link": "/production/boms",
                }
            )

        # 3. BOM as finished product
        from production.models import BillOfMaterials

        boms = BillOfMaterials.objects.filter(product=product, active=True)
        if boms.exists():
            restrictions.append(
                {
                    "type": "bom_parent",
                    "label": "Producto con BOM",
                    "description": "Este producto tiene una Lista de Materiales activa.",
                    "action_hint": "Desactive el BOM del producto para proceder.",
                    "count": boms.count(),
                    "link": "/production/boms",
                }
            )

        # 4. Pending Work Orders
        from production.models import WorkOrder

        pending_ots = WorkOrder.objects.filter(
            models.Q(product=product)
            | models.Q(sale_line__product=product)
            | models.Q(materials__component=product),
            status__in=[WorkOrder.Status.DRAFT, WorkOrder.Status.IN_PROGRESS],
        ).distinct()
        if pending_ots.exists():
            restrictions.append(
                {
                    "type": "work_order",
                    "label": "Órdenes de Trabajo Pendientes",
                    "description": f"Hay {pending_ots.count()} OT(s) en proceso que requieren o fabrican este producto.",
                    "action_hint": "Finalice, cierre o anule las OTs pendientes para proceder.",
                    "count": pending_ots.count(),
                    "link": "/production/orders",
                }
            )

        # 5. Pending Sale Orders
        from sales.models import SaleLine, SaleOrder

        pending_sales = (
            SaleLine.objects.filter(
                product=product,
                order__status__in=[SaleOrder.Status.DRAFT, SaleOrder.Status.CONFIRMED],
            )
            .exclude(order__delivery_status=SaleOrder.DeliveryStatus.DELIVERED)
            .distinct()
        )
        if pending_sales.exists():
            restrictions.append(
                {
                    "type": "sale_order",
                    "label": "Ordenes de Venta Pendientes",
                    "description": f"Hay {pending_sales.count()} Nota(s) de Venta con despachos pendientes.",
                    "action_hint": "Complete los despachos o anule las Ordenes de Venta para proceder.",
                    "count": pending_sales.count(),
                    "link": "/sales/dtes/orders",
                }
            )

        # 6. Pending Purchase Orders
        from purchasing.models import PurchaseLine, PurchaseOrder

        pending_purchases = (
            PurchaseLine.objects.filter(
                product=product,
                order__status__in=[PurchaseOrder.Status.DRAFT, PurchaseOrder.Status.CONFIRMED],
            )
            .exclude(order__receiving_status=PurchaseOrder.ReceivingStatus.RECEIVED)
            .distinct()
        )
        if pending_purchases.exists():
            restrictions.append(
                {
                    "type": "purchase_order",
                    "label": "Órdenes de Compra en Proceso",
                    "description": f"Hay {pending_purchases.count()} Orden(es) de Compra pendientes de recepción.",
                    "action_hint": "Finalice las recepciones o anule las órdenes para proceder.",
                    "count": pending_purchases.count(),
                    "link": "/purchasing/dtes/orders",
                }
            )

        # 7. Active Subscriptions
        from .models import Subscription

        active_subs = Subscription.objects.filter(
            product=product, status=Subscription.Status.ACTIVE
        )
        if active_subs.exists():
            restrictions.append(
                {
                    "type": "subscription",
                    "label": "Suscripciones Activas",
                    "description": f"Este producto tiene {active_subs.count()} suscripción(es) activa(s).",
                    "action_hint": "Pause o cancele las suscripciones para proceder.",
                    "count": active_subs.count(),
                    "link": "/subscriptions",
                }
            )

        return restrictions

    @staticmethod
    def validate_cart(items: list) -> dict:
        """Valida el stock del carrito completo (consumo agregado, equivalentes por prioridad)."""
        from .cart_validation import validate_cart

        return validate_cart(items)

    @staticmethod
    def check_availability(lines: list) -> dict:
        from decimal import Decimal

        from django.db.models import Prefetch, Sum

        from inventory.models import Product, Stock, UoM

        parsed = []
        product_ids = []
        uom_ids = []
        for line in lines:
            try:
                product_id = int(line.get("product_id"))
            except (TypeError, ValueError):
                continue
            uom_id = line.get("uom_id")
            if uom_id is not None:
                try:
                    uom_id = int(uom_id)
                except (TypeError, ValueError):
                    uom_id = None
            if uom_id:
                uom_ids.append(uom_id)
            product_ids.append(product_id)
            parsed.append((product_id, Decimal(str(line.get("quantity", 0))), uom_id))

        details = []
        all_available = True
        if not parsed:
            return {"available": all_available, "details": details}

        from production.models import BillOfMaterials, BillOfMaterialsLineSubstitute

        products_qs = Product.objects.filter(id__in=product_ids).prefetch_related(
            Prefetch(
                "boms",
                queryset=BillOfMaterials.objects.filter(active=True).prefetch_related(
                    "lines__component",
                    "lines__component__uom",
                    "lines__uom",
                    Prefetch(
                        "lines__substitutes",
                        queryset=BillOfMaterialsLineSubstitute.objects.select_related(
                            "component__uom"
                        ),
                    ),
                ),
            )
        )
        products_by_id = {p.id: p for p in products_qs}
        uoms_by_id = {u.id: u for u in UoM.objects.filter(id__in=uom_ids)} if uom_ids else {}

        components = []
        seen_component_ids = set()
        for product in products_by_id.values():
            if not (product.strategy.can_have_bom and product.has_bom):
                continue
            active_bom = next((b for b in product.boms.all() if b.active), None)
            if active_bom is None:
                continue
            for line_item in active_bom.lines.all():
                comp_product = line_item.component
                if comp_product is not None and comp_product.id not in seen_component_ids:
                    components.append(comp_product)
                    seen_component_ids.add(comp_product.id)
                for sub in line_item.substitutes.all():
                    if sub.component_id not in seen_component_ids:
                        components.append(sub.component)
                        seen_component_ids.add(sub.component_id)

        annotate_products = []
        annotated_ids = set()
        for product in products_by_id.values():
            if product.strategy.tracks_inventory:
                annotate_products.append(product)
                annotated_ids.add(product.id)
        for comp_product in components:
            if comp_product.id not in annotated_ids:
                annotate_products.append(comp_product)
                annotated_ids.add(comp_product.id)

        if annotate_products:
            ProductService.bulk_annotate_reserved_qty(annotate_products)
            stock_map = {
                row["product_id"]: row["total"]
                for row in Stock.objects.filter(product_id__in=annotated_ids)
                .values("product_id")
                .annotate(total=Sum("quantity"))
            }
            for annotate_product in annotate_products:
                annotate_product.annotated_current_stock = stock_map.get(
                    annotate_product.id, Decimal("0")
                )

        for product_id, requested_qty, uom_id in parsed:
            product = products_by_id.get(product_id)
            if product is None:
                continue

            if uom_id and product.uom_id != uom_id:
                uom = uoms_by_id.get(uom_id)
                if uom is not None:
                    requested_qty = requested_qty * uom.ratio

            line_detail = {
                "product_id": product.id,
                "product_name": product.name,
                "requested_qty": float(requested_qty),
                "product_type": product.product_type,
                "missing_components": [],
            }

            if product.strategy.can_have_bom:
                if product.has_bom:
                    manufacturable_qty = product.get_manufacturable_quantity() or 0
                    line_detail["manufacturable_qty"] = float(manufacturable_qty)
                    line_detail["is_available"] = requested_qty <= manufacturable_qty

                    if not line_detail["is_available"]:
                        all_available = False

                        active_bom = next((b for b in product.boms.all() if b.active), None)
                        if active_bom is not None:
                            for line_item in active_bom.lines.all():
                                comp_product = line_item.component
                                if comp_product is None:
                                    continue
                                required_qty = float(line_item.quantity) * float(requested_qty)
                                available_qty = float(
                                    comp_product.annotated_current_stock or 0
                                ) - float(comp_product.annotated_qty_reserved or 0)

                                if required_qty > available_qty:
                                    line_detail["missing_components"].append(
                                        {
                                            "component_id": comp_product.id,
                                            "component_name": comp_product.name,
                                            "required_qty": float(required_qty),
                                            "available_qty": float(available_qty),
                                            "missing_qty": float(required_qty - available_qty),
                                        }
                                    )

            elif product.strategy.tracks_inventory:
                available_qty = float(
                    getattr(product, "annotated_current_stock", None) or 0
                ) - float(getattr(product, "annotated_qty_reserved", None) or 0)
                line_detail["available_qty"] = float(available_qty)
                line_detail["is_available"] = requested_qty <= available_qty

                if not line_detail["is_available"]:
                    all_available = False

            else:
                line_detail["is_available"] = True
                line_detail["available_qty"] = float("inf")

            details.append(line_detail)

        return {"available": all_available, "details": details}

    @staticmethod
    @transaction.atomic
    def create_variant(
        template: Product, values, *, name: str | None = None, sale_uoms=None, **own
    ) -> Product:
        """Crea una variante de ``template`` con ``values`` (ADR-0238).

        Única vía para crear una variante a partir de su plantilla: la usan la app y los datos de
        demostración. ``own`` son datos propios de la variante (p. ej. ``code``). ``sale_uoms``
        evita releer las unidades permitidas de la plantilla al crear varias.
        """
        fields = {f: getattr(template, f) for f in VARIANT_SHARED_FIELDS + VARIANT_INITIAL_FIELDS}
        variant = Product(parent_template=template, **{**fields, **own})
        set_variant_name(variant, name, values)
        variant.save()  # ADR-0163: nace sin BASE propia (INHERIT): su precio es el de la plantilla.
        variant.attribute_values.set(values)
        if sale_uoms is None:
            sale_uoms = list(template.allowed_sale_uoms.all())
        if sale_uoms:
            variant.allowed_sale_uoms.set(sale_uoms)
        return variant

    @staticmethod
    @transaction.atomic
    def update_attribute_value(value: ProductAttributeValue, data: dict) -> ProductAttributeValue:
        """Guarda un valor de atributo y actualiza el nombre automático de sus variantes."""
        for attr, new in data.items():
            setattr(value, attr, new)
        value.save()
        refresh_auto_names(Product.objects.filter(attribute_values=value))
        return value

    @staticmethod
    @transaction.atomic
    def save_variants(template: Product, rows: list) -> dict:
        """Crea, corrige y restaura variantes desde una lista ya revisada (ADR-0239).

        Las variantes que no vienen en ``rows`` no cambian. Es todo o nada. Devuelve los ids en
        ``created``, ``updated`` y ``restored``.
        """
        # El bloqueo evita que dos guardados simultáneos creen la misma combinación.
        template = (
            Product.objects.select_for_update(of=("self",))
            .select_related("category", "uom", "sale_uom", "purchase_uom")
            .get(pk=template.pk)
        )
        if template.parent_template_id or not template.has_variants or not template.is_active:
            raise ValidationError("El producto no usa variantes o está archivado.")
        reviewed = review_rows(template, rows)

        result: dict[str, list[int]] = {"created": [], "updated": [], "restored": []}
        sale_uoms = list(template.allowed_sale_uoms.all())
        new_rows = sum(row.variant is None for row in reviewed)
        codes = iter(next_internal_codes(template.category, new_rows) if new_rows else [])
        for row in reviewed:
            if row.variant is None:
                variant = ProductService.create_variant(
                    template,
                    row.values,
                    name=row.data.get("name"),
                    sale_uoms=sale_uoms,
                    internal_code=next(codes),
                )
                result["created"].append(variant.pk)
                continue
            variant = row.variant
            variant.parent_template = template
            before = (variant.name, variant.variant_display_name)
            current = list(variant.attribute_values.all())
            values = current if row.values is None else row.values
            requested = row.data["name"] if row.has_name else variant.variant_display_name
            set_variant_name(variant, requested, values)
            restored = not variant.is_active
            values_changed = {v.pk for v in values} != {v.pk for v in current}
            variant.is_active = True
            if restored or values_changed or before != (variant.name, variant.variant_display_name):
                variant.save()
                result["restored" if restored else "updated"].append(variant.pk)
            if values_changed:
                variant.attribute_values.set(values)
        return result

    @staticmethod
    def generate_variants(template: Product, selection: list) -> dict:
        """
        Generates product variants for a given template and attribute selection.
        selection: List of {attribute: id, values: [ids]}
        ``skipped`` son las combinaciones que ya existen; ``skipped_archived``, cuántas de ellas
        están archivadas (se restauran, no se vuelven a crear).
        """
        if not template.has_variants:
            raise ValidationError("El producto no tiene activada la opción de variantes.")

        if not isinstance(selection, list):
            raise ValidationError("La selección de variantes no es válida.")

        # Prepare lists of values for each attribute
        attr_values_lists = []
        selected_attributes = set()
        for item in selection:
            if not isinstance(item, dict):
                raise ValidationError("Cada selección debe especificar un atributo y sus valores.")
            try:
                attr_id = int(item.get("attribute"))
            except (TypeError, ValueError):
                raise ValidationError("El atributo seleccionado no es válido.") from None
            if attr_id in selected_attributes:
                raise ValidationError("No repita atributos en la selección de variantes.")
            selected_attributes.add(attr_id)
            val_ids = item.get("values", [])
            if not isinstance(val_ids, list):
                raise ValidationError("Los valores seleccionados deben enviarse como una lista.")
            if val_ids:
                try:
                    normalized_ids = {int(value_id) for value_id in val_ids}
                except (TypeError, ValueError):
                    raise ValidationError("Uno o más valores de atributo no son válidos.") from None
                values = list(
                    ProductAttributeValue.objects.filter(
                        id__in=normalized_ids,
                        attribute_id=attr_id,
                    )
                )
                if len(values) != len(normalized_ids):
                    raise ValidationError(
                        "Uno o más valores no pertenecen al atributo seleccionado."
                    )
                if values:
                    attr_values_lists.append(values)

        if not attr_values_lists:
            raise ValidationError("Debe seleccionar valores de atributos.")

        # Cartesian product of attribute values
        combinations = list(itertools.product(*attr_values_lists))
        if len(combinations) > MAX_VARIANTS:
            raise ValidationError(
                f"La selección genera {len(combinations)} variantes; el máximo es "
                f"{MAX_VARIANTS}. Reduzca los valores seleccionados."
            )

        # Existing variants are compared in memory: one lookup per combination would be
        # Θ(combinations × variants) round-trips.
        current = variants_with_values(template)
        assert_same_attributes(current, frozenset(v.attribute_id for v in combinations[0]))
        existing: dict[frozenset, bool] = {}
        for variant in current:
            signature = frozenset(value.pk for value in variant.attribute_values.all())
            existing[signature] = existing.get(signature, False) or variant.is_active
        missing = [c for c in combinations if frozenset(v.pk for v in c) not in existing]
        assert_has_room(len(current), len(missing))
        codes = iter(next_internal_codes(template.category, len(missing)))
        created_count = 0
        skipped_count = 0
        archived_count = 0

        sale_uoms = list(template.allowed_sale_uoms.all())
        with transaction.atomic():
            for combo in combinations:
                signature = frozenset(val.pk for val in combo)
                if signature in existing:
                    skipped_count += 1
                    archived_count += not existing[signature]
                    continue

                ProductService.create_variant(
                    template, combo, sale_uoms=sale_uoms, internal_code=next(codes)
                )
                existing[signature] = True

                created_count += 1

        return {
            "success": True,
            "created": created_count,
            "skipped": skipped_count,
            "skipped_archived": archived_count,
        }

    @staticmethod
    @transaction.atomic
    def bulk_clone_bom(
        template: Product, variant_ids: list | None = None, *, source_id=None, replace: bool = False
    ) -> dict:
        """Copia una LdM vigente a las variantes activas de ``template`` (#851).

        El origen es la plantilla o la variante ``source_id``. Sin ``replace``, las variantes que
        ya tienen LdM vigente se omiten; con ``replace``, la suya queda no vigente: nunca se borra.
        Sin ``variant_ids`` alcanza a todas. Devuelve los ids en ``created``, ``replaced`` y
        ``skipped``.
        """
        from production.models import BillOfMaterials
        from production.services import BillOfMaterialsService

        # El bloqueo evita que dos copias simultáneas dejen dos LdM nuevas en la misma variante.
        variants = {
            v.pk: v
            for v in template.variants.select_for_update(of=("self",))
            .filter(is_active=True)
            .order_by("pk")
        }
        try:
            target_ids = [int(pk) for pk in variant_ids] if variant_ids else list(variants)
            source_pk = int(source_id) if source_id else template.pk
        except (TypeError, ValueError):
            raise ValidationError("Las variantes indicadas no son válidas.") from None
        if set(target_ids) - set(variants) or source_pk not in {template.pk, *variants}:
            raise ValidationError("Elija variantes activas de este producto.")

        source_bom = BillOfMaterials.objects.filter(product_id=source_pk, active=True).first()
        if not source_bom:
            raise ValidationError("El producto de origen no tiene una LdM vigente para copiar.")
        targets = [variants[pk] for pk in dict.fromkeys(target_ids) if pk != source_pk]
        if any(v.product_type != Product.Type.MANUFACTURABLE for v in targets):
            raise ValidationError("Solo se puede copiar una LdM a variantes fabricables.")

        with_bom = set(
            BillOfMaterials.objects.filter(product__in=targets, active=True).values_list(
                "product_id", flat=True
            )
        )
        result = {"created": [], "replaced": [], "skipped": []}
        for variant in targets:
            if variant.pk in with_bom and not replace:
                result["skipped"].append(variant.pk)
                continue
            # `save()` deja no vigente la LdM anterior y marca `has_bom`.
            new_bom = BillOfMaterials.objects.create(
                product=variant,
                name=source_bom.name,
                active=True,
                yield_quantity=source_bom.yield_quantity,
                yield_uom=source_bom.yield_uom,
                estimated_prepress_min=source_bom.estimated_prepress_min,
                estimated_press_min=source_bom.estimated_press_min,
                estimated_postpress_min=source_bom.estimated_postpress_min,
            )
            BillOfMaterialsService.clone_lines(source_bom, new_bom)
            result["replaced" if variant.pk in with_bom else "created"].append(variant.pk)
        return result

    @staticmethod
    def toggle_favorite(product, user):
        from .models import ProductFavorite

        favorite, created = ProductFavorite.objects.get_or_create(user=user, product=product)
        if not created:
            favorite.delete()
            return False
        return True


class InventoryCountService:
    """Logica de negocio para conteos de inventario."""

    @staticmethod
    @transaction.atomic
    def create_count(*, warehouse_id: int, user, notes: str = "") -> InventoryCount:
        """El conteo empieza vacío: las líneas las elige el usuario."""
        warehouse = Warehouse.objects.get(id=warehouse_id)
        return InventoryCount.objects.create(
            warehouse=warehouse,
            created_by=user,
            notes=notes,
            status=InventoryCount.Status.IN_PROGRESS,
        )

    @staticmethod
    def _lock_editable(count_id: int) -> InventoryCount:
        # El bloqueo serializa dos altas simultáneas del mismo producto.
        count = InventoryCount.objects.select_for_update().get(id=count_id)
        if count.status != InventoryCount.Status.IN_PROGRESS:
            raise ValidationError("Solo se pueden editar conteos en progreso.")
        return count

    @staticmethod
    def _countable_products():
        return Product.objects.filter(
            product_type=Product.Type.STORABLE,
            track_inventory=True,
            is_active=True,
            has_variants=False,
        )

    @staticmethod
    def _create_lines(count: InventoryCount, products) -> int:
        from .models import Stock

        products = list(products.select_related("uom").order_by("name", "id"))
        stock = dict(
            Stock.objects.filter(warehouse_id=count.warehouse_id, product__in=products).values_list(
                "product_id", "quantity"
            )
        )
        bulk_create_with_history(
            [
                InventoryCountLine(
                    count=count,
                    product=product,
                    theoretical_qty=stock.get(product.id, 0),
                    unit_cost=product.cost_price or 0,
                    uom_name=product.uom.name if product.uom else "",
                )
                for product in products
            ],
            InventoryCountLine,
        )
        return len(products)

    @staticmethod
    @transaction.atomic
    def add_line(*, count_id: int, product_id: int) -> None:
        count = InventoryCountService._lock_editable(count_id)
        if count.lines.filter(product_id=product_id).exists():
            raise ValidationError("El producto ya está en el conteo.")
        products = InventoryCountService._countable_products().filter(id=product_id)
        if not InventoryCountService._create_lines(count, products):
            raise ValidationError(
                "Solo se pueden contar productos almacenables activos con control de inventario."
            )

    @staticmethod
    @transaction.atomic
    def add_storable_lines(*, count_id: int) -> int:
        count = InventoryCountService._lock_editable(count_id)
        products = InventoryCountService._countable_products().exclude(
            id__in=count.lines.values("product_id")
        )
        return InventoryCountService._create_lines(count, products)

    @staticmethod
    @transaction.atomic
    def remove_line(*, count_id: int, line_id: int) -> None:
        count = InventoryCountService._lock_editable(count_id)
        deleted, _ = count.lines.filter(id=line_id).delete()
        if not deleted:
            raise ValidationError("La línea no pertenece a este conteo.")

    @staticmethod
    @transaction.atomic
    def save_lines(*, count_id: int, updates: list) -> InventoryCount:
        count = InventoryCountService._lock_editable(count_id)

        for update in updates:
            InventoryCountLine.objects.filter(id=update["line_id"], count=count).update(
                counted_qty=update["counted_qty"]
            )

        return InventoryCount.objects.get(id=count_id)

    @staticmethod
    @transaction.atomic
    def apply_count(*, count_id: int, user) -> InventoryDocument:
        from django.db.models import F

        # Bloqueado: una edición o un segundo «aplicar» simultáneos esperan a este.
        count = InventoryCount.objects.select_for_update().get(id=count_id)
        if count.status != InventoryCount.Status.IN_PROGRESS:
            raise ValidationError("Solo se pueden aplicar conteos en progreso.")

        if not count.lines.exists():
            raise ValidationError("El conteo no tiene líneas.")

        lines_with_diff = count.lines.filter(counted_qty__isnull=False).exclude(
            counted_qty=F("theoretical_qty")
        )

        if not lines_with_diff.exists():
            count.status = InventoryCount.Status.APPLIED
            count.applied_at = timezone.now()
            count.save()
            return None

        doc = InventoryDocument.objects.create(
            document_type=InventoryDocument.Type.ADJUSTMENT,
            status=InventoryDocument.Status.DRAFT,
            notes=f"Ajuste por conteo #{count.id}. {count.notes}".strip(),
            created_by=user,
        )

        details = []
        for line in lines_with_diff:
            diff = line.counted_qty - line.theoretical_qty
            details.append(
                InventoryDocumentDetail(
                    document=doc,
                    product=line.product,
                    quantity=diff,
                    unit_cost=line.unit_cost,
                    warehouse=count.warehouse,
                )
            )
        InventoryDocumentDetail.objects.bulk_create(details)

        InventoryService.confirmar_documento(doc, user=user, generate_accounting=True)

        count.document = doc
        count.status = InventoryCount.Status.APPLIED
        count.applied_at = timezone.now()
        count.save()

        return doc


def build_stock_report(query_params):
    from core.cache import cache_report

    from .selectors import get_stock_report_data

    warehouse_id = query_params.get("warehouse_id")
    if warehouse_id is not None:
        try:
            warehouse_id = int(warehouse_id)
        except (ValueError, TypeError):
            warehouse_id = None

    return cache_report(
        module="inventory",
        endpoint="stock_report",
        params={"warehouse_id": warehouse_id} if warehouse_id else None,
        timeout=60,
        generator=lambda: get_stock_report_data(warehouse_id=warehouse_id),
    )


class WarehouseService:
    @staticmethod
    @transaction.atomic
    def ensure_internal_location(warehouse) -> None:
        """Sin ubicación interna la bodega no puede recibir stock (#489)."""
        from inventory.models import Location

        if not Location.objects.filter(
            warehouse=warehouse, location_type=Location.Type.INTERNAL
        ).exists():
            Location.objects.create(
                warehouse=warehouse, location_type=Location.Type.INTERNAL, name=warehouse.name
            )
