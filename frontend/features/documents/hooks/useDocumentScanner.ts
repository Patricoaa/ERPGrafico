"use client"

import { useEffect } from "react"
import { toast } from "sonner"
import { useGlobalModals } from "@/components/providers/GlobalModalProvider"
import { hasEntityDrawer } from "@/lib/entity-drawers"
import { SCAN_PREFIX, parseDocumentScan } from "@/lib/document-scan"
import { createScanBuffer } from "../utils/scanBuffer"

// Inputs donde se escribe texto: checkbox, radio, botones, rangos o archivos no cuentan.
const NON_TEXT_INPUT_TYPES = new Set(["checkbox", "radio", "button", "submit", "reset", "image", "file", "range", "color", "hidden"])

function isEditableFocus(): boolean {
    const el = document.activeElement
    if (!(el instanceof HTMLElement)) return false
    if (el.isContentEditable) return true
    if (el instanceof HTMLInputElement) return !NON_TEXT_INPUT_TYPES.has(el.type)
    return el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement
}

/**
 * Escucha el lector USB en todo el dashboard: un código `ERP<código><id>` (Code 128 o QR) abre la pestaña del documento.
 * Con el foco en un campo editable no actúa (no roba escritura). El POS tiene su propio layout y no lo monta.
 */
export function useDocumentScanner(): void {
    const { openEntity } = useGlobalModals()

    useEffect(() => {
        const buffer = createScanBuffer()
        const onKeyDown = (event: KeyboardEvent) => {
            if (isEditableFocus()) {
                buffer.reset()
                return
            }
            const scanned = buffer.push(event.key, event.timeStamp)
            if (!scanned || !scanned.toUpperCase().startsWith(SCAN_PREFIX)) return
            // Fase de captura: el Enter del escaneo no llega al elemento enfocado (fila, menú…), que si no actuaría también.
            event.preventDefault()
            event.stopPropagation()
            const target = parseDocumentScan(scanned)
            if (!target) {
                toast.error("Código no reconocido")
                return
            }
            if (!hasEntityDrawer(target.label)) {
                toast.error("Este documento no se puede abrir por escaneo")
                return
            }
            openEntity(target.label, target.id)
        }
        window.addEventListener("keydown", onKeyDown, { capture: true })
        return () => window.removeEventListener("keydown", onKeyDown, { capture: true })
    }, [openEntity])
}
