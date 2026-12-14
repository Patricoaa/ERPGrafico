"use client"

import { useCallback, useEffect, useRef, type Dispatch, type RefObject, type SetStateAction } from "react"
import { toast } from "sonner"
import { useScanIntoTable, type ScanChange } from "@/features/documents"
import { inventoryApi } from "../api/inventoryApi"
import type { InventoryCountLine } from "../types"
import { findCountLineByCode } from "../utils/findCountLineByCode"

interface UseCountScannerOptions {
    enabled: boolean
    busy: boolean
    lines: InventoryCountLine[] | undefined
    edits: Map<number, number>
    setEdits: Dispatch<SetStateAction<Map<number, number>>>
    tableRef: RefObject<HTMLElement | null>
    /** Agrega el producto al conteo y devuelve las líneas resultantes. */
    addProduct: (productId: number) => Promise<InventoryCountLine[]>
}

/**
 * Cuenta con el lector (ADR-0221): cada escaneo suma 1 al «stock real» de la línea del producto; la línea sin
 * contar parte de 0, no del stock teórico. Si el producto no está en el conteo, primero lo agrega.
 */
export function useCountScanner({ enabled, busy, lines, edits, setEdits, tableRef, addProduct }: UseCountScannerOptions): void {
    // Se leen siempre los últimos valores, haya o no un render entre dos escaneos.
    const linesRef = useRef<InventoryCountLine[]>(lines ?? [])
    const editsRef = useRef(edits)
    useEffect(() => { linesRef.current = lines ?? [] }, [lines])
    useEffect(() => { editsRef.current = edits }, [edits])

    const read = useCallback(() => editsRef.current, [])
    const write = useCallback((next: Map<number, number>) => {
        editsRef.current = next
        setEdits(next)
    }, [setEdits])

    const resolve = useCallback(async (code: string): Promise<ScanChange<Map<number, number>> | null> => {
        let line = findCountLineByCode(linesRef.current, code)
        if (!line) {
            const product = await inventoryApi.getProductByCode(code)
            if (!product) {
                toast.error(`Ningún producto tiene el código «${code}»`)
                return null
            }
            line = linesRef.current.find((l) => l.product === product.id)
            if (!line) {
                linesRef.current = await addProduct(product.id)
                line = linesRef.current.find((l) => l.product === product.id)
            }
        }
        if (!line) return null
        const { id, counted_qty, product_name } = line
        return (current) => {
            const counted = (current.get(id) ?? counted_qty ?? 0) + 1
            return { next: new Map(current).set(id, counted), message: { type: "success", text: `${product_name}: ${counted}` } }
        }
    }, [addProduct])

    useScanIntoTable({ enabled, busy, tableRef, read, write, resolve })
}
