import type { ProductBarcode } from "@/types/entities"

const EMPTY: ProductBarcode = { code: "", description: "" }

export const normalizeCode = (code: string) => code.trim().toLowerCase()

/** Códigos que se guardan: sin espacios alrededor y sin filas vacías. */
export const filledBarcodes = (barcodes: readonly ProductBarcode[]): ProductBarcode[] =>
    barcodes.map((b) => ({ code: b.code.trim(), description: b.description })).filter((b) => b.code !== "")

/** Códigos de una variante con el de `index` cambiado (`null` lo quita). */
export function withBarcode(barcodes: readonly ProductBarcode[], index: number, code: string | null): ProductBarcode[] {
    if (code === null) return barcodes.filter((_, i) => i !== index)
    if (index >= barcodes.length) return [...barcodes, { ...EMPTY, code }]
    return barcodes.map((b, i) => (i === index ? { ...b, code } : b))
}

export const sameBarcodes = (a: readonly ProductBarcode[], b: readonly ProductBarcode[]) =>
    a.length === b.length && a.every((item, i) => item.code === b[i].code && item.description === b[i].description)
