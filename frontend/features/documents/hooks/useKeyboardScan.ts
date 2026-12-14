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

export interface KeyboardScanOptions {
    captureIn?: (element: HTMLElement) => boolean
    onBurstStart?: () => void
}

/**
 * Escucha un lector USB en modo teclado en toda la ventana: una ráfaga (< 35 ms entre teclas, ≥ 6 caracteres, Enter)
 * llama `onScan(texto)`. Con el foco en un campo editable no actúa (no roba escritura; ese campo recibe el escaneo).
 * Si `onScan` devuelve `true` el Enter se consume en fase de captura y no llega al elemento enfocado (fila, menú…).
 *
 * `options.captureIn` marca campos donde el escaneo sí se captura (p. ej. una celda de cantidad). El lector escribe en
 * ellos antes de que se sepa que es un escaneo: `onBurstStart` avisa en la primera tecla, antes de que se inserte,
 * para guardar el estado y restaurarlo en `onScan`.
 */
export function useKeyboardScan(onScan: (text: string) => boolean, options?: KeyboardScanOptions): void {
    const handlerRef = useRef(onScan)
    const optionsRef = useRef(options)
    useEffect(() => {
        handlerRef.current = onScan
        optionsRef.current = options
    }, [onScan, options])

    useEffect(() => {
        const buffer = createScanBuffer()
        const onKeyDown = (event: KeyboardEvent) => {
            const focused = document.activeElement
            if (isEditableFocus() && !(focused instanceof HTMLElement && optionsRef.current?.captureIn?.(focused))) {
                buffer.reset()
                return
            }
            const scanned = buffer.push(event.key, event.timeStamp)
            if (!scanned) {
                if (buffer.size() === 1) optionsRef.current?.onBurstStart?.()
                return
            }
            if (handlerRef.current(scanned)) {
                event.preventDefault()
                event.stopPropagation()
            }
        }
        window.addEventListener("keydown", onKeyDown, { capture: true })
        return () => window.removeEventListener("keydown", onKeyDown, { capture: true })
    }, [])
}
