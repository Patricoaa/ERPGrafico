from decimal import Decimal
from typing import Dict, List, Optional

from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from accounting.glosa_builder import GlosaBuilder, Roles
from accounting.models import AccountingSettings, JournalEntry, JournalItem
from billing.models import Invoice
from billing.note_accounts import note_line_account
from billing.note_workflow import NoteWorkflow
from inventory.models import Product, UoM, Warehouse
from inventory.product_traits import is_deliverable
from inventory.services import UoMService
from purchasing.return_services import PurchaseReturnService
from purchasing.services import PurchasingService
from sales.return_services import ReturnService as SalesReturnService
from sales.services import SalesService
from tax.services import AccountingPeriodService, TaxPeriodService


def _creates_stock_move_for_note(
    product: Product, *, is_credit_note: bool, include_advanced: bool = False
) -> bool:
    """Credit notes only move stock for tracked items; debit notes also explode manufacturables."""
    if is_credit_note:
        return bool(product.track_inventory) and product.strategy.allows_stock_moves
    if include_advanced:
        return bool(product.track_inventory) or product.strategy.requires_manufacturing_profile
    # Workshop manufacturables get their OT instead (ADR-0204).
    is_advanced_mfg = (
        product.product_type == "MANUFACTURABLE" and not product.allows_immediate_delivery
    )
    return (
        bool(product.track_inventory) or product.strategy.requires_manufacturing_profile
    ) and not is_advanced_mfg


def parse_line_files(files) -> dict[int, dict]:
    """Design files of a note's lines, keyed like the POS: ``line_<n>_design_<m>``.

    ``n`` is the line's position in ``selected_items``.
    """
    line_files: dict[int, dict] = {}
    for key, file_obj in (files or {}).items():
        parts = key.split("_")
        if len(parts) < 3 or parts[0] != "line" or parts[2] != "design":
            continue
        try:
            line_idx = int(parts[1])
        except ValueError:
            continue
        line_files.setdefault(line_idx, {"design": [], "approval": None})["design"].append(file_obj)
    return line_files


def _note_source_line(corrected_invoice: Invoice, line_id, product: Product):
    """Order (or invoice) line a note adjusts, or None.

    Reads the invoice's own lines, which may bill several orders; older invoices have none and
    use the order's.
    """
    invoice_lines = corrected_invoice.lines.filter(product=product)
    lines = [
        line.order_line or line
        for line in invoice_lines.select_related("sale_line", "purchase_line")
    ]
    order = corrected_invoice.sale_order or corrected_invoice.purchase_order
    if not lines and order:
        lines = list(order.lines.filter(product=product))
    if not lines:
        return None
    return next((line for line in lines if str(line.pk) == str(line_id)), lines[0])


def _note_line_tax_rate(corrected_invoice: Invoice, source_line) -> Decimal:
    """VAT rate (%) of the line a note adjusts; an exempt document never carries tax."""
    if corrected_invoice.is_tax_exempt:
        return Decimal("0")
    return source_line.tax_rate if source_line else Decimal("19.00")


def _chosen_uom(uom_id, line_uom: UoM, product: Product) -> UoM:
    """Unit a logistics row is expressed in: the note line's own unless another one is chosen."""
    if not uom_id or str(uom_id) == str(line_uom.pk):
        return line_uom
    uom = UoM.objects.filter(pk=uom_id).first()
    if uom is None or not UoMService.validate_uom_compatibility(uom, product.uom):
        raise ValidationError(f"La unidad elegida no corresponde a '{product.name}'.")
    return uom


def _in_moved_unit(quantity: Decimal, unit_value: Decimal, line_uom: UoM, uom: UoM, is_credit):
    """(quantity, unit, unit value) a logistics document records for a note line (#972).

    A return keeps the chosen unit, with the price of that unit. A dispatch or receipt adds to
    the quantity delivered of its order line, so it is recorded in the line's unit.
    """
    if uom.pk == line_uom.pk:
        return quantity, line_uom, unit_value
    factor = uom.ratio / line_uom.ratio
    if is_credit:
        return quantity, uom, unit_value * factor
    converted = (quantity * factor).quantize(Decimal("0.01"))
    if abs(converted - quantity * factor) > Decimal("0.00001"):
        raise ValidationError(
            f"{quantity:g} {uom.name} no equivale a una cantidad exacta de {line_uom.name}: "
            f"indique la cantidad en {line_uom.name}."
        )
    return converted, line_uom, unit_value


def _note_warehouse(warehouse_id) -> Warehouse:
    """Warehouse of a note's stock moves.

    The note wizard sends no warehouse (``""``): the default one (lowest id, like the work
    orders) is used. An id that does not exist is a validation error, not a crash.
    """
    if warehouse_id in (None, ""):
        warehouse = Warehouse.objects.order_by("pk").first()
    else:
        warehouse = Warehouse.objects.filter(pk=warehouse_id).first()
    if warehouse is None:
        raise ValidationError("No se encontró la bodega para el movimiento de inventario.")
    return warehouse


def _find_note_item(items: List[Dict], line_id, product_id) -> Optional[Dict]:
    """Ítem de la nota que mueve una fila de logística (#968).

    `line_key` es el id de línea que conoce el cliente. Sin él se acepta el producto solo si
    no se repite: con dos líneas iguales, elegir una movería la cantidad con otro precio.
    """
    same_product = [i for i in items if str(i["product_id"]) == str(product_id)]
    if line_id not in (None, ""):
        for item in same_product:
            if str(item["line_key"]) == str(line_id):
                return item
    if len(same_product) > 1:
        raise ValidationError(
            f"'{same_product[0]['product_name']}' está en más de una línea de la nota: "
            "indique cuál se mueve."
        )
    return same_product[0] if same_product else None


def _posted_note_items(note: Invoice) -> List[Dict]:
    """Líneas de una nota ya registrada, con la clave que muestra `InvoiceSelectorExt.get_lines`."""
    items = [
        {
            "line_key": line.order_line.pk if line.order_line else line.pk,
            "order_line": line.order_line,
            "product_id": line.product_id,
            "product_name": line.description,
            "unit_value": line.unit_price,
            "uom": line.uom,
        }
        for line in note.lines.select_related("sale_line", "purchase_line", "uom")
    ]
    if items:
        return items
    # Notas antiguas, sin líneas propias.
    is_sale = note.sale_order_id is not None
    order_lines = note.note_sale_lines if is_sale else note.note_purchase_lines
    return [
        {
            "line_key": line.pk,
            "order_line": line,
            "product_id": line.product_id,
            "product_name": line.product.name if line.product else "",
            "unit_value": line.unit_price if is_sale else line.unit_cost,
            "uom": line.uom,
        }
        for line in order_lines.select_related("product", "uom")
    ]


class NoteCheckoutService:
    @staticmethod
    def parse_formdata_json(data):
        import json

        parsed = data.dict() if hasattr(data, "dict") else data.copy()
        for field in ["selected_items", "logistics_data", "registration_data", "payment_data"]:
            if field in parsed and isinstance(parsed[field], str):
                try:
                    parsed[field] = json.loads(parsed[field])
                except json.JSONDecodeError:
                    pass
        return parsed

    @staticmethod
    def process_logistics_from_request(request, invoice_id: int):
        """Parse request and call process_logistics_from_invoice."""
        warehouse_id = request.data.get("warehouse_id")
        date = request.data.get("date")
        line_data = request.data.get("line_data")
        notes = request.data.get("notes", "")

        from django.core.exceptions import ValidationError

        if not all([warehouse_id, date, line_data]):
            raise ValidationError("Faltan datos requeridos (bodega, fecha o líneas)")

        return NoteCheckoutService.process_logistics_from_invoice(
            invoice_id=invoice_id,
            warehouse_id=warehouse_id,
            date=date,
            line_data=line_data,
            notes=notes,
        )

    @staticmethod
    @transaction.atomic
    def process_logistics_from_invoice(
        invoice_id: int, warehouse_id: int, date: str, line_data: list, notes: str = ""
    ):
        """
        Processes logistics for a POSTED Credit/Debit Note.
        Used by the HUB to handle partial returns/deliveries after initial Note creation.
        """
        invoice = Invoice.objects.get(id=invoice_id)
        is_sale = invoice.sale_order is not None
        is_credit = invoice.dte_type == Invoice.DTEType.NOTA_CREDITO

        # Determine items for logistics
        items_for_logistics = []

        note_items = _posted_note_items(invoice)

        for ld in line_data:
            product_id = ld.get("product_id")
            quantity = Decimal(str(ld.get("quantity", 0)))
            if quantity <= 0:
                continue

            product = Product.objects.get(id=product_id)
            if (
                is_credit
                and is_sale
                and not (product.track_inventory and product.strategy.allows_stock_moves)
            ):
                raise ValidationError(
                    f"El producto '{product.name}' no controla stock y no puede devolverse físicamente."
                )

            # Use price/line from note if available
            note_item = _find_note_item(note_items, ld.get("line_id"), product.id)
            if note_item:
                unit_val = note_item["unit_value"]
                order_line = note_item["order_line"]
                # Solo la línea propia de la nota (ND) se despacha o recibe por su id.
                is_own_line = order_line is not None and order_line.related_note_id == invoice.id
                line_id = order_line.pk if is_own_line else None
                line_uom = note_item["uom"] or product.uom
            else:
                unit_val = (
                    product.cost_price if not is_sale else product.cost_price * Decimal("1.2")
                )
                line_id = None
                line_uom = product.uom

            quantity, uom, unit_val = _in_moved_unit(
                quantity,
                Decimal(str(unit_val)),
                line_uom,
                _chosen_uom(ld.get("uom_id"), line_uom, product),
                is_credit,
            )
            items_for_logistics.append(
                {
                    "product_id": product.id,
                    "line_id": line_id,
                    "quantity": quantity,
                    "uom_id": uom.pk,
                    "unit_price": unit_val,
                    "unit_cost": unit_val,
                }
            )

        if not items_for_logistics:
            raise ValidationError(
                "Debe especificar al menos una línea válida para procesar logística."
            )

        if is_credit:
            if is_sale:
                doc = SalesReturnService.create_return_from_note_request(
                    order=invoice.sale_order,
                    items=items_for_logistics,
                    warehouse_id=warehouse_id,
                    date=date,
                    notes=notes,
                    credit_note=invoice,
                )
                SalesReturnService.confirm_return(doc)
            else:
                doc = PurchaseReturnService.create_return_from_note_request(
                    order=invoice.purchase_order,
                    items=items_for_logistics,
                    warehouse_id=warehouse_id,
                    date=date,
                    notes=notes,
                    credit_note=invoice,
                )
                PurchaseReturnService.confirm_return(doc)
        else:
            # Debit Note
            if is_sale:
                doc = SalesService.create_delivery_from_note(
                    order=invoice.sale_order,
                    warehouse=Warehouse.objects.get(id=warehouse_id),
                    line_data=items_for_logistics,
                    delivery_date=date,
                    notes=notes,
                    related_note=invoice,
                )
            else:
                doc = PurchasingService.create_receipt_from_note(
                    order=invoice.purchase_order,
                    warehouse=Warehouse.objects.get(id=warehouse_id),
                    line_data=items_for_logistics,
                    receipt_date=date,
                    notes=notes,
                    related_note=invoice,
                )
        return doc

    @staticmethod
    @transaction.atomic
    def init_note_workflow(
        corrected_invoice_id: int, note_type: str, reason: str = "", created_by=None
    ) -> NoteWorkflow:
        """
        Stage 1: Initialize note workflow

        Args:
            corrected_invoice_id: ID of the POSTED invoice being corrected
            note_type: 'NOTA_CREDITO' or 'NOTA_DEBITO'
            reason: Text explaining why the note is being created
            created_by: User creating the workflow

        Returns:
            NoteWorkflow instance in DRAFT stage

        Raises:
            ValidationError: If invoice is not POSTED or is another note
        """
        # Get and validate corrected invoice
        try:
            corrected_invoice = Invoice.objects.get(id=corrected_invoice_id)
        except Invoice.DoesNotExist as err:
            raise ValidationError(f"Factura con ID {corrected_invoice_id} no existe.") from err

        # CRITICAL VALIDATION: Only from POSTED or PAID invoices
        if corrected_invoice.status != Invoice.Status.POSTED:
            raise ValidationError(
                f"Solo se pueden crear NC/ND desde facturas publicadas o pagadas. "
                f"Estado actual: {corrected_invoice.get_status_display()}"
            )

        # Cannot create note from another note
        if corrected_invoice.dte_type in [
            Invoice.DTEType.NOTA_CREDITO,
            Invoice.DTEType.NOTA_DEBITO,
        ]:
            raise ValidationError(
                "No se puede crear una nota desde otra nota. Seleccione la factura original."
            )

        # Validate note_type
        if note_type not in [Invoice.DTEType.NOTA_CREDITO, Invoice.DTEType.NOTA_DEBITO]:
            raise ValidationError(f"Tipo de nota inválido: {note_type}")

        # Create draft invoice
        invoice = Invoice.objects.create(
            dte_type=note_type,
            status=Invoice.Status.DRAFT,
            date=timezone.localdate(),
            sale_order=corrected_invoice.sale_order,
            purchase_order=corrected_invoice.purchase_order,
            contact=corrected_invoice.contact,
            corrected_invoice=corrected_invoice,
            payment_method=corrected_invoice.payment_method,
        )

        # Create workflow
        workflow = NoteWorkflow.objects.create(
            invoice=invoice,
            corrected_invoice=corrected_invoice,
            sale_order=corrected_invoice.sale_order,
            purchase_order=corrected_invoice.purchase_order,
            current_stage=NoteWorkflow.Stage.INVOICE_SELECTED,
            reason=reason,
            created_by=created_by,
        )

        # Sync Hub tasks
        from workflow.services import WorkflowService

        WorkflowService.sync_hub_tasks(invoice)

        return workflow

    @staticmethod
    @transaction.atomic
    def select_items(workflow_id: int, selected_items: List[Dict]) -> NoteWorkflow:
        """
        Stage 2: Select products/services to return/adjust

        Args:
            workflow_id: NoteWorkflow ID
            selected_items: List of dicts with:
                - product_id: int
                - quantity: Decimal or str
                - reason: str (optional)
                - unit_price: Decimal or str (optional, for accounting)
                - tax_amount: Decimal or str (optional)

        Returns:
            Updated workflow in ITEMS_SELECTED stage

        Raises:
            ValidationError: If quantities exceed delivered, or invalid products
        """
        workflow = NoteWorkflow.objects.select_related("invoice", "corrected_invoice").get(
            id=workflow_id
        )

        if workflow.current_stage != NoteWorkflow.Stage.INVOICE_SELECTED:
            raise ValidationError(
                f"No se pueden seleccionar productos en etapa {workflow.get_current_stage_display()}"
            )

        # Validate and process items
        validated_items = []
        total_net = Decimal("0")
        total_tax = Decimal("0")
        has_stockable = False

        for item in selected_items:
            try:
                product = Product.objects.get(id=item["product_id"])
            except Product.DoesNotExist as err:
                raise ValidationError(f"Producto con ID {item['product_id']} no existe.") from err

            quantity = Decimal(str(item["quantity"]))

            if quantity <= 0:
                raise ValidationError(f"Cantidad debe ser mayor a cero para {product.name}")

            # BUSINESS RULE: Validate against delivered quantity for credit notes
            if workflow.is_credit_note and workflow.sale_order:
                sale_line = workflow.sale_order.lines.filter(product=product).first()
                if sale_line and quantity > sale_line.quantity_delivered:
                    raise ValidationError(
                        f"Cantidad a devolver ({quantity}) excede cantidad entregada "
                        f"({sale_line.quantity_delivered}) para {product.name}"
                    )

            creates_stock_move = _creates_stock_move_for_note(
                product, is_credit_note=workflow.is_credit_note, include_advanced=False
            )

            if creates_stock_move:
                has_stockable = True

            # Calculate amounts (can be provided or calculated)
            unit_price = Decimal(str(item.get("unit_price", 0)))
            tax_amount = Decimal(str(item.get("tax_amount", 0)))

            # Safety: If tax_amount is 0 but it's not an exempt document, re-calculate it
            is_exempt = workflow.corrected_invoice.dte_type in [
                Invoice.DTEType.FACTURA_EXENTA,
                Invoice.DTEType.BOLETA_EXENTA,
            ]

            if tax_amount == 0 and not is_exempt:
                # Tasa de la línea original si existe; si no, IVA por defecto (antes: NameError)
                orig_line = (
                    workflow.sale_order.lines.filter(product=product).first()
                    if workflow.sale_order
                    else None
                )
                tax_rate = getattr(orig_line, "tax_rate", None) or Decimal("19.00")

                tax_amount = (unit_price * (tax_rate / 100)).quantize(
                    Decimal("1."), rounding="ROUND_HALF_UP"
                )

            # ABSOLUTE FORCE: If Document is Exempt, tax is ALWAYS 0
            if is_exempt:
                tax_amount = Decimal("0")

            line_net = quantity * unit_price
            line_tax = quantity * tax_amount

            total_net += line_net
            total_tax += line_tax

            validated_items.append(
                {
                    "product_id": product.id,
                    "product_name": product.name,
                    "product_type": product.product_type,
                    "quantity": str(quantity),
                    "unit_price": str(unit_price),
                    "tax_amount": str(tax_amount),
                    "line_net": str(line_net),
                    "line_tax": str(line_tax),
                    "reason": item.get("reason", ""),
                    "creates_stock_move": creates_stock_move,
                    "line_id": item.get("line_id"),
                }
            )

        # Update workflow
        workflow.selected_items = validated_items
        workflow.requires_logistics = has_stockable
        workflow.save(update_fields=["selected_items", "requires_logistics"])

        if has_stockable:
            workflow.current_stage = NoteWorkflow.Stage.ITEMS_SELECTED
        else:
            workflow.current_stage = NoteWorkflow.Stage.LOGISTICS_COMPLETED

        workflow.save()

        # Update invoice totals
        workflow.invoice.total_net = total_net
        workflow.invoice.total_tax = total_tax
        workflow.invoice.total = total_net + total_tax
        workflow.invoice.save()

        # Sync Hub tasks
        from workflow.services import WorkflowService

        WorkflowService.sync_hub_tasks(workflow.invoice)

        return workflow

    @staticmethod
    @transaction.atomic
    def process_logistics(
        workflow_id: int,
        warehouse_id: int,
        date: str,
        delivery_type: str = "IMMEDIATE",
        line_data: list = None,
        notes: str = "",
    ) -> NoteWorkflow:
        """
        Stage 3: Process logistics (stock movements via Return Documents)
        Only called if requires_logistics=True

        Args:
            workflow_id: NoteWorkflow ID
            warehouse_id: Warehouse for receiving/dispatching
            date: Date for stock movement
            delivery_type: Type of delivery (IMMEDIATE, SCHEDULED, PARTIAL)
            line_data: List of line quantities for partial delivery
            notes: Additional notes

        Returns:
            Updated workflow in LOGISTICS_COMPLETED stage
        """
        workflow = NoteWorkflow.objects.select_related("invoice").get(id=workflow_id)

        if workflow.current_stage != NoteWorkflow.Stage.ITEMS_SELECTED:
            raise ValidationError(
                f"No se puede procesar logística en etapa {workflow.get_current_stage_display()}"
            )

        if not workflow.requires_logistics:
            raise ValidationError("Este workflow no requiere procesamiento de logística.")

        # Save logistics data
        try:
            warehouse = Warehouse.objects.get(id=warehouse_id)
        except Warehouse.DoesNotExist as err:
            raise ValidationError(f"Bodega con ID {warehouse_id} no existe.") from err

        workflow.logistics_data = {
            "warehouse_id": warehouse_id,
            "warehouse_name": warehouse.name,
            "date": str(date),
            "delivery_type": delivery_type,
            "notes": notes,
            "line_data": line_data,
        }

        # Determine items to process
        items_for_return = []
        if delivery_type == "PARTIAL" and line_data:
            for ld in line_data:
                line_id = ld.get("line_id")
                quantity = Decimal(str(ld.get("quantity", 0)))

                if quantity <= 0:
                    continue

                # Find matching item in selected_items
                item = next((i for i in workflow.selected_items if i["line_id"] == line_id), None)
                if item and workflow.is_credit_note and not item.get("creates_stock_move", False):
                    raise ValidationError(
                        f"El producto '{item['product_name']}' no controla stock y no puede devolverse físicamente."
                    )
                if item and item.get("creates_stock_move", False):
                    items_for_return.append(
                        {
                            "product_id": item["product_id"],
                            "quantity": quantity,
                            "uom_id": ld.get("uom_id"),
                            # Pass price/cost references if available in item
                            "unit_price": Decimal(str(item.get("unit_price", 0))),
                            "unit_cost": Decimal(str(item.get("unit_cost", 0))),
                        }
                    )
        else:
            # IMMEDIATE (Full) - or SCHEDULED (plan full)
            for item in workflow.selected_items:
                if item.get("creates_stock_move", False):
                    items_for_return.append(
                        {
                            "product_id": item["product_id"],
                            "quantity": Decimal(str(item["quantity"])),
                            "uom_id": None,
                            "unit_price": Decimal(str(item.get("unit_price", 0))),
                            "unit_cost": Decimal(str(item.get("unit_cost", 0))),
                        }
                    )

        # Process via appropriate Service
        is_sale = workflow.sale_order is not None
        logistics_doc = None
        is_credit_note = workflow.is_credit_note

        if items_for_return:
            if is_credit_note:
                # CREDIT NOTE -> RETURNS (Decoupled Documents)
                if is_sale:
                    logistics_doc = SalesReturnService.create_return_from_note_request(
                        order=workflow.sale_order,
                        items=items_for_return,
                        warehouse_id=warehouse_id,
                        date=date,
                        notes=notes,
                        credit_note=workflow.invoice,
                    )
                    # Confirm if IMMEDIATE or PARTIAL (since PARTIAL here means "Process this partial amount NOW")
                    if delivery_type in ["IMMEDIATE", "PARTIAL"]:
                        SalesReturnService.confirm_return(logistics_doc)
                else:
                    if workflow.purchase_order:
                        logistics_doc = PurchaseReturnService.create_return_from_note_request(
                            order=workflow.purchase_order,
                            items=items_for_return,
                            warehouse_id=warehouse_id,
                            date=date,
                            notes=notes,
                            credit_note=workflow.invoice,
                        )
                        if delivery_type in ["IMMEDIATE", "PARTIAL"]:
                            PurchaseReturnService.confirm_return(logistics_doc)
            else:
                # DEBIT NOTE -> SUPPLEMENTAL LOGISTICS (Reuse standard Delivery/Receipt)
                if is_sale:
                    # Supplemental Dispatch
                    logistics_doc = SalesService.create_delivery_from_note(
                        order=workflow.sale_order,
                        warehouse=warehouse,
                        line_data=items_for_return,  # Note: ReturnService format is same as create_delivery_from_note format
                        delivery_date=date,
                        notes=f"Nota Débito: {notes or ''}",
                        related_note=workflow.invoice,
                    )
                else:
                    # Supplemental Reception
                    if workflow.purchase_order:
                        logistics_doc = PurchasingService.create_receipt_from_note(
                            order=workflow.purchase_order,
                            warehouse=warehouse,
                            line_data=items_for_return,
                            receipt_date=date,
                            notes=f"Nota Débito: {notes or ''}",
                            related_note=workflow.invoice,
                        )

        # Advance workflow logic
        workflow.current_stage = NoteWorkflow.Stage.LOGISTICS_COMPLETED
        if logistics_doc:
            doc_type_label = (
                "Devolución" if is_credit_note else ("Despacho" if is_sale else "Recepción")
            )
            workflow.notes = f"{workflow.notes or ''}\nGenerado Documento {doc_type_label}: {logistics_doc.display_id}"

        workflow.save()

        # Sync Hub tasks
        from workflow.services import WorkflowService

        WorkflowService.sync_hub_tasks(workflow.invoice)

        return workflow

    @staticmethod
    @transaction.atomic
    def skip_logistics(workflow_id: int) -> NoteWorkflow:
        """
        Skip logistics stage if no stockable items

        Args:
            workflow_id: NoteWorkflow ID

        Returns:
            Updated workflow in LOGISTICS_COMPLETED stage
        """
        workflow = NoteWorkflow.objects.get(id=workflow_id)

        if workflow.current_stage != NoteWorkflow.Stage.ITEMS_SELECTED:
            raise ValidationError(
                f"No se puede saltar logística en etapa {workflow.get_current_stage_display()}"
            )

        if workflow.requires_logistics:
            raise ValidationError("No se puede saltar logística cuando hay productos stockeables.")

        workflow.current_stage = NoteWorkflow.Stage.LOGISTICS_COMPLETED
        workflow.save()

        # Sync Hub tasks
        from workflow.services import WorkflowService

        WorkflowService.sync_hub_tasks(workflow.invoice)

        return workflow

    @staticmethod
    @transaction.atomic
    def register_document(
        workflow_id: int,
        document_number: str,
        document_date: str = None,
        document_attachment=None,
        is_pending: bool = False,
    ) -> NoteWorkflow:
        """
        Stage 4: Register document (DTE folio and accounting)

        Args:
            workflow_id: NoteWorkflow ID
            document_number: Folio number
            document_date: Document date (optional, defaults to today)
            document_attachment: PDF/XML file (optional)
            is_pending: If True, create as DRAFT and don't post entry

        Returns:
            Updated workflow in REGISTRATION_PENDING stage
        """
        workflow = NoteWorkflow.objects.select_related(
            "invoice", "corrected_invoice", "sale_order", "purchase_order"
        ).get(id=workflow_id)

        # Robustness: Allow if in ITEMS_SELECTED but doesn't require logistics
        if (
            workflow.current_stage == NoteWorkflow.Stage.ITEMS_SELECTED
            and not workflow.requires_logistics
        ):
            workflow.current_stage = NoteWorkflow.Stage.LOGISTICS_COMPLETED
            workflow.save()

        if workflow.current_stage != NoteWorkflow.Stage.LOGISTICS_COMPLETED:
            raise ValidationError(
                f"No se puede registrar documento en etapa {workflow.get_current_stage_display()}"
            )

        settings = AccountingSettings.get_solo()
        if not settings:
            raise ValidationError("Debe configurar la contabilidad primero.")

        # Mandatory attachment for NC if not pending
        if workflow.is_credit_note and not is_pending and not document_attachment:
            raise ValidationError(
                "El archivo PDF/XML es obligatorio para emitir la nota de crédito."
            )

        # Update invoice
        doc_date = document_date or timezone.localdate()

        # Tax Period Validation
        if TaxPeriodService.is_period_closed(doc_date):
            raise ValidationError(
                f"No se puede registrar el documento con fecha {doc_date}. "
                f"El periodo tributario correspondiente ya se encuentra CERRADO."
            )

        workflow.invoice.number = document_number
        workflow.invoice.date = document_date or timezone.localdate()
        if document_attachment:
            workflow.invoice.document_attachment = document_attachment

        if is_pending:
            workflow.invoice.status = Invoice.Status.DRAFT
        else:
            workflow.invoice.status = Invoice.Status.POSTED

        workflow.invoice.save()

        # Create accounting entry
        entry = NoteCheckoutService._create_accounting_entry(workflow, settings)

        if not is_pending:
            # Post entry immediately
            from accounting.services import JournalEntryService

            JournalEntryService.post_entry(entry)

        # Update workflow
        workflow.registration_data = {
            "document_number": document_number,
            "date": str(workflow.invoice.date),
            "is_pending": is_pending,
        }
        workflow.registration_deferred = is_pending
        workflow.current_stage = NoteWorkflow.Stage.PAYMENT_PENDING  # Move straight to payment
        workflow.save()

        # Trigger production for Debit Notes
        NoteCheckoutService._trigger_production_for_debit_note(workflow)

        # Sync Hub tasks
        from workflow.services import WorkflowService

        WorkflowService.sync_hub_tasks(workflow.invoice)

        return workflow

    @staticmethod
    def _trigger_production_for_debit_note(workflow: NoteWorkflow, files_by_line=None):
        """
        Creates the Work Orders of a Debit Note, following each line's fulfillment mode
        (ADR-0204): workshop lines get their OT now, STOCK lines a replenishment OT for the
        shortfall, quick lines get theirs at dispatch.
        """
        if workflow.is_credit_note or not workflow.sale_order:
            return

        from production.services import WorkOrderService
        from sales.fulfillment import is_workshop
        from sales.models import SaleLine

        for item in workflow.selected_items:
            line_id = item.get("line_id")
            sale_line = SaleLine.objects.filter(id=line_id).first() if line_id else None
            if not sale_line:
                continue

            work_order = None
            shortfall = Decimal(str(item.get("stock_shortfall") or "0"))
            if shortfall > 0:
                work_order = WorkOrderService.create_stock_replenishment(sale_line, shortfall)
            elif is_workshop(sale_line):
                work_order = WorkOrderService.create_from_sale_line(
                    sale_line, files=(files_by_line or {}).get(sale_line.id)
                )

            if work_order:
                work_order.related_note = workflow.invoice
                work_order.save(update_fields=["related_note"])

    @staticmethod
    def _create_accounting_entry(
        workflow: NoteWorkflow,
        settings: AccountingSettings,
        moved_quantities: Dict[int, Decimal] = None,
    ) -> JournalEntry:
        """
        Create journal entry for the note

        Args:
            moved_quantities: Optional map of product_id -> quantity actually moved.
                            If None, assumes full quantity (backend backward compatibility).
                            If provided, COGS reversal uses this quantity.
        """
        invoice = workflow.invoice
        is_sale = workflow.sale_order is not None

        # ... [rest of method] ...

        contact = workflow.corrected_invoice.contact
        partner_name = contact.name if contact else ""
        doc_ref = invoice.display_id
        total_amount = invoice.total

        entry = JournalEntry.objects.create(
            date=invoice.date,
            description=GlosaBuilder.build(
                GlosaBuilder.NOTA_CREDITO
                if invoice.dte_type == Invoice.DTEType.NOTA_CREDITO
                else GlosaBuilder.NOTA_DEBITO,
                doc_ref,
                partner_name,
                total_amount,
            ),
            reference=f"WORKFLOW-{workflow.id}",
            status=JournalEntry.State.DRAFT,
            source_content_type=ContentType.objects.get_for_model(Invoice),
            source_object_id=invoice.id,
        )

        invoice.journal_entry = entry
        invoice.save()

        # Determine receivable/payable account
        if is_sale:
            partner_account = settings.default_receivable_account
            partner_role = Roles.CXC
        else:
            partner_account = settings.default_payable_account
            partner_role = Roles.CXP

        if not partner_account:
            partner_type = "por cobrar" if is_sale else "por pagar"
            raise ValidationError(
                f"No se encontró cuenta {partner_type} por defecto en la configuración contable o en el contacto."
            )

        if invoice.dte_type == Invoice.DTEType.NOTA_CREDITO:
            debit_amount = 0 if is_sale else total_amount
            credit_amount = total_amount if is_sale else 0
        else:
            debit_amount = total_amount if is_sale else 0
            credit_amount = 0 if is_sale else total_amount

        JournalItem.objects.create(
            entry=entry,
            account=partner_account,
            debit=debit_amount,
            credit=credit_amount,
            partner=contact,
            partner_name=partner_name,
            label=GlosaBuilder.item(partner_role, partner_name, doc_ref),
        )

        # Create revenue/expense entries per product
        for item in workflow.selected_items:
            product = Product.objects.get(id=item["product_id"])
            line_net = Decimal(str(item["line_net"]))

            # 1. Main Net Amount Line (Revenue/Expense reversal) - ALWAYS FULL INVOICE AMOUNT
            # SPECIAL CASE: For Purchase Boletas, we merge tax into the reversal as it was capitalized
            is_purchase_boleta = (
                not is_sale and workflow.corrected_invoice.dte_type == Invoice.DTEType.BOLETA
            )
            line_amount = line_net
            if is_purchase_boleta:
                line_tax = Decimal(str(item.get("line_tax", 0)))
                line_amount += line_tax

            product_account = note_line_account(product, is_sale=is_sale, settings=settings)

            if not product_account:
                account_req = "Ingresos" if is_sale else "Gastos"
                raise ValidationError(
                    f"No se encontró cuenta de {account_req} para '{product.name}'."
                )

            if invoice.dte_type == Invoice.DTEType.NOTA_CREDITO:
                debit_amount = line_amount if is_sale else 0
                credit_amount = 0 if is_sale else line_amount
            else:
                debit_amount = 0 if is_sale else line_amount
                credit_amount = line_amount if is_sale else 0

            JournalItem.objects.create(
                entry=entry,
                account=product_account,
                debit=debit_amount,
                credit=credit_amount,
                label=GlosaBuilder.item(
                    Roles.GASTO if not is_sale else Roles.INGRESO,
                    item.get("reason") or product.name,
                    doc_ref,
                ),
            )

        # Tax entry
        is_purchase_boleta = (
            not is_sale and workflow.corrected_invoice.dte_type == Invoice.DTEType.BOLETA
        )
        if invoice.total_tax > 0 and not is_purchase_boleta:
            tax_account = (
                settings.default_tax_payable_account
                if is_sale
                else settings.default_tax_receivable_account
            )

            if not tax_account:
                tax_type = "IVA Débito" if is_sale else "IVA Crédito"
                raise ValidationError(
                    f"No se encontró cuenta de {tax_type} por defecto en la configuración contable."
                )

            if invoice.dte_type == Invoice.DTEType.NOTA_CREDITO:
                debit_amount = invoice.total_tax if is_sale else 0
                credit_amount = 0 if is_sale else invoice.total_tax
            else:
                debit_amount = 0 if is_sale else invoice.total_tax
                credit_amount = invoice.total_tax if is_sale else 0

            JournalItem.objects.create(
                entry=entry,
                account=tax_account,
                debit=debit_amount,
                credit=credit_amount,
                label=GlosaBuilder.item(
                    Roles.IVA_DEBITO if is_sale else Roles.IVA_CREDITO,
                    partner_name,
                    doc_ref,
                ),
            )

        return entry

    @staticmethod
    @transaction.atomic
    def process_payment(workflow_id: int, payment_data: Dict, created_by=None) -> NoteWorkflow:
        """
        Stage 5: Process payment/refund

        Args:
            workflow_id: NoteWorkflow ID
            payment_data: Dict with:
                - method, amount, payment_method_id, treasury_account_id,
                  transaction_number, is_pending
                - check_number, check_bank_id, check_due_date (cheque)
                - installments (tarjeta de crédito propia)
                - payments: lista de partes con esas mismas claves (varios medios)
        """
        workflow = NoteWorkflow.objects.get(id=workflow_id)
        if workflow.current_stage != NoteWorkflow.Stage.PAYMENT_PENDING:
            raise ValidationError(
                f"No se puede procesar pago en etapa {workflow.get_current_stage_display()}"
            )

        from .note_payments import register_note_payments

        register_note_payments(workflow, payment_data, created_by)

        workflow.payment_data = payment_data
        workflow.current_stage = NoteWorkflow.Stage.COMPLETED
        workflow.save()

        # Sync Hub tasks
        from workflow.services import WorkflowService

        WorkflowService.sync_hub_tasks(workflow.invoice)

        return workflow

    @staticmethod
    @transaction.atomic
    def complete_workflow(
        workflow_id: int, payment_data: Dict = None, created_by=None
    ) -> NoteWorkflow:
        """
        Final verification and completion.
        If payment_data is provided, it calls process_payment first.
        """
        workflow = NoteWorkflow.objects.get(id=workflow_id)

        if payment_data:
            return NoteCheckoutService.process_payment(workflow_id, payment_data, created_by)

        if workflow.current_stage == NoteWorkflow.Stage.PAYMENT_PENDING:
            workflow.current_stage = NoteWorkflow.Stage.COMPLETED
            workflow.save()

        return workflow

    @staticmethod
    def process_full_checkout(*args, **kwargs):
        """
        ATOMIC CHECKOUT: Handle strict transaction for Note creation.
        Replaces the staged workflow with a single commit-at-end process.
        Wrapper that secures the transaction against 'double-clicks' via DistributedLock.
        """
        created_by = kwargs.get("created_by")
        from core.cache import acquire_locks

        lock_resources = []
        if getattr(created_by, "id", None):
            lock_resources.append(f"note_user_{created_by.id}")

        with acquire_locks(lock_resources, timeout=15):
            return NoteCheckoutService._process_full_checkout_internal(*args, **kwargs)

    @staticmethod
    def process_full_checkout_from_serializer(validated_data: Dict, request):
        return NoteCheckoutService.process_full_checkout(
            original_invoice_id=validated_data["original_invoice_id"],
            note_type=validated_data["note_type"],
            selected_items=validated_data["selected_items"],
            registration_data=validated_data["registration_data"],
            logistics_data=validated_data.get("logistics_data"),
            payment_data=validated_data.get("payment_data"),
            reason=validated_data.get("reason", ""),
            document_attachment=request.FILES.get("document_attachment"),
            created_by=request.user,
            line_files=parse_line_files(request.FILES),
        )

    @staticmethod
    @transaction.atomic
    def _process_full_checkout_internal(
        original_invoice_id: int,
        note_type: str,
        selected_items: List[Dict],
        registration_data: Dict,
        logistics_data: Optional[Dict] = None,
        payment_data: Optional[Dict] = None,
        reason: str = "",
        document_attachment=None,
        created_by=None,
        line_files=None,
    ) -> NoteWorkflow:
        """
        Internal: Handles the actual checkout transaction.
        """
        # 1. Validate Original Invoice
        try:
            corrected_invoice = Invoice.objects.get(id=original_invoice_id)
        except Invoice.DoesNotExist as err:
            raise ValidationError(f"Factura con ID {original_invoice_id} no existe.") from err

        if corrected_invoice.status != Invoice.Status.POSTED:
            raise ValidationError("Solo se pueden crear notas desde facturas Publicadas o Pagadas.")

        from tax.fiscal_match.services import link_picked_group, picked_document_date

        doc_date = (
            picked_document_date(registration_data.get("fiscal_match_id"))
            or registration_data.get("document_date")
            or timezone.localdate()
        )

        # 2. Initialize Invoice (Draft)
        invoice = Invoice.objects.create(
            dte_type=note_type,
            status=Invoice.Status.DRAFT,
            date=doc_date,
            sale_order=corrected_invoice.sale_order,
            purchase_order=corrected_invoice.purchase_order,
            contact=corrected_invoice.contact,
            corrected_invoice=corrected_invoice,
            payment_method=corrected_invoice.payment_method,
        )

        # 3. Create Transient Workflow (for tracking and passing context to existing methods)
        workflow = NoteWorkflow.objects.create(
            invoice=invoice,
            corrected_invoice=corrected_invoice,
            sale_order=corrected_invoice.sale_order,
            purchase_order=corrected_invoice.purchase_order,
            current_stage=NoteWorkflow.Stage.ITEMS_SELECTED,  # Temp stage
            reason=reason,
            created_by=created_by,
            selected_items=selected_items,  # Save intent
            logistics_data=logistics_data,
            registration_data=registration_data,
            payment_data=payment_data,
        )

        # 4. Process Items (Calculate Totals & Validation) & Create Supplemental Lines
        total_net = Decimal("0")
        total_tax = Decimal("0")
        has_stockable = False
        is_sale = workflow.sale_order is not None

        from purchasing.models import PurchaseLine
        from sales.fulfillment import freeze_fulfillment_modes, is_stock, is_workshop
        from sales.models import SaleLine

        validated_items = []
        line_keys = []  # client's line id of each validated item (a debit note replaces it)
        line_uoms = []  # unit of each validated item
        files_by_line: dict[int, dict] = {}  # supplemental SaleLine id -> its design files
        for item_idx, item in enumerate(selected_items):
            product = Product.objects.get(id=item["product_id"])
            quantity = Decimal(str(item["quantity"]))

            if quantity <= 0:
                continue

            # Determine stockable / logistics-required
            creates_stock_move = _creates_stock_move_for_note(
                product, is_credit_note=workflow.is_credit_note, include_advanced=True
            )

            # Devolución física: no más de lo entregado. Servicios: el límite es lo facturado
            # (D1.3, validado en InvoicingService.build_note_lines).
            deliverable = is_deliverable(product)
            if workflow.is_credit_note and workflow.sale_order and deliverable:
                order_lines = list(workflow.sale_order.lines.filter(product=product))
                sale_line = next(
                    (ol for ol in order_lines if str(ol.pk) == str(item.get("line_id"))),
                    order_lines[0] if order_lines else None,
                )
                if sale_line and quantity > sale_line.quantity_delivered:
                    raise ValidationError(f"Cantidad excede lo entregado para {product.name}")

            if creates_stock_move:
                has_stockable = True

            # Calculate Line Totals
            unit_price = Decimal(str(item.get("unit_price", 0)))
            # The rate comes from the source line: the client's amount may belong to another price.
            source_line = _note_source_line(corrected_invoice, item.get("line_id"), product)
            tax_rate = _note_line_tax_rate(corrected_invoice, source_line)
            # The note's quantity and price are in the source line's unit (#972).
            line_uom = (source_line.uom if source_line else None) or product.uom
            tax_amount = unit_price * tax_rate / 100
            line_net = quantity * unit_price
            line_tax = quantity * tax_amount

            total_net += line_net
            total_tax += line_tax

            # Create Persistent Line if it's a Debit Note (Supplemental)
            item_line_id = item.get("line_id")
            waits_production = False
            stock_shortfall = Decimal("0")

            if not workflow.is_credit_note:
                # DEBIT NOTE: Always create a persistent isolated line for supplemental items
                if is_sale:
                    # Measured before the new line exists, so it does not count itself.
                    available = (
                        max(Decimal(product.qty_available), Decimal("0"))
                        if product.track_inventory
                        else Decimal("0")
                    )
                    persistent_line = SaleLine.objects.create(
                        order=workflow.sale_order,
                        product=product,
                        quantity=quantity,
                        unit_price=unit_price,
                        tax_rate=tax_rate,
                        uom=line_uom,
                        description=f"Adicional Nota Débito: {product.name}"[:255],
                        related_note=workflow.invoice,
                        manufacturing_data=item.get("manufacturing_data") or None,
                    )
                    item_line_id = persistent_line.id
                    if line_files and item_idx in line_files:
                        files_by_line[persistent_line.id] = line_files[item_idx]
                    # ADR-0204: a supplemental line is a sale line like any other.
                    freeze_fulfillment_modes([persistent_line])
                    if is_stock(persistent_line):
                        needed = UoMService.convert_quantity(quantity, line_uom, product.uom)
                        stock_shortfall = max(needed - available, Decimal("0"))
                    waits_production = is_workshop(persistent_line) or stock_shortfall > 0
                else:
                    persistent_line = PurchaseLine.objects.create(
                        order=workflow.purchase_order,
                        product=product,
                        quantity=quantity,
                        unit_cost=unit_price,
                        tax_rate=tax_rate,
                        uom=line_uom,
                        related_note=workflow.invoice,
                    )
                    item_line_id = persistent_line.id

            line_keys.append(item.get("line_id"))
            line_uoms.append(line_uom)
            validated_items.append(
                {
                    "product": product.id,
                    "product_id": product.id,
                    "product_name": product.name,
                    "quantity": str(quantity),
                    "uom_id": line_uom.pk,
                    "unit_price": str(unit_price),
                    "tax_amount": str(tax_amount),
                    "line_net": str(line_net),
                    "line_tax": str(line_tax),
                    "creates_stock_move": creates_stock_move,
                    "waits_production": waits_production,
                    "stock_shortfall": str(stock_shortfall),
                    "reason": item.get("reason", ""),
                    "line_id": item_line_id,  # Replaced with persistent ID if supplemental
                }
            )

        workflow.selected_items = validated_items
        workflow.requires_logistics = has_stockable
        workflow.save(update_fields=["selected_items", "requires_logistics"])

        # ADR-0081 / D1.3 (GAP-14): líneas propias de la nota sobre las líneas de la factura
        from .invoicing import InvoicingService

        InvoicingService.build_note_lines(invoice, validated_items)

        # Update Invoice Totals
        invoice.total_net = total_net
        invoice.total_tax = total_tax
        invoice.total = total_net + total_tax
        invoice.save()

        # Update Sale Line quantities (REMOVED: Do not revert delivered qty from origin)
        # Reason: The original delivery physically happened. Returns are tracked in SaleReturn documents.
        # This keeps the original Order/Invoice Hub in 'Delivered' state correctly.
        pass

        # 5. Process Logistics (Stock Moves)
        # Parse logistics data to determine what actually moves
        moved_quantities = {}  # map product_id -> quantity

        if has_stockable and logistics_data:
            warehouse_id = logistics_data.get("warehouse_id")
            move_date = logistics_data.get("date") or timezone.localdate()
            delivery_type = logistics_data.get("delivery_type", "IMMEDIATE")
            warehouse = _note_warehouse(warehouse_id)
            is_sale = workflow.sale_order is not None
            is_credit_note = workflow.is_credit_note

            # Determine quantities to move
            items_to_move = []

            if delivery_type == "PARTIAL":
                # Use provided line_data
                line_data = logistics_data.get("line_data", [])
                note_items = [
                    {**item, "line_key": key, "uom": uom, "moved": Decimal("0")}
                    for item, key, uom in zip(
                        workflow.selected_items, line_keys, line_uoms, strict=True
                    )
                ]
                for ld in line_data:
                    p_id = ld.get("product_id")
                    qty_to_move = Decimal(str(ld.get("quantity", 0)))

                    if qty_to_move <= 0:
                        continue

                    match = _find_note_item(note_items, ld.get("line_id"), p_id)

                    if match and match.get("waits_production"):
                        continue

                    if match:
                        product = Product.objects.select_related("uom").get(pk=match["product_id"])
                        uom = _chosen_uom(ld.get("uom_id"), match["uom"], product)
                        # Different units of one line are only comparable in the product's unit.
                        match["moved"] += UoMService.convert_quantity(qty_to_move, uom, product.uom)
                        if match["moved"] > UoMService.convert_quantity(
                            Decimal(match["quantity"]), match["uom"], product.uom
                        ):
                            raise ValidationError(
                                f"La cantidad a mover de '{match['product_name']}' supera la de "
                                "su línea en la nota."
                            )
                        if is_credit_note and not match.get("creates_stock_move", False):
                            raise ValidationError(
                                f"El producto '{match['product_name']}' no controla stock y no puede devolverse físicamente."
                            )
                        if match.get("creates_stock_move", False):
                            qty_to_move, uom, unit_value = _in_moved_unit(
                                qty_to_move,
                                Decimal(str(match.get("unit_price", 0))),
                                match["uom"],
                                uom,
                                is_credit_note,
                            )
                            items_to_move.append(
                                {
                                    "product_id": match["product_id"],
                                    "quantity": qty_to_move,
                                    "uom_id": uom.pk,
                                    "makes_move": True,
                                    "line_id": match.get("line_id"),  # Real persistent ID
                                    "unit_price": unit_value,
                                    "unit_cost": unit_value,  # Purchase cost
                                }
                            )

            elif delivery_type == "SCHEDULED":
                # No movements now
                pass

            else:
                # IMMEDIATE: Move full quantity
                for v_item in workflow.selected_items:
                    # What still has to be made ships later, from the note's logistics.
                    if v_item.get("creates_stock_move") and not v_item.get("waits_production"):
                        items_to_move.append(
                            {
                                "product_id": v_item["product_id"],
                                "quantity": Decimal(str(v_item["quantity"])),
                                "uom_id": v_item["uom_id"],
                                "makes_move": True,
                                "line_id": v_item.get("line_id"),
                                "unit_price": Decimal(str(v_item.get("unit_price", 0))),
                                "unit_cost": Decimal(str(v_item.get("unit_price", 0))),
                            }
                        )

            # Create Logistics via Services for consistency and document tracking
            if items_to_move:
                if is_credit_note:
                    if is_sale:
                        logistics_doc = SalesReturnService.create_return_from_note_request(
                            order=workflow.sale_order,
                            items=items_to_move,
                            warehouse_id=warehouse_id,
                            date=move_date,
                            notes=logistics_data.get("notes", ""),
                            credit_note=workflow.invoice,
                        )
                        SalesReturnService.confirm_return(logistics_doc)
                    else:
                        logistics_doc = PurchaseReturnService.create_return_from_note_request(
                            order=workflow.purchase_order,
                            items=items_to_move,
                            warehouse_id=warehouse_id,
                            date=move_date,
                            notes=logistics_data.get("notes", ""),
                            credit_note=workflow.invoice,
                        )
                        PurchaseReturnService.confirm_return(logistics_doc)
                else:
                    # Debit Note logic
                    if is_sale:
                        logistics_doc = SalesService.create_delivery_from_note(
                            order=workflow.sale_order,
                            warehouse=warehouse,
                            line_data=items_to_move,
                            delivery_date=move_date,
                            notes=logistics_data.get("notes", ""),
                            related_note=workflow.invoice,
                        )
                    else:
                        logistics_doc = PurchasingService.create_receipt_from_note(
                            order=workflow.purchase_order,
                            warehouse=warehouse,
                            line_data=items_to_move,
                            receipt_date=move_date,
                            notes=logistics_data.get("notes", ""),
                            related_note=workflow.invoice,
                        )

        # 6. document Registration (DTE & Accounting)
        doc_number = registration_data.get("document_number")
        val_is_pending = registration_data.get("is_pending", False)

        from .services import BillingService

        if workflow.sale_order or workflow.purchase_order:
            BillingService._validate_document_uniqueness(
                doc_number,
                note_type,
                supplier_id=None if workflow.sale_order else workflow.purchase_order.supplier_id,
                exclude_id=invoice.id,
            )

        # Tax Period Validation
        if TaxPeriodService.is_period_closed(doc_date):
            raise ValidationError(
                f"No se puede registrar el documento con fecha {doc_date}. "
                f"El periodo tributario correspondiente ya se encuentra CERRADO."
            )
        if AccountingPeriodService.is_period_closed(doc_date):
            raise ValidationError(
                f"No se puede registrar el documento con fecha {doc_date}. "
                f"El periodo CONTABLE correspondiente ya se encuentra CERRADO."
            )

        invoice.number = doc_number
        invoice.date = doc_date
        if document_attachment:
            invoice.document_attachment = document_attachment

        invoice.status = Invoice.Status.DRAFT if val_is_pending else Invoice.Status.POSTED
        invoice.save()

        # Create Accounting Entry
        # Pass moved_quantities so COGS is reversed only for what moved
        entry = NoteCheckoutService._create_accounting_entry(
            workflow, AccountingSettings.get_solo(), moved_quantities=moved_quantities
        )

        if not val_is_pending:
            from accounting.services import JournalEntryService

            JournalEntryService.post_entry(entry)

        # 6.5 Link created stock moves to the accounting entry for Hub visibility
        # The movements are already linked to the Return/Delivery doc.
        # If we want the NOTE's Hub to show them, they should be reachable.
        # Our updated Serializer already looks into linked documents, so direct linking to 'entry' is optional but helpful.
        pass

        # 7. Process Payment
        if payment_data:
            workflow.current_stage = NoteWorkflow.Stage.PAYMENT_PENDING
            workflow.save()
            NoteCheckoutService.process_payment(workflow.id, payment_data, created_by)

        # 8. Unir la nota al documento del SII elegido en el paso de registro
        link_picked_group(registration_data.get("fiscal_match_id"), invoice)

        # Reload workflow in case it was modified by process_payment
        workflow.refresh_from_db()
        workflow.current_stage = NoteWorkflow.Stage.COMPLETED
        workflow.save()
        workflow.fiscal_link_failed = invoice.fiscal_link_failed

        # Trigger production for Debit Notes
        NoteCheckoutService._trigger_production_for_debit_note(workflow, files_by_line)

        return workflow
