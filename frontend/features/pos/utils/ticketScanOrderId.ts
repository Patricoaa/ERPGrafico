/**
 * OV cuyo código se imprime en el Ticket de Venta. El cobro del POS devuelve la factura (`InvoiceSerializer`):
 * la OV viene en `sale_order` (id) y `sale_order_detail`. Si la venta se entregó en el acto no hay retiro
 * pendiente y el ticket no lleva código. Recibe `unknown` porque `TransactionData` tipa esos campos como tal.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null
}

function positiveId(value: unknown): number | null {
    return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null
}

export function ticketScanOrderId(data: unknown): number | null {
    if (!isRecord(data)) return null
    const detail = isRecord(data.sale_order_detail) ? data.sale_order_detail : null
    if (detail?.delivery_status === "DELIVERED") return null
    const ref = data.sale_order
    return positiveId(isRecord(ref) ? ref.id : ref) ?? positiveId(detail?.id)
}
