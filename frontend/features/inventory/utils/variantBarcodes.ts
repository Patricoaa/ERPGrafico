import type { Product, ProductBarcode } from "@/types/entities"

/** Una fila por código, y una vacía para la variante que no tiene ninguno. */
export interface VariantBarcodeRow {
    key: string
    variant: Product
    /** Posición en los códigos de la variante. */
    index: number
    code: string
}

const EMPTY: ProductBarcode = { code: "", description: "" }

export const normalizeCode = (code: string) => code.trim().toLowerCase()

/** Códigos que se guardan: sin espacios alrededor y sin filas vacías. */
export const filledBarcodes = (barcodes: readonly ProductBarcode[]): ProductBarcode[] =>
    barcodes.map((b) => ({ code: b.code.trim(), description: b.description })).filter((b) => b.code !== "")

export function barcodeRows(variants: readonly Product[], barcodesOf: (v: Product) => readonly ProductBarcode[]): VariantBarcodeRow[] {
    return variants.flatMap((variant) => {
        const barcodes = barcodesOf(variant)
        return (barcodes.length > 0 ? barcodes : [EMPTY]).map(({ code }, index) => ({ key: `${variant.id}:${index}`, variant, index, code }))
    })
}

/** Códigos de una variante con el de `index` cambiado (`null` lo quita). */
export function withBarcode(barcodes: readonly ProductBarcode[], index: number, code: string | null): ProductBarcode[] {
    if (code === null) return barcodes.filter((_, i) => i !== index)
    if (index >= barcodes.length) return [...barcodes, { ...EMPTY, code }]
    return barcodes.map((b, i) => (i === index ? { ...b, code } : b))
}

export const sameBarcodes = (a: readonly ProductBarcode[], b: readonly ProductBarcode[]) =>
    a.length === b.length && a.every((item, i) => item.code === b[i].code && item.description === b[i].description)

/** Filas cuyo código ya usa otra fila anterior: `{ [key]: mensaje }`. */
export function repeatedCodes(rows: readonly VariantBarcodeRow[]): Record<string, string> {
    const first = new Map<string, VariantBarcodeRow>()
    const errors: Record<string, string> = {}
    for (const row of rows) {
        const code = normalizeCode(row.code)
        if (!code) continue
        const owner = first.get(code)
        if (owner) errors[row.key] = `Repetido: ya está en ${owner.variant.name}`
        else first.set(code, row)
    }
    return errors
}
