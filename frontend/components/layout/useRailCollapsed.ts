"use client"

import { useCallback, useEffect, useSyncExternalStore } from "react"

const STORAGE_KEY = "erp.rail.collapsed"
const CHANGE_EVENT = "erp:rail-collapsed"

// Colapsado por defecto: solo un «0» guardado (quien lo expandió) lo abre.
const read = () => localStorage.getItem(STORAGE_KEY) !== "0"

const subscribe = (onChange: () => void) => {
    window.addEventListener(CHANGE_EVENT, onChange)
    window.addEventListener("storage", onChange)
    return () => {
        window.removeEventListener(CHANGE_EVENT, onChange)
        window.removeEventListener("storage", onChange)
    }
}

const isTyping = (target: EventTarget | null) =>
    target instanceof HTMLElement && (target.isContentEditable || target.closest("input, textarea, select, [contenteditable='true']") !== null)

/** Riel colapsado: preferencia del navegador, alternable con Ctrl/⌘ B (ADR-0235). */
export function useRailCollapsed(): [boolean, () => void] {
    const collapsed = useSyncExternalStore(subscribe, read, () => true)
    const toggle = useCallback(() => {
        localStorage.setItem(STORAGE_KEY, read() ? "0" : "1")
        window.dispatchEvent(new Event(CHANGE_EVENT))
    }, [])

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "b") return
            if (event.defaultPrevented || isTyping(event.target)) return
            event.preventDefault()
            toggle()
        }
        window.addEventListener("keydown", onKeyDown)
        return () => window.removeEventListener("keydown", onKeyDown)
    }, [toggle])

    return [collapsed, toggle]
}
