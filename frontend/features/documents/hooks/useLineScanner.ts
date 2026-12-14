"use client"

import { useCallback, useRef, type RefObject } from "react"
import { toast } from "sonner"
import { useScanIntoTable, type ScanChange } from "./useScanIntoTable"

export interface ScanLine {
    /** `key` de la fila en la tabla editable. */
    key: string
    productId: number | null
    name: string
    /** Lo pendiente; 0 si la línea no se puede procesar. */
    max: number
}

interface LineValue {
    key: string
    values: Record<string, number>
}

interface UseLineScannerOptions<V extends LineValue> {
    busy: boolean
    tableRef: RefObject<HTMLElement | null>
    lines: ScanLine[]
    /** Nombre de la cantidad que suma el escaneo. */
    input: string
    read: () => V[]
    write: (values: V[]) => void
    /** Producto que responde al código; `null` si ninguno. */
    findProductId: (code: string) => Promise<number | null>
}

const withQuantity = <V extends LineValue>(value: V, input: string, quantity: number): V =>
    ({ ...value, values: { ...value.values, [input]: quantity } })

/**
 * Verifica con el lector las líneas de una entrega o recepción (ADR-0221). Las cantidades vienen rellenadas con
 * lo pendiente: el primer escaneo reconocido las pone en 0 y cada lectura suma 1, sin pasar de lo pendiente.
 */
export function useLineScanner<V extends LineValue>({ busy, tableRef, lines, input, read, write, findProductId }: UseLineScannerOptions<V>): void {
    const startedRef = useRef(false)
    const productIdsRef = useRef(new Map<string, number>())

    const resolve = useCallback(async (code: string): Promise<ScanChange<V[]> | null> => {
        const cacheKey = code.toLowerCase()
        const productId = productIdsRef.current.get(cacheKey) ?? (await findProductId(code))
        if (productId === null) {
            toast.error(`Ningún producto tiene el código «${code}»`)
            return null
        }
        productIdsRef.current.set(cacheKey, productId)

        const own = lines.filter((line) => line.productId === productId)
        if (own.length === 0) {
            toast.error(`El producto del código «${code}» no está en este documento`)
            return null
        }
        const open = own.filter((line) => line.max > 0)
        if (open.length === 0) {
            toast.error(`${own[0].name}: nada pendiente que procesar`)
            return null
        }

        const isFirst = !startedRef.current
        startedRef.current = true
        return (current) => {
            const base = isFirst ? current.map((value) => withQuantity(value, input, 0)) : current
            const quantityOf = (key: string) => base.find((value) => value.key === key)?.values[input] ?? 0
            const target = open.find((line) => quantityOf(line.key) < line.max)
            if (!target) {
                return { next: base, message: { type: "warning", text: `${open[0].name}: ya está completo` } }
            }
            const quantity = Math.min(target.max, quantityOf(target.key) + 1)
            return {
                next: base.map((value) => (value.key === target.key ? withQuantity(value, input, quantity) : value)),
                message: { type: "success", text: `${target.name}: ${quantity} de ${target.max}` },
            }
        }
    }, [findProductId, input, lines])

    useScanIntoTable({ enabled: true, busy, tableRef, read, write, resolve })
}
