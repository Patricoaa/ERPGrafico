import type { Product } from "@/types/entities"

export type VariantGap = "price" | "bom" | "barcode"

export const GAP_LABEL: Record<VariantGap, string> = { price: "Precio", bom: "LdM", barcode: "Código" }

/** Qué le falta a una variante para venderse o encontrarse con el lector. */
export function variantGaps(v: Product): VariantGap[] {
    const gaps: VariantGap[] = []
    if (v.can_be_sold !== false && v.price_mode !== "OPEN" && !(Number(v.list_price_gross) > 0)) gaps.push("price")
    // Sin entrega inmediata, la LdM es opcional: se puede fabricar a pedido.
    if (v.allows_immediate_delivery && !v.has_active_bom) gaps.push("bom")
    if (!v.barcodes?.length) gaps.push("barcode")
    return gaps
}
