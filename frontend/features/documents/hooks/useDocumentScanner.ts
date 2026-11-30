"use client"

import { useCallback } from "react"
import { toast } from "sonner"
import { useGlobalModals } from "@/components/providers/GlobalModalProvider"
import { hasEntityDrawer } from "@/lib/entity-drawers"
import { SCAN_PREFIX, parseDocumentScan } from "@/lib/document-scan"
import { useKeyboardScan } from "./useKeyboardScan"

/**
 * Escucha el lector USB en todo el dashboard: un código `ERP<código><id>` (Code 128 o QR) abre la pestaña del documento.
 * Con el foco en un campo editable no actúa (no roba escritura). El POS tiene su propio layout y no lo monta.
 */
export function useDocumentScanner(): void {
    const { openEntity } = useGlobalModals()

    const onScan = useCallback((scanned: string): boolean => {
        if (!scanned.toUpperCase().startsWith(SCAN_PREFIX)) return false
        const target = parseDocumentScan(scanned)
        if (!target) {
            toast.error("Código no reconocido")
        } else if (!hasEntityDrawer(target.label)) {
            toast.error("Este documento no se puede abrir por escaneo")
        } else {
            openEntity(target.label, target.id)
        }
        return true
    }, [openEntity])

    useKeyboardScan(onScan)
}
