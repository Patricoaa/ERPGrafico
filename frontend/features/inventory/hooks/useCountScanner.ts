"use client"

import { useCallback, useEffect, useRef, type Dispatch, type RefObject, type SetStateAction } from "react"
import { toast } from "sonner"
import { useKeyboardScan } from "@/features/documents"
import { parseDocumentScan } from "@/lib/document-scan"
import { showApiError } from "@/lib/errors"
import { inventoryApi } from "../api/inventoryApi"
import type { InventoryCountLine } from "../types"
import { findCountLineByCode } from "../utils/findCountLineByCode"

const TOAST_ID = "count-scan"

interface UseCountScannerOptions {
    enabled: boolean
    /** Guardando o aplicando: un escaneo se perdería, se rechaza con aviso. */
    busy: boolean
    lines: InventoryCountLine[] | undefined
    edits: Map<number, number>
    setEdits: Dispatch<SetStateAction<Map<number, number>>>
    /** Tabla de líneas: un escaneo con el cursor en una de sus cantidades también cuenta. */
    tableRef: RefObject<HTMLElement | null>
    /** Agrega el producto al conteo y devuelve las líneas resultantes. */
    addProduct: (productId: number) => Promise<InventoryCountLine[]>
}

/**
 * Cuenta con el lector (ADR-0221): cada escaneo suma 1 al «stock real» de la línea del producto; la línea sin
 * contar parte de 0, no del stock teórico. Si el producto no está en el conteo, primero lo agrega.
 */
export function useCountScanner({ enabled, busy, lines, edits, setEdits, tableRef, addProduct }: UseCountScannerOptions): void {
    // Los escaneos se procesan en orden y leen siempre lo último, haya o no un render entre ellos.
    const linesRef = useRef<InventoryCountLine[]>(lines ?? [])
    const editsRef = useRef(edits)
    const beforeBurstRef = useRef(edits)
    const queueRef = useRef<Promise<void>>(Promise.resolve())
    useEffect(() => { linesRef.current = lines ?? [] }, [lines])
    useEffect(() => { editsRef.current = edits }, [edits])

    const write = useCallback((next: Map<number, number>) => {
        editsRef.current = next
        setEdits(next)
    }, [setEdits])

    const countOne = useCallback(async (code: string) => {
        try {
            let line = findCountLineByCode(linesRef.current, code)
            if (!line) {
                const product = await inventoryApi.getProductByCode(code)
                if (!product) {
                    toast.error(`Ningún producto tiene el código «${code}»`, { id: TOAST_ID })
                    return
                }
                line = linesRef.current.find((l) => l.product === product.id)
                if (!line) {
                    linesRef.current = await addProduct(product.id)
                    line = linesRef.current.find((l) => l.product === product.id)
                }
            }
            if (!line) return
            const counted = (editsRef.current.get(line.id) ?? line.counted_qty ?? 0) + 1
            write(new Map(editsRef.current).set(line.id, counted))
            toast.success(`${line.product_name}: ${counted}`, { id: TOAST_ID })
        } catch (error) {
            showApiError(error, "Error al contar el producto escaneado")
        }
    }, [addProduct, write])

    const tableDialog = () => tableRef.current?.closest('[role="dialog"]') ?? null

    useKeyboardScan(
        (scanned) => {
            const code = scanned.trim()
            // Los documentos internos los abre el detector del dashboard.
            if (!enabled || parseDocumentScan(code)) return false
            // Otro diálogo encima (teclado numérico, confirmación): el escaneo no es para el conteo.
            const dialog = document.activeElement?.closest('[role="dialog"], [role="alertdialog"]')
            if (dialog && dialog !== tableDialog()) return false
            // Deshace lo que el lector escribió en una cantidad antes de reconocerse como escaneo.
            if (editsRef.current !== beforeBurstRef.current) write(beforeBurstRef.current)
            if (busy) {
                toast.warning("Espera a que termine de guardar y vuelve a escanear", { id: TOAST_ID })
                return true
            }
            queueRef.current = queueRef.current.then(() => countOne(code))
            return true
        },
        {
            captureIn: (element) => enabled && !!tableRef.current?.contains(element),
            onBurstStart: () => { beforeBurstRef.current = editsRef.current },
        },
    )
}
