"use client"

import { useCallback, useRef, type RefObject } from "react"
import { toast } from "sonner"
import { parseDocumentScan } from "@/lib/document-scan"
import { showApiError } from "@/lib/errors"
import { useKeyboardScan } from "./useKeyboardScan"

const TOAST_ID = "table-scan"

export interface ScanResult<S> {
    next: S
    message: { type: "success" | "warning"; text: string }
}

/** Cambio que un escaneo aplica al estado de la tabla. Debe ser puro: se aplica también a la copia previa. */
export type ScanChange<S> = (state: S) => ScanResult<S>

interface UseScanIntoTableOptions<S> {
    enabled: boolean
    /** Guardando: un escaneo se perdería, se rechaza con aviso. */
    busy: boolean
    /** Tabla de cantidades: un escaneo con el cursor en una de sus celdas también cuenta. */
    tableRef: RefObject<HTMLElement | null>
    read: () => S
    write: (state: S) => void
    /** Traduce un código en un cambio; `null` si no aplica (avisa él mismo). */
    resolve: (code: string) => Promise<ScanChange<S> | null>
}

/**
 * Escaneo de productos sobre una tabla de cantidades (ADR-0221). Los escaneos se procesan en orden.
 *
 * El lector escribe en la celda enfocada antes de reconocerse, así que se guarda el estado al empezar la
 * ráfaga y se restaura. Lo que otro escaneo resuelva entretanto se aplica también a esa copia, para no perderlo.
 */
export function useScanIntoTable<S>({ enabled, busy, tableRef, read, write, resolve }: UseScanIntoTableOptions<S>): void {
    const beforeBurstRef = useRef<{ state: S } | null>(null)
    const queueRef = useRef<Promise<void>>(Promise.resolve())

    const apply = useCallback(async (code: string) => {
        try {
            const change = await resolve(code)
            if (!change) return
            if (beforeBurstRef.current) beforeBurstRef.current = { state: change(beforeBurstRef.current.state).next }
            const { next, message } = change(read())
            write(next)
            toast[message.type](message.text, { id: TOAST_ID })
        } catch (error) {
            showApiError(error, "Error al procesar el código escaneado")
        }
    }, [read, resolve, write])

    useKeyboardScan(
        (scanned) => {
            const code = scanned.trim()
            // Los documentos internos los abre el detector del dashboard.
            if (!enabled || parseDocumentScan(code)) return false
            // Otro diálogo encima (teclado numérico, confirmación): el escaneo no es para esta tabla.
            const table = tableRef.current
            const dialog = document.activeElement?.closest('[role="dialog"], [role="alertdialog"]')
            if (dialog && dialog !== table?.closest('[role="dialog"]')) return false
            if (table?.contains(document.activeElement) && beforeBurstRef.current) write(beforeBurstRef.current.state)
            beforeBurstRef.current = null
            if (busy) {
                toast.warning("Espera a que termine de guardar y vuelve a escanear", { id: TOAST_ID })
                return true
            }
            queueRef.current = queueRef.current.then(() => apply(code))
            return true
        },
        {
            captureIn: (element) => enabled && !!tableRef.current?.contains(element),
            onBurstStart: () => { beforeBurstRef.current = { state: read() } },
        },
    )
}
