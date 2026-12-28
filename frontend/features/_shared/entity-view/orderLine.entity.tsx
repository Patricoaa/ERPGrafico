import { defineEntity, formatFlow, formatNumber, registerValueKind, toNumber, type StatusValue, type ValueRenderProps } from "@/components/entity-view"
import { docRef, DocumentRefLink } from "@/features/documents"
import { DataCell } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { Plus } from "lucide-react"
import { useOrderLineActions } from "../order-lines/OrderLineActionsContext"
import type { OrderLine } from "@/features/orders"
import { isLineManufacturable } from "@/lib/workflow-status"
import { isService } from "@/lib/product-traits"

export interface OrderLineWorkOrderValue {
    workOrderId?: number | null
    display?: string | null
    relatedContactName?: string | null
    isManufacturable: boolean
    line: OrderLine
}

/** Issued (with folio) apart from drafted: a draft reserves the quantity but is not an invoice yet (ADR-0253). */
export interface OrderLineInvoicedValue {
    issued: number
    drafted: number
    total: number
}

/** Line discount as entered in the sale: percentage and gross amount (ADR-0261). */
export interface OrderLineDiscountValue {
    percentage: number
    amount: number
}

declare module "@/components/entity-view/core/value-kinds" {
    interface ValueKinds {
        orderLineDiscount: { value: OrderLineDiscountValue | null; options: Record<never, never> }
        orderLineInvoiced: { value: OrderLineInvoicedValue; options: Record<never, never> }
        orderLineWorkOrder: { value: OrderLineWorkOrderValue | null; options: Record<never, never> }
    }
}

function OrderLineWorkOrderCell({ value }: ValueRenderProps<"orderLineWorkOrder">) {
    const { onCreateWorkOrder } = useOrderLineActions()

    if (!value) return <span className="text-xs text-muted-foreground">—</span>

    if (value.workOrderId) {
        const otDisplay = value.display ?? `OT-${value.workOrderId}`
        const display = value.relatedContactName ? `${otDisplay} · ${value.relatedContactName}` : otDisplay
        return (
            <DocumentRefLink
                label="production.workorder"
                id={value.workOrderId}
                display={display}
                mono={false}
            />
        )
    }

    if (value.isManufacturable) {
        if (onCreateWorkOrder) {
            return (
                <Button
                    size="sm"
                    variant="outline"
                    className="h-6 text-xs px-2 gap-1 border-warning/40 text-warning-text hover:bg-warning/10 hover:text-warning-text"
                    onClick={(e) => {
                        e.stopPropagation()
                        onCreateWorkOrder(value.line)
                    }}
                >
                    <Plus className="h-3 w-3" />
                    Crear OT
                </Button>
            )
        }
        return <span className="text-xs text-warning-text font-medium">Sin OT</span>
    }

    return <span className="text-xs text-muted-foreground">—</span>
}

const invoicedText = (v: OrderLineInvoicedValue) => `${amount(v.issued)}/${amount(v.total)}`
const draftedText = (v: OrderLineInvoicedValue) => (v.drafted > 0 ? `${amount(v.drafted)} en borrador` : null)

function OrderLineInvoicedCell({ value, label }: ValueRenderProps<"orderLineInvoiced">) {
    const drafted = draftedText(value)
    return (
        <div
            role="progressbar"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={value.total || 1}
            aria-valuenow={value.issued}
            aria-valuetext={[invoicedText(value), drafted].filter(Boolean).join(", ")}
            className="w-full"
        >
            <DataCell.Progress value={value.issued} max={value.total || 1} label={invoicedText(value)} />
            {drafted && <span className="block whitespace-nowrap text-2xs text-warning-text">{drafted}</span>}
        </div>
    )
}

registerValueKind("orderLineInvoiced", {
    format: (v) => [invoicedText(v), draftedText(v)].filter(Boolean).join(" · "),
    render: OrderLineInvoicedCell,
})

const discountText = (v: OrderLineDiscountValue | null) =>
    v ? [v.percentage > 0 && `${amount(v.percentage)} %`, formatFlow(v.amount, "outflow")].filter(Boolean).join(" · ") : "—"

registerValueKind("orderLineDiscount", {
    format: discountText,
    align: "end",
    render: ({ value }) => <span className="whitespace-nowrap font-mono text-xs tabular-nums">{discountText(value)}</span>,
})

export function lineDiscount(l: OrderLine): OrderLineDiscountValue | null {
    const value = lineQty(l.discount_amount)
    return value > 0 ? { percentage: lineQty(l.discount_percentage), amount: value } : null
}

/** Without `quantity_issued` (a response that did not load it) the reserved quantity is the best known value. */
export function lineInvoiced(l: OrderLine): OrderLineInvoicedValue {
    const reserved = lineQty(l.quantity_invoiced)
    const issued = lineQty(l.quantity_issued ?? l.quantity_invoiced)
    return { issued, drafted: Math.max(0, reserved - issued), total: lineQty(l.quantity) }
}

registerValueKind("orderLineWorkOrder", {
    format: (v) => v?.display ?? (v?.isManufacturable ? "Sin OT" : "—"),
    render: OrderLineWorkOrderCell,
})

export const lineQty = (v: number | string | null | undefined): number => toNumber(v) ?? 0

/** Lines keep the document's own order on every surface: no sortable headers (lote 3a). */
const fixed = { sortable: false } as const

export const uomOf = (l: OrderLine) => l.uom_name ?? l.unit_name ?? null
/** Stock and capacities: whole numbers plain, fractional ones with 2 decimals ("6.671,97"). */
export const amount = (n: number) => formatNumber(n, n % 1 === 0 ? 0 : 2)

export const nameOf = (l: OrderLine) => l.product_name || l.description || `Línea ${l.id}`

/** Which lines a logistics form shows: products, services or both (`filterType` of the dispatch/receipt forms). */
export type LineTypeFilter = "PRODUCT" | "SERVICE" | "ALL"

export function matchesLineType(l: OrderLine, filter: LineTypeFilter): boolean {
    if (filter === "SERVICE") return isService(l)
    if (filter === "PRODUCT") return !isService(l)
    return true
}

/** Pending to deliver/receive: the backend value when present, otherwise ordered − done. */
export function linePending(l: OrderLine): number {
    if (l.quantity_pending !== undefined && l.quantity_pending !== null) return lineQty(l.quantity_pending)
    return lineQty(l.quantity) - lineQty(l.quantity_delivered ?? l.quantity_received)
}

/**
 * What can leave the warehouse for this line (dispatch context). `available_stock` is added by the
 * dispatch screen for the chosen warehouse; the rest comes from the order line.
 */
function availability(l: OrderLine): StatusValue | null {
    const pending = linePending(l)
    if (l.fulfillment_mode === "WORKSHOP") {
        const wo = l.work_order_summary
        if (!wo) return { status: "no-work-order", label: "Sin OT registrada", intent: "destructive" }
        const display = String(wo.display_id ?? wo.number ?? `OT-${wo.id}`)
        return { status: wo.status.toLowerCase(), label: `${display}${l.is_production_finished ? " · terminada" : ""}`, intent: l.is_production_finished ? "success" : "warning" }
    }
    if (l.product_type === "MANUFACTURABLE" && !l.track_inventory) {
        const can = l.manufacturable_quantity ?? 0
        return { status: "manufacturable", label: `Fabricable · ${amount(can)}`, intent: can >= pending ? "success" : "destructive" }
    }
    if (l.track_inventory) {
        if (l.available_stock === undefined) return null
        return { status: "stock", label: amount(l.available_stock), intent: l.available_stock >= pending ? "success" : "destructive" }
    }
    return { status: "available", label: "Disponible", intent: "success" }
}

/**
 * Lines of OV, OC and invoices (ADR-0087 lote 3a): one entity for every document line. `OrderLine` has
 * an index signature, so every field uses a typed accessor function. References use the documents
 * extension builder `docRef(f, …)`; a line without a product shows its name as plain text.
 */
export const orderLineEntity = defineEntity<OrderLine>()((f) => ({
    // Lines have no sheet of their own (not in ENTITY_REGISTRY): embedded collection, no default open.
    title: "Líneas",
    fields: {
        product: docRef(
            f,
            (l) => {
                const id = Number(l.product ?? l.product_id)
                return id ? { label: "inventory.product", id, display: nameOf(l) } : null
            },
            { ...fixed, label: "Producto", fallback: (l) => l.product_name || l.description || undefined },
        ),
        description: f.text((l) => nameOf(l), { ...fixed, label: "Producto" }),
        quantity: f.quantity((l) => l.quantity, { ...fixed, label: "Cantidad", uom: uomOf }),
        // OV: net computed from gross (ADR-0083); OC: unit_cost is already net.
        unitPrice: f.money((l) => l.unit_price_net ?? l.unit_cost ?? l.unit_price ?? l.price_unit, { ...fixed, label: "Precio unitario (neto)", header: "P. unit. neto" }),
        unitCost: f.money((l) => l.unit_cost, { ...fixed, label: "Costo original" }),
        discount: f.value("orderLineDiscount", lineDiscount, { ...fixed, label: "Descuento (IVA incl.)", header: "Dto. (IVA incl.)" }),
        delivered: f.progress(
            (l) => ({ done: lineQty(l.quantity_delivered ?? l.delivered_quantity), total: lineQty(l.quantity) }),
            { ...fixed, label: "Entregado", format: "ratio" },
        ),
        received: f.progress(
            (l) => ({ done: lineQty(l.quantity_received ?? l.received_quantity), total: lineQty(l.quantity) }),
            { ...fixed, label: "Recibido", format: "ratio" },
        ),
        receivedQty: f.quantity((l) => l.quantity_received ?? l.received_quantity ?? 0, { ...fixed, label: "Recibido", uom: uomOf }),
        invoiced: f.value("orderLineInvoiced", lineInvoiced, { ...fixed, label: "Facturado" }),
        pending: f.quantity((l) => linePending(l), { ...fixed, label: "Pendiente", uom: uomOf }),
        availability: f.status((l) => availability(l), { ...fixed, label: "Stock" }),
        ov: docRef(
            f,
            (l) => {
                const o = l.order
                if (o && typeof o === "object" && "label" in o && "id" in o) {
                    const ref = o as { label: string; id: number; display?: string | null; open?: { label: string; id: number } | null }
                    if (ref.label === "sales.saleorder" || !ref.label) {
                        return {
                            label: "sales.saleorder",
                            id: Number(ref.id),
                            display: String(ref.display ?? `OV-${ref.id}`),
                            open: ref.open,
                        }
                    }
                }
                if (l.order_id) {
                    return {
                        label: "sales.saleorder",
                        id: Number(l.order_id),
                        display: String(l.order_display ?? `OV-${l.order_id}`),
                    }
                }
                return null
            },
            { ...fixed, label: "OV", header: "OV", fallback: "—" },
        ),
        ocs: docRef(
            f,
            (l) => {
                const o = l.order
                if (o && typeof o === "object" && "label" in o && "id" in o) {
                    const ref = o as { label: string; id: number; display?: string | null; open?: { label: string; id: number } | null }
                    if (ref.label === "purchasing.purchaseorder") {
                        return {
                            label: "purchasing.purchaseorder",
                            id: Number(ref.id),
                            display: String(ref.display ?? `OCS-${ref.id}`),
                            open: ref.open,
                        }
                    }
                }
                return null
            },
            { ...fixed, label: "OCS", header: "OCS", fallback: "—" },
        ),
        order: docRef(
            f,
            (l) => {
                const o = l.order
                if (o && typeof o === "object" && "label" in o && "id" in o) {
                    const ref = o as { label: string; id: number; display?: string | null; open?: { label: string; id: number } | null }
                    return {
                        label: ref.label,
                        id: Number(ref.id),
                        display: String(ref.display ?? ref.id),
                        open: ref.open,
                    }
                }
                if (l.order_id) {
                    return {
                        label: "sales.saleorder",
                        id: Number(l.order_id),
                        display: String(l.order_display ?? `OV-${l.order_id}`),
                    }
                }
                return null
            },
            { ...fixed, label: "OV / OCS", header: "OV / OCS", fallback: "—" },
        ),
        workOrder: f.value(
            "orderLineWorkOrder",
            (l) => {
                const wo = l.work_order_summary
                // ADR-0204: only a workshop line is expected to have an OT now. A quick line
                // gets it when dispatched, a stock line ships from the warehouse (#660).
                const isMfg = isLineManufacturable(l) && (!l.fulfillment_mode || l.fulfillment_mode === "WORKSHOP")
                const relatedContactName = typeof wo?.related_contact_name === "string" && wo.related_contact_name.trim()
                    ? wo.related_contact_name
                    : null
                return {
                    workOrderId: wo?.id ? Number(wo.id) : null,
                    display: wo?.id ? String(wo.display_id ?? wo.number ?? `OT-${wo.id}`) : null,
                    relatedContactName,
                    isManufacturable: isMfg,
                    line: l,
                }
            },
            { ...fixed, label: "OT" },
        ),
        subtotal: f.money((l) => l.subtotal_net ?? l.subtotal, { ...fixed, label: "Subtotal (neto)", header: "Subtotal neto" }),
    },
}))

const saleTable = orderLineEntity.views({
    table: { columns: ["product", "quantity", "unitPrice", "delivered", "invoiced", "workOrder", "subtotal"] },
}).table

const saleInvoiceTable = orderLineEntity.views({
    table: { columns: ["product", "quantity", "unitPrice", "subtotal", "ov", "workOrder"] },
}).table

/** Sales tables of a document with line discounts: same columns plus the discount. */
const discountedSaleTable = orderLineEntity.views({
    table: { columns: ["product", "quantity", "discount", "unitPrice", "delivered", "invoiced", "workOrder", "subtotal"] },
}).table

const discountedSaleInvoiceTable = orderLineEntity.views({
    table: { columns: ["product", "quantity", "discount", "unitPrice", "subtotal", "ov", "workOrder"] },
}).table

const purchaseInvoiceTable = orderLineEntity.views({
    table: { columns: ["product", "quantity", "unitPrice", "subtotal", "ocs"] },
}).table

/** Read-only line tables of the document sheets. The totals live in `DocumentTotalsSummary`, so no footer. */
export const orderLineViews = {
    sale: saleTable,
    // OC: "Recibido" and no OT column. `without("work_order_summary")` would not compile (TC-012).
    purchase: orderLineEntity.views({
        table: { columns: ["product", "quantity", "unitPrice", "received", "invoiced", "subtotal"] },
    }).table,
    invoice: saleInvoiceTable,
    saleInvoice: saleInvoiceTable,
    purchaseInvoice: purchaseInvoiceTable,
}

/** Table of a document sheet; the discount column appears only when some line has one. */
export function orderLineTable(kind: keyof typeof orderLineViews, lines: OrderLine[]) {
    if (!lines.some(lineDiscount)) return orderLineViews[kind]
    if (kind === "sale") return discountedSaleTable
    if (kind === "saleInvoice" || kind === "invoice") return discountedSaleInvoiceTable
    return orderLineViews[kind]
}
