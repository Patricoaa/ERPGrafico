"use client"

import { useEffect, useRef } from "react"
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
 * Escucha un lector USB en modo teclado en toda la ventana: una ráfaga (< 35 ms entre teclas, ≥ 6 caracteres, Enter)
 * llama `onScan(texto)`. Con el foco en un campo editable no actúa (no roba escritura; ese campo recibe el escaneo).
 * Si `onScan` devuelve `true` el Enter se consume en fase de captura y no llega al elemento enfocado (fila, menú…).
 */
export function useKeyboardScan(onScan: (text: string) => boolean): void {
    const handlerRef = useRef(onScan)
    useEffect(() => {
        handlerRef.current = onScan
    }, [onScan])

    useEffect(() => {
        const buffer = createScanBuffer()
        const onKeyDown = (event: KeyboardEvent) => {
            if (isEditableFocus()) {
                buffer.reset()
                return
            }
            const scanned = buffer.push(event.key, event.timeStamp)
            if (!scanned) return
            if (handlerRef.current(scanned)) {
                event.preventDefault()
                event.stopPropagation()
            }
        }
        window.addEventListener("keydown", onKeyDown, { capture: true })
        return () => window.removeEventListener("keydown", onKeyDown, { capture: true })
    }, [])
}
