/** Tope de una cantidad escrita a mano: por encima es un código de barras que cayó en el campo. */
export const MAX_TYPED_QUANTITY = 999_999

/** Evita restos binarios (0,1 + 0,2) al sumar o restar cantidades. */
export function roundQuantity(value: number): number {
    return Math.round(value * 10_000) / 10_000
}

/** Cantidad como la escribe el operador: coma decimal y sin separador de miles. */
export function quantityText(value: number): string {
    return String(roundQuantity(value)).replace(".", ",")
}

/**
 * Lee una cantidad escrita: acepta coma o punto decimal y puntos de miles (`1.500` es mil quinientos).
 * `null` si está vacía, no es un número positivo o es demasiado grande.
 */
export function parseQuantityText(text: string): number | null {
    const raw = text.trim()
    const hasThousands = raw.includes(",") || /^[1-9]\d{0,2}(\.\d{3})+$/.test(raw)
    const normalized = hasThousands ? raw.replace(/\./g, "").replace(",", ".") : raw
    if (!/^(\d+(\.\d*)?|\.\d+)$/.test(normalized)) return null
    const value = roundQuantity(Number(normalized))
    return value > 0 && value <= MAX_TYPED_QUANTITY ? value : null
}
