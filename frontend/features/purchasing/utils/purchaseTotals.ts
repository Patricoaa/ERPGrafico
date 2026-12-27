interface PurchaseAmountLine {
    quantity: number
    unitCost: number
}

/** El costo unitario neto admite dos decimales, como `PurchaseLine.unit_cost` (ADR-0254). */
export function parseUnitCost(input: string): number {
    return Math.round((parseFloat(input) || 0) * 100) / 100
}

/**
 * Importe neto de la línea en pesos enteros, con el mismo redondeo del servidor.
 * Se multiplica en centésimas para que el punto flotante no mueva un `,5`.
 */
export function purchaseLineNet({ quantity, unitCost }: PurchaseAmountLine): number {
    return Math.round((Math.round((quantity || 0) * 100) * Math.round((unitCost || 0) * 100)) / 10000)
}

/** Totales de la compra: suma de líneas redondeadas e IVA sobre el neto total, como `NetFirstTotals`. */
export function purchaseTotals(lines: PurchaseAmountLine[], taxRatePercent: number): { net: number; tax: number; total: number } {
    const net = lines.reduce((sum, line) => sum + purchaseLineNet(line), 0)
    const tax = Math.round((net * taxRatePercent) / 100)
    return { net, tax, total: net + tax }
}
