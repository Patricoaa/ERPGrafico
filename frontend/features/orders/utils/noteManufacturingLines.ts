import type { NoteLineItem } from "@/features/notes"
import type { SaleOrderLine } from "@/features/sales"

/** A note line seen by the manufacturing step, which speaks the order-line (snake_case) contract. */
export type NoteMfgStepLine = SaleOrderLine & { note_line_id: number | string }

/**
 * The note's lines that need the manufacturing step: the ones included in the note
 * (`noteQuantity > 0`) and manufacturable. The note wizard names the product traits in
 * camelCase, the step reads them in snake_case.
 */
export function toStepLines(lines: NoteLineItem[]): NoteMfgStepLine[] {
    return lines
        .filter((l) => l.noteQuantity > 0 && l.productType === "MANUFACTURABLE")
        .map((l) => ({
            note_line_id: l.lineId,
            id: Number(l.productId),
            product_id: Number(l.productId),
            product_name: l.productName,
            product_code: l.productCode,
            description: l.productName,
            product_type: l.productType,
            track_inventory: l.trackInventory,
            has_bom: l.hasBom,
            allows_immediate_delivery: l.allowsImmediateDelivery,
            quantity: l.noteQuantity,
            uom: l.uomId ?? "",
            unit_price: l.noteUnitPrice,
            tax_rate: 0,
            total_gross: l.noteQuantity * (l.noteUnitPrice + (l.taxAmountPerUnit ?? 0)),
            manufacturing_data: l.manufacturingData,
        }))
}

/** Writes what the step edited (the manufacturing data) back into the note's lines. */
export function applyStepLines(lines: NoteLineItem[], edited: NoteMfgStepLine[]): NoteLineItem[] {
    const byLine = new Map(edited.map((l) => [l.note_line_id, l.manufacturing_data]))
    return lines.map((l) => (byLine.has(l.lineId) ? { ...l, manufacturingData: byLine.get(l.lineId) } : l))
}
