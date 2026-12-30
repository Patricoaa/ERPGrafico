import logging
from decimal import Decimal
from typing import TYPE_CHECKING

from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Prefetch, prefetch_related_objects
from django.utils import timezone

from accounting.glosa_builder import GlosaBuilder, Roles
from accounting.models import JournalEntry, JournalItem
from accounting.services import AccountingMapper, JournalEntryService
from core.services.document import DocumentRegistry, DocumentService
from inventory.models import Warehouse
from inventory.product_traits import tracks_stock

from .fulfillment import (
    freeze_fulfillment_modes,
    is_quick,
    is_stock,
    is_workshop,
    produced_pending_limit,
    stock_shortfalls,
)
from .models import SaleDelivery, SaleDeliveryLine, SaleLine, SaleOrder

if TYPE_CHECKING:
    from billing.models import Invoice

logger = logging.getLogger(__name__)


class SalesService:
    @staticmethod
    @transaction.atomic
    def create_sale_order(validated_data: dict) -> SaleOrder:
        """Creates a SaleOrder and its lines atomically."""
        from .models import SaleLine

        lines_data = validated_data.pop("lines", [])
        payment_method_id = validated_data.pop("payment_method_id", None)

        pm_ref = None
        if payment_method_id:
            from treasury.models import PaymentMethod as TreasuryPM

            pm_ref = TreasuryPM.objects.filter(id=payment_method_id).first()

        order = SaleOrder.objects.create(**validated_data, payment_method_ref=pm_ref)

        pricing_inputs = SalesService._pricing_inputs(lines_data)
        for line_data in lines_data:
            SaleLine.objects.create(
                order=order,
                **line_data,
                **SalesService._price_provenance(line_data, pricing_inputs),
            )

        order.recalculate_totals()
        order.save()

        return order

    @staticmethod
    def _pricing_inputs(lines_data: list[dict]) -> dict | None:
        """Prices of every line in one read; `None` if it fails: each line then reads its own."""
        from inventory.pricing_inputs import load_pricing_inputs

        products = [line["product"] for line in lines_data if line.get("product")]
        if not products:
            return None
        try:
            return load_pricing_inputs(products, timezone.localdate())
        except Exception:
            logger.exception("No se pudieron cargar los precios del pedido")
            return None

    @staticmethod
    def _price_provenance(line_data: dict, pricing_inputs: dict | None = None) -> dict:
        """Provenance fields (rule, list price, source) for a line about to be created.

        Analytics metadata must never block a sale: any failure resolving it is logged and the
        line is created with null provenance.
        """
        try:
            return SalesService._resolve_price_provenance(line_data, pricing_inputs)
        except Exception:
            logger.exception("No se pudo resolver la procedencia del precio de la línea")
            return {}

    @staticmethod
    def _resolve_price_provenance(line_data: dict, pricing_inputs: dict | None = None) -> dict:
        """The price the client sent is compared with the one the backend resolves from the
        same pricing logic: a match records the rule/source, a mismatch is a MANUAL price
        ("different from what the backend resolves at creation", not necessarily user-edited).
        Discounts live in their own fields and do not affect the comparison.
        """
        from accounting.vat import net_from_gross
        from inventory.services import PricingService

        product = line_data.get("product")
        if product is None:
            return {}

        resolution = PricingService.resolve_product_price(
            product,
            Decimal(str(line_data.get("quantity", 1))),
            uom=line_data.get("uom"),
            inputs=pricing_inputs,
        )
        if resolution.source == SaleLine.PriceSource.OPEN:
            return {
                "pricing_rule": None,
                "list_unit_price_gross": None,
                "price_source": SaleLine.PriceSource.OPEN,
            }
        rule = resolution.rule
        sent_gross = line_data.get("unit_price_gross")
        if sent_gross is not None:
            difference = abs(Decimal(sent_gross) - resolution.price_gross)
        else:
            resolved_net = net_from_gross(resolution.price_gross)
            difference = abs(Decimal(line_data.get("unit_price", 0)) - resolved_net)

        if difference <= 1:
            return {
                "pricing_rule": rule,
                "list_unit_price_gross": resolution.list_price_gross,
                "price_source": resolution.source,
            }
        return {
            "pricing_rule": None,
            "list_unit_price_gross": resolution.list_price_gross,
            "price_source": SaleLine.PriceSource.MANUAL,
        }

    @staticmethod
    def _resolve_pos_session(user, pos_session_id):
        from treasury.models import POSSession
        from treasury.pos_service import POSService

        if pos_session_id:
            session = POSSession.objects.filter(id=pos_session_id, status="OPEN").first()
            if not session:
                raise ValidationError("La sesión de caja especificada no es válida o está cerrada.")
            return POSService.assert_can_operate(session, user)
        session = POSSession.objects.filter(user=user, status="OPEN").last()
        if not session:
            raise ValidationError(
                "Debe tener una sesión de caja activa para "
                "crear ventas (o seleccionar una compartida)."
            )
        return POSService.assert_can_operate(session, user)

    @staticmethod
    def checkout_actor_from_request(request):
        """
        Actor del cobro POS. En cajas MULTI exige el pase del borrador que se cobra
        (``draft_id``) y que su pestaña siga bloqueándolo; en SINGLE es la cuenta logueada.
        """
        from sales.draft_cart_service import DraftCartService
        from sales.models import DraftCart
        from treasury.pos_operator_service import Actor, POSOperatorService

        session = SalesService._resolve_pos_session(
            request.user, request.data.get("pos_session_id")
        )
        if not session.is_multi_user_for(request.user):
            return Actor(request.user, request.user, None)
        draft_id = request.data.get("draft_id")
        if not draft_id:
            raise ValidationError(
                "Se requiere el borrador (draft_id) para cobrar en una caja multiusuario."
            )
        draft_id = int(draft_id)
        actor = POSOperatorService.actor_from_request(request, session, "DRAFT", target_id=draft_id)
        draft = DraftCart.objects.filter(id=draft_id, pos_session_id=session.id).first()
        if draft is None:
            raise ValidationError("El borrador ya no existe.")
        DraftCartService.ensure_operator_holds_lock(draft, actor, actor.operator_pass.tab_key)
        return actor

    @staticmethod
    @transaction.atomic
    def create_sale_order_from_pos(actor, data, files, serializer):
        """
        Valida la sesión POS, guarda el serializer y confirma la venta.

        ``actor`` (operador + cuenta del dispositivo): el operador queda como vendedor;
        el seguimiento del borrador (``draft_id``) pasa a la orden y el pase se consume.
        """
        from sales.tracking_service import SaleTrackingService
        from treasury.models import POSOperatorPass
        from treasury.pos_operator_service import POSOperatorService

        session = SalesService._resolve_pos_session(actor.device_user, data.get("pos_session_id"))
        salesperson = actor.operator

        serializer.is_valid(raise_exception=True)
        order = serializer.save(pos_session=session, salesperson=salesperson)

        line_files = {}
        if files:
            for key, file_obj in files.items():
                parts = key.split("_")
                if len(parts) >= 3 and parts[0] == "line":
                    try:
                        line_idx = int(parts[1])
                        file_type = parts[2]
                        if line_idx not in line_files:
                            line_files[line_idx] = {"design": [], "approval": None}
                        if file_type == "design":
                            line_files[line_idx]["design"].append(file_obj)
                        elif file_type == "approval":
                            line_files[line_idx]["approval"] = file_obj
                    except ValueError:
                        continue

        SalesService.confirm_sale(order, line_files=line_files)

        draft_id = data.get("draft_id")
        SaleTrackingService.transfer_to_order(
            draft_id=int(draft_id) if draft_id else None, order=order, actor=actor
        )
        if actor.operator_pass is not None:
            POSOperatorService.end(actor.operator_pass, POSOperatorPass.EndReason.CONSUMED)
        return order

    @staticmethod
    def apply_checkout_line_edits(order, line_edits, line_files=None):
        """Manufacturing data edited while checking out an existing order.

        ``line_edits`` (``[{line_id, manufacturing_data}]``) follows the checkout's
        line order, and so do the keys of ``line_files``. confirm() keys the files by
        the lines' pk order, so they are re-keyed here. Returns the re-keyed files.
        """
        if not line_edits:
            return line_files

        lines = {line.pk: line for line in order.lines.prefetch_related("work_orders")}
        pk_position = {pk: i for i, pk in enumerate(sorted(lines))}
        rekeyed = {}
        for position, edit in enumerate(line_edits):
            line = lines.get(edit.get("line_id"))
            if line is None:
                raise ValidationError("La línea editada no pertenece a la Orden de Venta.")
            if line_files and position in line_files:
                rekeyed[pk_position[line.pk]] = line_files[position]
            if not edit.get("manufacturing_data"):
                continue
            # Once confirmed, the configuration lives in the line's OT
            if order.status != SaleOrder.Status.DRAFT or any(line.work_orders.all()):
                raise ValidationError(
                    f"La línea '{line.description}' ya tiene su OT: edite la fabricación desde la OT."
                )
            line.manufacturing_data = edit["manufacturing_data"]
            line.save(update_fields=["manufacturing_data"])
        return rekeyed

    @staticmethod
    @transaction.atomic
    def write_off(order):
        from accounting.models import AccountingSettings, JournalEntry
        from contacts.models import Contact
        from treasury.models import TreasuryMovement

        # Antes de calcular el saldo: todos los castigos del cliente pasan por esta fila.
        Contact.objects.select_for_update().get(pk=order.customer_id)

        payments = order.payments.filter(is_pending_registration=False)
        paid_in = sum(
            (p.amount for p in payments if p.movement_type in ["INBOUND", "ADJUSTMENT"]),
            Decimal("0"),
        )
        paid_out = sum((p.amount for p in payments if p.movement_type == "OUTBOUND"), Decimal("0"))
        balance = order.effective_total - (paid_in - paid_out)

        if balance <= 0:
            raise ValidationError("Esta orden no tiene saldo pendiente para castigar.")

        settings = AccountingSettings.get_solo()
        if not settings or not settings.default_uncollectible_expense_account:
            raise ValidationError("No hay una cuenta de gasto por incobrabilidad configurada.")

        contact = order.customer
        receivable_account = settings.default_receivable_account
        if not receivable_account:
            raise ValidationError("No se encontró una cuenta por cobrar configurada.")

        doc_id = order.display_id
        entry = JournalEntry.objects.create(
            description=GlosaBuilder.build(GlosaBuilder.CASTIGO, doc_id, contact.name, balance),
            reference=f"CASTIGO-{order.number}",
            source_content_type=ContentType.objects.get_for_model(order.__class__),
            source_object_id=order.id,
        )
        JournalItem.objects.create(
            entry=entry,
            account=settings.default_uncollectible_expense_account,
            label=GlosaBuilder.item(Roles.PERDIDA_INCOBRABLE, doc_id),
            debit=balance,
            credit=0,
        )
        JournalItem.objects.create(
            entry=entry,
            account=receivable_account,
            partner=contact,
            partner_name=contact.name,
            label=GlosaBuilder.item(Roles.CXC, contact.name, doc_id),
            debit=0,
            credit=balance,
        )
        JournalEntryService.post_entry(entry)
        TreasuryMovement.objects.create(
            movement_type="ADJUSTMENT",
            payment_method="WRITE_OFF",
            amount=balance,
            contact=contact,
            sale_order=order,
            journal_entry=entry,
            reference="CASTIGO-DOC",
            notes=f"Castigo individual de documento (Asiento {entry.display_id})",
            is_pending_registration=False,
        )

        if not contact.is_default_customer:
            contact.credit_blocked = True
            contact.credit_auto_blocked = False
            contact.credit_risk_level = "CRITICAL"
            contact.save()
        return entry, balance

    @staticmethod
    def confirm_sale(order: SaleOrder, line_files=None):
        """Deprecated: Use SaleOrderService().confirm() instead."""
        from core.services.document import DocumentRegistry

        return DocumentRegistry.for_instance(order).confirm(order, user=None, line_files=line_files)

    @staticmethod
    @transaction.atomic
    def dispatch_order(order: SaleOrder, warehouse: Warehouse, delivery_date=None):
        """
        Dispatches a complete sale order.
        Creates delivery, reduces stock, and generates COGS accounting entries.

        Args:
            order: SaleOrder to dispatch
            warehouse: Warehouse to dispatch from
            delivery_date: Date of delivery (defaults to today)

        Returns:
            SaleDelivery instance
        """
        if order.delivery_status == SaleOrder.DeliveryStatus.DELIVERED:
            raise ValidationError("La orden ya está completamente despachada.")

        if not delivery_date:
            delivery_date = timezone.localdate()

        # VALIDATION: Prevent dispatch of products based on stock/production status
        quantities = {}  # line id -> what goes out now
        short_lines = []
        lines = SalesService._lines_to_dispatch(order)
        for sale_line in lines:
            if sale_line.quantity_pending > 0:
                product = sale_line.product
                if not product:
                    continue

                requested_qty = sale_line.quantity_pending

                # Case 1: Workshop line (ADR-0204) — needs its finished OT
                if is_workshop(sale_line):
                    ots = sale_line.work_orders.exclude(status="CANCELLED")
                    if not ots.exists() or not all(ot.current_stage == "FINISHED" for ot in ots):
                        raise ValidationError(
                            f"No se puede despachar '{product.name}' porque requiere fabricación avanzada "
                            "y su Orden de Trabajo aún no está finalizada."
                        )
                    # Only what was actually made goes out; the rest stays pending.
                    limit = produced_pending_limit(sale_line)
                    if limit is not None:
                        quantities[sale_line.pk] = min(requested_qty, limit)
                        short_lines.append(product.name)

                # Case 2: Quick line (ADR-0204) — its OT is created and finalized at dispatch,
                # which fails the dispatch when components are short.
                elif product.strategy.requires_manufacturing_profile and not is_stock(sale_line):
                    pass

                # Case 3: Storable Product, or a STOCK line (ADR-0204 phase 3): needs physical
                # stock; a replenishment OT makes up any shortfall.
                elif product.strategy.tracks_inventory:
                    # Logic: We must have enough stock, but we ignore what THIS order has already reserved
                    # because the reservation already lowered qty_available.
                    from inventory.services import UoMService

                    needed = requested_qty * UoMService.unit_factor(sale_line.uom, product.uom)
                    available_for_this_order = product.qty_available + needed
                    if available_for_this_order < needed:
                        raise ValidationError(
                            f"Stock insuficiente para '{product.name}'. "
                            f"Disponible real: {available_for_this_order:g}, Solicitado: {needed:g}"
                        )

        pending = [
            (line, quantities.get(line.pk, line.quantity_pending))
            for line in lines
            if line.quantity_pending > 0
        ]
        if short_lines and not any(quantity > 0 for _, quantity in pending):
            raise ValidationError(
                f"No queda nada por despachar de lo que se produjo en {', '.join(short_lines)}."
            )

        # Create delivery
        delivery = SaleDelivery.objects.create(
            sale_order=order,
            warehouse=warehouse,
            delivery_date=delivery_date,
            status=SaleDelivery.Status.DRAFT,
        )

        # Process each line
        for sale_line, quantity in pending:
            if quantity > 0:
                SalesService._create_delivery_line(
                    delivery=delivery,
                    sale_line=sale_line,
                    quantity=quantity,
                    warehouse=warehouse,
                )

        # Confirm delivery (creates stock moves and COGS)
        SalesService.confirm_delivery(delivery)

        # Update order delivery status (GAP-01: derivado de cantidades, no forzado)
        SalesService._update_order_delivery_status(order)

        # Auto-complete logistics HUB task
        # HUB Tasks Sync
        from workflow.services import WorkflowService

        WorkflowService.sync_hub_tasks(order)

        return delivery

    @staticmethod
    @transaction.atomic
    def create_delivery_from_note(
        order: SaleOrder,
        warehouse: Warehouse,
        line_data: list,
        delivery_date=None,
        notes=None,
        related_note: "Invoice" = None,
    ):
        """
        Creates a delivery specifically for a Debit Note (Supplemental Dispatch).
        Differs from partial_dispatch:
        1. Bypasses 'quantity_pending' check.
        2. Validates availability.
        3. Creates delivery and marks it as CONFIRMED.
        """
        if not delivery_date:
            delivery_date = timezone.localdate()

        # Create delivery
        delivery = SaleDelivery.objects.create(
            sale_order=order,
            warehouse=warehouse,
            delivery_date=delivery_date,
            status=SaleDelivery.Status.DRAFT,
            notes=f"Nota de Débito: {notes or ''}",
            related_note=related_note,
        )

        for item in line_data:
            line_id = item.get("line_id")
            quantity = Decimal(str(item.get("quantity", 0)))
            uom_id = item.get("uom_id")

            if quantity <= 0:
                continue

            # If line_id exists, use it. If not, we might need to fetch product directly.
            product_id = item.get("product_id")
            from inventory.models import Product, UoM
            from inventory.services import UoMService

            sale_line = None
            if line_id:
                sale_line = order.lines.get(id=line_id)
                product = sale_line.product
            elif product_id:
                product = Product.objects.get(id=product_id)
                # Try to find existing line for same product
                sale_line = order.lines.filter(product=product).first()

                if not sale_line:
                    # CREATE NEW LINE on the fly for Supplemental Dispatch
                    from .models import SaleLine

                    sale_line = SaleLine.objects.create(
                        order=order,
                        product=product,
                        quantity=0,  # Note: Actual dispatch qty is in the DeliveryLine
                        unit_price=item.get(
                            "unit_price", product.cost_price * Decimal("1.2")
                        ),  # Fallback markup or provided price
                        uom=uom_id if uom_id else product.uom,
                    )
                    order.recalculate_totals()

            if not sale_line:
                # If still no line, skip
                continue

            # A workshop line ships only what its finished OT made (ADR-0204).
            if is_workshop(sale_line):
                ots = sale_line.work_orders.exclude(status="CANCELLED")
                if not ots.exists() or not all(ot.current_stage == "FINISHED" for ot in ots):
                    raise ValidationError(
                        f"No se puede despachar '{product.name}' porque su Orden de Trabajo "
                        "aún no está finalizada."
                    )
                limit = produced_pending_limit(sale_line)
                if limit is not None and quantity > limit:
                    raise ValidationError(
                        f"No se puede despachar más de lo fabricado de '{product.name}': {limit}."
                    )

            # Check Availability
            elif product.strategy.tracks_inventory:
                line_uom = sale_line.uom or product.uom
                chosen = UoM.objects.filter(id=uom_id).first() if uom_id else None
                needed = UoMService.convert_quantity(quantity, chosen or line_uom, product.uom)
                available = product.qty_available
                # The line's own reservation is not a reason to reject it.
                if (
                    order.status == SaleOrder.Status.CONFIRMED
                    and order.delivery_status != SaleOrder.DeliveryStatus.DELIVERED
                ):
                    # Same figure `get_qty_reserved` subtracted.
                    available += sale_line.quantity_pending * UoMService.unit_factor(
                        line_uom, product.uom
                    )
                if available < needed:
                    raise ValidationError(f"Stock insuficiente para {product.name} (Nota Débito).")

            uom = UoM.objects.filter(id=uom_id).first() if uom_id else sale_line.uom

            SalesService._create_delivery_line(
                delivery=delivery,
                sale_line=sale_line,
                quantity=quantity,
                warehouse=warehouse,
                uom=uom,
            )

        SalesService.confirm_delivery(delivery)
        return delivery

    @staticmethod
    @transaction.atomic
    def partial_dispatch(
        order: SaleOrder, warehouse: Warehouse, line_data: list, delivery_date=None
    ):
        """
        Dispatches specific quantities of products.
        line_data = [{'line_id': 1, 'quantity': 5, 'uom_id': 2}, ...]
        Returns:
            SaleDelivery instance
        """
        if not delivery_date:
            delivery_date = timezone.localdate()

        # Create delivery
        delivery = SaleDelivery.objects.create(
            sale_order=order,
            warehouse=warehouse,
            delivery_date=delivery_date,
            status=SaleDelivery.Status.DRAFT,
        )

        # Process specified lines
        for item in line_data:
            line_id = item.get("line_id")
            quantity = Decimal(str(item.get("quantity", 0)))
            uom_id = item.get("uom_id")

            if quantity <= 0:
                continue

            sale_line = order.lines.get(id=line_id)
            uom = None
            if uom_id:
                from inventory.models import UoM

                uom = UoM.objects.filter(id=uom_id).first()

            # VALIDATION: Prevent dispatch based on stock/production status
            product = sale_line.product
            if product:
                # Case 1: Workshop line (ADR-0204) — needs its finished OT
                if is_workshop(sale_line):
                    ots = sale_line.work_orders.exclude(status="CANCELLED")
                    if not ots.exists() or not all(ot.current_stage == "FINISHED" for ot in ots):
                        raise ValidationError(
                            f"No se puede despachar '{product.name}' porque requiere fabricación avanzada "
                            "y su Orden de Trabajo aún no está finalizada."
                        )

                # Case 2: Quick line (ADR-0204) — its OT is created and finalized at dispatch,
                # which fails the dispatch when components are short.
                elif product.strategy.requires_manufacturing_profile and not is_stock(sale_line):
                    pass

                # Case 3: Storable Product, or a STOCK line (ADR-0204 phase 3): needs physical
                # stock; a replenishment OT makes up any shortfall.
                elif product.strategy.tracks_inventory:
                    # Logic: qty_available already reflects the reservation of the whole order.
                    # We add back the pending quantity of THIS line to see if we can dispatch it.
                    from inventory.services import UoMService

                    needed = quantity * UoMService.unit_factor(uom or sale_line.uom, product.uom)
                    pending = sale_line.quantity_pending * UoMService.unit_factor(
                        sale_line.uom, product.uom
                    )
                    available_for_this_order = product.qty_available + pending
                    if available_for_this_order < needed:
                        raise ValidationError(
                            f"Stock insuficiente para '{product.name}'. "
                            f"Disponible real: {available_for_this_order:g}, Solicitado: {needed:g}"
                        )

            if product and is_workshop(sale_line):
                limit = produced_pending_limit(sale_line)
                if limit is not None:
                    from inventory.services import UoMService

                    in_line_uom = UoMService.convert_quantity(
                        quantity, from_uom=uom or sale_line.uom, to_uom=sale_line.uom
                    )
                    if in_line_uom > limit:
                        raise ValidationError(
                            f"Solo se produjo parte de '{product.name}': quedan {limit:g} "
                            "por despachar."
                        )

            SalesService._create_delivery_line(
                delivery=delivery,
                sale_line=sale_line,
                quantity=quantity,
                warehouse=warehouse,
                uom=uom,
            )

        # Confirm delivery
        SalesService.confirm_delivery(delivery)

        # Update order delivery status
        SalesService._update_order_delivery_status(order)

        return delivery

    @staticmethod
    def partial_dispatch_from_request(order, request_data):
        warehouse_id = request_data.get("warehouse_id")
        delivery_date = request_data.get("delivery_date")
        # Support both old and new format for safer transition
        line_quantities = request_data.get("line_quantities")
        if line_quantities and isinstance(line_quantities, dict):
            line_data = [{"line_id": int(k), "quantity": v} for k, v in line_quantities.items()]
        else:
            line_data = request_data.get("line_data", [])

        warehouse = Warehouse.objects.get(pk=warehouse_id)
        return SalesService.partial_dispatch(
            order=order, warehouse=warehouse, line_data=line_data, delivery_date=delivery_date
        )

    @staticmethod
    def _lines_to_dispatch(order: SaleOrder) -> list[SaleLine]:
        """The order's lines with product, units and reserved stock read once for all of them."""
        from inventory.services import ProductService

        lines = list(order.lines.select_related("uom", "product__uom", "product__category"))
        ProductService.bulk_annotate_reserved_qty(
            [
                line.product
                for line in lines
                if line.product_id and line.product.strategy.tracks_inventory
            ]
        )
        return lines

    @staticmethod
    def _delivery_lines(delivery: SaleDelivery):
        """The delivery's lines with what their conversions and costs read. Always a fresh read."""
        return delivery.lines.select_related(
            "uom", "product__uom", "product__category", "sale_line__uom"
        )

    @staticmethod
    def _preload_delivery_lines(delivery: SaleDelivery) -> None:
        """Leaves in ``delivery.lines`` a fresh read with units and accounts."""
        accounts = ("product__category__asset_account", "product__category__expense_account")
        getattr(delivery, "_prefetched_objects_cache", {}).pop("lines", None)
        lines = SaleDeliveryLine.objects.select_related("uom", "product__uom", *accounts)
        prefetch_related_objects([delivery], Prefetch("lines", queryset=lines))

    @staticmethod
    def _create_delivery_line(delivery, sale_line, quantity, warehouse, uom=None):
        """Helper to create a delivery line"""
        product = sale_line.product

        if not product:
            raise ValidationError(f"La línea '{sale_line.description}' no tiene producto asociado.")

        # Determine unit cost
        if product.strategy.can_have_bom:
            unit_cost = product.get_bom_cost()
        else:
            unit_cost = product.cost_price

        from inventory.services import UoMService

        # The order's price is per its own unit; the dispatch may go in another one.
        factor = UoMService.unit_factor(uom, sale_line.uom)
        gross = sale_line.unit_price_gross

        # Create delivery line
        delivery_line = SaleDeliveryLine.objects.create(
            delivery=delivery,
            sale_line=sale_line,
            product=product,
            uom=uom or sale_line.uom,
            quantity=quantity,
            unit_price=sale_line.unit_price * factor,
            unit_price_gross=gross * factor if gross is not None else None,
            unit_cost=unit_cost,
        )

        return delivery_line

    @staticmethod
    def _quantity_by_sale_line(delivery: SaleDelivery) -> dict[int, Decimal]:
        """Lo que sale en este despacho por línea del pedido, en la unidad de esa línea."""
        totals: dict[int, Decimal] = {}
        for line in SalesService._delivery_lines(delivery):
            totals[line.sale_line_id] = (
                totals.get(line.sale_line_id, Decimal("0")) + line.quantity_in_order_unit
            )
        return totals

    @staticmethod
    def _check_not_over_delivered(delivery: SaleDelivery) -> None:
        """No se entrega más de lo pedido (#1016).

        El despacho de una nota de débito queda fuera: el extra lo cobra la propia nota.
        Bloquea las líneas para que dos despachos a la vez no sumen de más.
        """
        if delivery.related_note_id:
            return
        going_out = SalesService._quantity_by_sale_line(delivery)
        for sale_line in SaleLine.objects.select_for_update().filter(pk__in=going_out):
            quantity, pending = going_out[sale_line.pk], sale_line.quantity_pending
            if quantity > pending:
                raise ValidationError(
                    f"No se puede despachar más de lo pedido de '{sale_line.description}': "
                    f"quedan {float(max(pending, 0)):g} por despachar y se indicaron "
                    f"{float(quantity):g}."
                )

    @staticmethod
    @transaction.atomic
    def confirm_delivery(delivery: SaleDelivery):
        """
        Confirms a delivery:
        1. Creates stock movements (OUT) - Handles BOM explosion for non-tracked manufactured products.
        2. Creates COGS accounting entry
        3. Updates sale line quantities
        """
        if delivery.status != SaleDelivery.Status.DRAFT:
            return delivery

        SalesService._check_not_over_delivered(delivery)

        from inventory.services import UoMService
        from production.models import BillOfMaterials

        # 0. Collect moves to link them later to the journal entry
        created_moves = []

        # 1. Create Work Orders for EXPRESS manufacturable products FIRST
        # This ensures that for express products, the Work Order exists before processing BOM explosion below,
        # preventing duplicate stock movements.
        from production.services import WorkOrderService

        for line in SalesService._delivery_lines(delivery):
            product = line.product

            # Workshop lines got their OT at confirmation; quick lines get it now (ADR-0204).
            if product and product.strategy.requires_manufacturing_profile:
                if is_quick(line.sale_line):
                    work_order = WorkOrderService.create_ot_for_delivery_line(
                        delivery_line=line,
                        related_note=delivery.related_note,  # Will be set for debit note deliveries
                    )
                    if work_order:
                        # Link to delivery for traceability
                        line.work_order = work_order
                        line.save()

        # 2. Process lines for stock moves and quantity updates
        # ADR-0085: el despacho es dueño de sus StockMove; ya no se acuña un InventoryDocument.
        from inventory.models import Location
        from inventory.services import StockService

        internal_loc, _ = Location.objects.get_or_create(
            location_type="INTERNAL",
            warehouse=delivery.warehouse,
            defaults={"name": delivery.warehouse.name if delivery.warehouse else "Interno"},
        )
        customer_loc, _ = Location.objects.get_or_create(
            location_type="CUSTOMER",
            defaults={"name": "Clientes"},
        )

        move_description = f"Despacho {delivery.display_id}"

        for line in SalesService._delivery_lines(delivery):
            product = line.product

            # PATH A: Product tracks inventory directly.
            # Guard against stale field values: also require the strategy to allow moves.
            if tracks_stock(product):
                # Base quantity conversion
                base_qty = UoMService.convert_quantity(
                    line.quantity, from_uom=line.uom or line.sale_line.uom, to_uom=line.product.uom
                )

                # Ensure unit_cost is the product's current cost
                line.unit_cost = product.cost_price

                move = StockService.create_move(
                    product=product,
                    quantity=base_qty,
                    source_location=internal_loc,
                    destination_location=customer_loc,
                    unit_cost=product.cost_price,
                    description=move_description,
                    source_document=delivery,
                    date=delivery.delivery_date,
                )
                created_moves.append(move)
                # GAP-02: la línea de despacho queda ligada a su StockMove
                line.stock_move = move
                line.save()

            # PATH B: Product DOES NOT track inventory (Service or Non-tracked Manufactured)
            else:
                if product.strategy.can_have_bom:
                    # SAFEGUARD: If this sale line already has a Work Order,
                    # do NOT explode BOM again here (production already consumed materials).
                    # Only a FINISHED OT has consumed and costed the components.
                    if line.sale_line.work_orders.filter(status="FINISHED").exists():
                        # For products with finished OTs, the cost was already expensed during production
                        # We just need to set the unit_cost for reference (no new stock moves or accounting entries)
                        line.unit_cost = product.get_bom_cost()
                        line.save()
                        # IMPORTANT: Do NOT create stock moves or accounting entries here
                        # They were already created during OT finalization
                    else:
                        active_bom = BillOfMaterials.objects.filter(
                            product=product, active=True
                        ).first()
                        if active_bom:
                            # BOM Explosion: Consume components instead of the product
                            line_total_cost = Decimal("0.00")
                            for bom_line in active_bom.lines.all():
                                comp_qty_in_bom_uom = line.base_quantity * bom_line.quantity

                                # 2. Convert to component's base UoM for Kardex
                                base_comp_qty = UoMService.convert_quantity(
                                    comp_qty_in_bom_uom,
                                    from_uom=bom_line.uom,
                                    to_uom=bom_line.component.uom,
                                )

                                move = StockService.create_move(
                                    product=bom_line.component,
                                    quantity=base_comp_qty,
                                    source_location=internal_loc,
                                    destination_location=customer_loc,
                                    unit_cost=bom_line.component.cost_price,
                                    description=move_description,
                                    source_document=delivery,
                                    date=delivery.delivery_date,
                                )
                                created_moves.append(move)

                                # Calculate component cost contribution
                                line_total_cost += base_comp_qty * bom_line.component.cost_price

                            # Set unit_cost for accounting based on component consumption
                            if line.quantity > 0:
                                line.unit_cost = (line_total_cost / line.base_quantity).quantize(
                                    Decimal("0.01")
                                )
                            else:
                                line.unit_cost = 0
                            line.save()
                        else:
                            # No BOM and no tracking: usually 0 cost (Service/Consumable)
                            line.unit_cost = 0
                            line.save()
                else:
                    # Service or other non-tracked product
                    line.unit_cost = 0
                    line.save()

        # GAP-01: registrar el cumplimiento de TODAS las líneas del despacho
        delivered_by_sale_line = SalesService._quantity_by_sale_line(delivery)
        for sale_line in SaleLine.objects.filter(pk__in=delivered_by_sale_line).select_related(
            "uom", "product__uom"
        ):
            sale_line.quantity_delivered += delivered_by_sale_line[sale_line.pk]
            sale_line.save()

        # 3. Accounting Entry via Mapper (using total_cost for COGS)
        # Recalculate totals after updating line costs
        SalesService._preload_delivery_lines(delivery)
        delivery.total_cost = sum(line.total_cost for line in delivery.lines.all())
        delivery.recalculate_totals()
        # Read again: the totals recalculate each line in memory, and the entry uses the saved cost.
        SalesService._preload_delivery_lines(delivery)

        from accounting.models import AccountingSettings

        settings = AccountingSettings.get_solo()

        if delivery.total_cost > 0:
            description, reference, items = AccountingMapper.get_entries_for_delivery(
                delivery, settings
            )

            if items:
                entry = JournalEntryService.create_entry(
                    {
                        "date": delivery.delivery_date,
                        "description": description,
                        "status": JournalEntry.State.DRAFT,
                        "is_manual": False,
                        "source_content_type": ContentType.objects.get_for_model(delivery),
                        "source_object_id": delivery.id,
                    },
                    items,
                )

                JournalEntryService.post_entry(entry)
                delivery.journal_entry = entry

                # Link all created stock moves to this entry
                for move in created_moves:
                    move.journal_entry = entry
                    move._allow_update = True
                    move.save()

        delivery._prefetched_objects_cache.pop("lines", None)

        # 4. Confirm delivery
        delivery.status = SaleDelivery.Status.CONFIRMED
        delivery.save()

        # Auto-complete logistics HUB task if order is fully dispatched
        from workflow.services import WorkflowService

        order = delivery.sale_order
        original_lines = order.lines.filter(related_note__isnull=True)
        total_qty = sum(line.quantity for line in original_lines)
        total_delivered = sum(line.quantity_delivered for line in original_lines)
        if total_delivered >= total_qty:
            WorkflowService.sync_hub_tasks(order)

        return delivery

    @staticmethod
    def _update_order_delivery_status(order: SaleOrder):
        """Updates the delivery status of a sale order based on delivered quantities"""
        # Only consider original lines for order status
        original_lines = order.lines.filter(related_note__isnull=True)

        total_quantity = sum(line.quantity for line in original_lines)
        total_delivered = sum(line.quantity_delivered for line in original_lines)

        if total_delivered == 0:
            order.delivery_status = SaleOrder.DeliveryStatus.PENDING
        elif total_delivered >= total_quantity:
            order.delivery_status = SaleOrder.DeliveryStatus.DELIVERED
        else:
            order.delivery_status = SaleOrder.DeliveryStatus.PARTIAL

        order.save()

    @staticmethod
    @transaction.atomic
    def cancel_sale_order(order: SaleOrder, user=None, reason: str = ""):
        """
        Cancels a sale order by cancelling children and marking it as CANCELLED.
        - DRAFT order → soft cancel children, mark CANCELLED, no reversals.
        - CONFIRMED order → delegate to SaleOrderService.cancel() (full annul).
        """
        from core.services.document import lock_document

        lock_document(order)

        if order.status == SaleOrder.Status.CANCELLED:
            return order

        from billing.services import BillingService
        from treasury.models import TreasuryMovement
        from treasury.services import TreasuryService

        if order.status == SaleOrder.Status.DRAFT:
            # VALIDATION 1: Deliveries with confirmed status
            confirmed_deliveries = order.deliveries.filter(status="CONFIRMED").exists()
            if confirmed_deliveries:
                raise ValidationError(
                    "❌ No se puede cancelar: existen despachos confirmados.\n"
                    "📦 Los productos ya fueron despachados físicamente.\n"
                    "💡 Use la acción 'Anular' en el despacho primero."
                )

            # VALIDATION 2: Posted payments (status is canonical; JE check covers
            # legacy movements created before the status field existed)
            from django.db.models import Q

            posted_payments = order.payments.filter(
                Q(status=TreasuryMovement.MovementStatus.POSTED) | Q(journal_entry__status="POSTED")
            ).exists()
            if posted_payments:
                raise ValidationError(
                    "❌ No se puede cancelar: existen pagos contabilizados.\n"
                    "💡 Use la acción 'Anular' para revertir con asientos de reversión."
                )

            # Soft cancel children
            for invoice in order.invoices.all():
                if invoice.status != "CANCELLED":
                    BillingService.cancel_invoice(invoice, user=user, reason=reason)

            for movement in order.payments.all():
                if movement.status != TreasuryMovement.MovementStatus.CANCELLED:
                    TreasuryService.cancel_movement(movement, user=user, reason=reason)

            for delivery in order.deliveries.all():
                if delivery.status != SaleDelivery.Status.CANCELLED:
                    delivery.status = SaleDelivery.Status.CANCELLED
                    delivery.save()

            # Work Orders: annul_work_order valida etapa límite y consumos;
            # si la OT ya avanzó demasiado, bloquea toda la cancelación (atomic).
            from production.models import WorkOrder
            from production.services import WorkOrderService

            for work_order in order.work_orders.exclude(status=WorkOrder.Status.CANCELLED):
                WorkOrderService.annul_work_order(work_order, user=user, notes=reason)

            order.status = SaleOrder.Status.CANCELLED
            order.save()

            from workflow.services import WorkflowService

            WorkflowService.log_transition(order, "cancel", user=user, reason=reason)
        else:
            # CONFIRMED: delegate to DocumentService.cancel (full annul with reversals)
            from core.services.document import DocumentRegistry

            DocumentRegistry.for_instance(order).cancel(order, user=user, reason=reason)

        return order

    @staticmethod
    def dispatch_order_by_id(order: SaleOrder, warehouse_id, delivery_date=None):
        from inventory.models import Warehouse

        try:
            warehouse = Warehouse.objects.get(pk=warehouse_id)
        except Warehouse.DoesNotExist as err:
            raise ValidationError("Bodega no encontrada.") from err
        return SalesService.dispatch_order(order, warehouse, delivery_date)

    @staticmethod
    @transaction.atomic
    def annul_delivery(delivery: SaleDelivery, user=None, reason: str = ""):
        """
        Annuls a confirmed delivery:
        1. Reverses COGS accounting entry.
        2. Creates reversal stock movements (IN).
        3. Reverts delivered quantities on sale lines.
        4. Marks delivery as CANCELLED.
        """
        from core.services.document import lock_document

        lock_document(delivery)

        if delivery.status == SaleDelivery.Status.CANCELLED:
            return delivery

        if not reason:
            raise ValidationError("Debe indicar el motivo de la anulación.")

        if delivery.status != SaleDelivery.Status.CONFIRMED:
            raise ValidationError("Solo se pueden anular despachos confirmados.")

        # 1. Reverse Accounting
        rev_entry = None
        if delivery.journal_entry:
            from tax.services import validate_period_open

            validate_period_open(timezone.localdate(), action="anular el despacho")
            rev_entry = JournalEntryService.reverse_entry(
                delivery.journal_entry,
                description=f"Anulación Despacho {delivery.number}",
                allow_automatic=True,
            )

        # 2. Reverse Stock Moves & Update Sale Lines
        # ADR-0085: se revierten TODOS los movimientos atribuidos al despacho vía
        # `source_document` (incluye la explosión BOM), no solo los ligados a línea.
        from inventory.models import StockMove
        from inventory.services import StockService

        reversal_description = f"Anulación Despacho {delivery.number}"
        for move in list(StockMove.for_document(delivery)):
            StockService.create_move(
                product=move.product,
                quantity=move.quantity,
                source_location=move.destination_location,
                destination_location=move.source_location,
                unit_cost=move.unit_cost,
                description=reversal_description,
                journal_entry=rev_entry,
                source_document=delivery,
                date=timezone.localdate(),
            )

        for line in delivery.lines.all():
            # Revert delivered quantity
            line.sale_line.quantity_delivered -= line.quantity_in_order_unit
            line.sale_line.save()

        # 3. Update Delivery Status
        delivery.status = SaleDelivery.Status.CANCELLED
        delivery.save()

        # 4. Update Order Delivery Status
        SalesService._update_order_delivery_status(delivery.sale_order)

        from workflow.services import WorkflowService

        WorkflowService.log_transition(delivery, "annul", user=user, reason=reason)

        return delivery


@DocumentRegistry.register("sales.saleorder")
class SaleOrderService(DocumentService):
    @transaction.atomic
    def confirm(self, document, *, user, **kwargs):
        """
        Confirms a sale order and creates the corresponding Journal Entry.
        """
        order = document
        line_files = kwargs.get("line_files")

        if order.status != SaleOrder.Status.DRAFT:
            return order

        # Compute totals before confirming (part of P-04 pattern)
        if hasattr(order, "totals_strategy") and order.totals_strategy:
            order.totals_strategy().compute(order)

        # Acquire strict product locks to prevent concurrent double-spends
        product_ids = [line.product_id for line in order.lines.all() if line.product_id]
        lock_resources = [f"stock_prod_{pid}" for pid in set(product_ids)]

        from core.cache import acquire_locks

        with acquire_locks(lock_resources, timeout=10):
            # 1. Validate Stock Availability (Strict Reservation)
            from inventory.services import UoMService
            from sales.models import SalesSettings

            settings = SalesSettings.get_solo()

            if settings and settings.restrict_stock_sales:
                for line in order.lines.all():
                    product = line.product
                    # Manufacturables are produced when short (ADR-0204): never blocked here.
                    if (
                        product
                        and product.track_inventory
                        and not product.strategy.requires_manufacturing_profile
                    ):
                        # Convert requested qty to Product UoM
                        qty_needed = UoMService.convert_quantity(
                            line.quantity, from_uom=line.uom, to_uom=product.uom
                        )

                        # Check availability
                        if product.qty_available < qty_needed:
                            raise ValidationError(
                                f"Stock insuficiente para '{product.name}'. "
                                f"Solicitado: {qty_needed} {product.uom.name}, "
                                f"Disponible: {product.qty_available} {product.uom.name}"
                            )

            # 3a. Freeze each manufacturable line's fulfillment mode (ADR-0204) and measure
            # the stock STOCK lines lack, before this order's own reservation counts.
            # Same order as the checkout payload: line_files are keyed by that index.
            lines = list(
                order.lines.select_related("product", "product__uom", "uom")
                .prefetch_related("work_orders")
                .order_by("pk")
            )
            freeze_fulfillment_modes(lines)
            shortfalls = stock_shortfalls(lines)

            # 2. Update Order Status (+ copia del texto fijo vigente, ADR-0169 §6)
            from core.models import DocumentSettings

            order.status = SaleOrder.Status.CONFIRMED
            order.terms_snapshot = DocumentSettings.get_solo().sale_order_terms
            order.save()

            # 3b. Create the OT of workshop lines and the replenishment OT of each STOCK line's
            # shortfall. Quick lines get theirs at dispatch.
            from production.services import WorkOrderService

            jobs = [
                (
                    line,
                    lambda line=line, missing=missing: WorkOrderService.create_stock_replenishment(
                        line, missing
                    ),
                )
                for line, missing in shortfalls
            ]
            for i, line in enumerate(lines):
                if not is_workshop(line) or any(line.work_orders.all()):
                    continue
                current_line_files = line_files.get(i) if line_files else None
                jobs.append(
                    (
                        line,
                        lambda line=line, files=current_line_files: (
                            WorkOrderService.create_from_sale_line(line, files=files)
                        ),
                    )
                )
            for line, create in jobs:
                try:
                    with transaction.atomic():
                        create()
                except Exception as exc:
                    # The sale stays confirmed, but the missing OT must not go unnoticed:
                    # without it a workshop line can never be dispatched, and a STOCK line
                    # waits for stock nobody is making.
                    logger.exception(
                        "OT creation failed for line %s of %s", line.pk, order.display_id
                    )
                    from workflow.models import Task
                    from workflow.services import WorkflowService

                    WorkflowService.create_task(
                        task_type="OT_CREATION_FAILED",
                        title=f"Crear OT pendiente: {order.display_id} · {line.product.name}",
                        description=(
                            f"No se pudo generar la Orden de Trabajo automáticamente: {exc}. "
                            "Créela desde la Orden de Venta."
                            + (
                                " Los archivos de diseño no quedaron en la OT: adjúntelos de nuevo."
                                if (line.manufacturing_data or {}).get("design_filenames")
                                else ""
                            )
                        ),
                        content_object=order,
                        category=Task.Category.TASK,
                        data={"sale_line_id": line.pk, "error": str(exc)},
                    )

            # NOTE: Accounting entry moved to BillingService.create_sale_invoice

            # Create HUB stage tasks for the inbox
            # HUB Tasks Sync
            from workflow.services import WorkflowService

            WorkflowService.sync_hub_tasks(order)

            return order

    @transaction.atomic
    def cancel(self, document, *, user, reason: str = "", **kwargs):
        """
        Annuls a sale order and all its associated documents.
        """
        force = kwargs.get("force", False)
        return self._cancel_order_base(
            document,
            user=user,
            reason=reason,
            cancelled_status=SaleOrder.Status.CANCELLED,
            force=force,
        )

    def _cancel_physical_documents(self, order, *, user, reason: str, force: bool = False):
        for delivery in order.deliveries.all():
            if delivery.status == SaleDelivery.Status.CANCELLED:
                continue
            if delivery.status == SaleDelivery.Status.DRAFT:
                delivery.status = SaleDelivery.Status.CANCELLED
                delivery.save()
            else:
                SalesService.annul_delivery(delivery, user=user, reason=reason)

    def _cancel_auxiliary_documents(self, order, *, user, reason: str, force: bool = False):
        from production.models import WorkOrder
        from production.services import WorkOrderService

        for work_order in order.work_orders.exclude(status=WorkOrder.Status.CANCELLED):
            WorkOrderService.annul_work_order(work_order, user=user, notes=reason)


class SalesSettingsService:
    ACCOUNTING_SETTINGS_FIELDS = [
        "default_receivable_account",
        "default_revenue_account",
        "default_service_revenue_account",
        "default_uncollectible_expense_account",
        "pos_default_credit_percentage",
        "credit_auto_block_days",
    ]

    @staticmethod
    def get_accounting_settings_data():
        from accounting.models import AccountingSettings

        settings = AccountingSettings.get_solo()
        data = {}
        for field in SalesSettingsService.ACCOUNTING_SETTINGS_FIELDS:
            if field.endswith("_account"):
                data[field] = getattr(settings, f"{field}_id")
            else:
                data[field] = getattr(settings, field)
        return data

    @staticmethod
    def update_accounting_settings(fields_data):
        from accounting.models import AccountingSettings
        from accounting.serializers import AccountingSettingsSerializer

        settings = AccountingSettings.get_solo()
        serializer = AccountingSettingsSerializer(
            settings,
            data=fields_data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()

    @staticmethod
    def get_or_update_current_settings(obj, request_data, method, serializer_factory):
        if method == "GET":
            serializer = serializer_factory(obj)
            data = serializer.data
            data.update(SalesSettingsService.get_accounting_settings_data())
            return data

        sales_fields = {
            k: v
            for k, v in request_data.items()
            if k not in SalesSettingsService.ACCOUNTING_SETTINGS_FIELDS
        }
        accounting_fields = {
            k: v
            for k, v in request_data.items()
            if k in SalesSettingsService.ACCOUNTING_SETTINGS_FIELDS
        }

        if sales_fields:
            serializer = serializer_factory(obj, data=sales_fields, partial=True)
            serializer.is_valid(raise_exception=True)
            serializer.save()

        if accounting_fields:
            SalesSettingsService.update_accounting_settings(accounting_fields)

        serializer = serializer_factory(obj)
        data = serializer.data
        data.update(SalesSettingsService.get_accounting_settings_data())
        return data
