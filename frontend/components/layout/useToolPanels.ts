"use client"

import { useCallback, useState } from "react"

/**
 * Estado de las herramientas del workspace: buscador, calculadora y bandeja son modales,
 * por lo que solo uno puede estar abierto a la vez (ADR-0162 Enmienda 5).
 */
export function useToolPanels() {
    const [isSearchOpen, setIsSearchOpenState] = useState(false)
    const [isCalculatorOpen, setIsCalculatorOpen] = useState(false)
    const [isInboxOpen, setIsInboxOpen] = useState(false)
    // La calculadora conserva lo cargado: el shell la deja montada tras la primera apertura.
    const [hasOpenedCalculator, setHasOpenedCalculator] = useState(false)

    const setSearchOpen = useCallback((open: boolean) => {
        if (open) { setIsCalculatorOpen(false); setIsInboxOpen(false) }
        setIsSearchOpenState(open)
    }, [])

    const openCalculator = useCallback(() => {
        setIsSearchOpenState(false)
        setIsInboxOpen(false)
        setHasOpenedCalculator(true)
        setIsCalculatorOpen(true)
    }, [])

    const openInbox = useCallback(() => {
        setIsSearchOpenState(false)
        setIsCalculatorOpen(false)
        setIsInboxOpen(true)
    }, [])

    const closeCalculator = useCallback(() => setIsCalculatorOpen(false), [])
    const closeInbox = useCallback(() => setIsInboxOpen(false), [])

    return {
        isSearchOpen, setSearchOpen,
        isCalculatorOpen, openCalculator, closeCalculator, hasOpenedCalculator,
        isInboxOpen, openInbox, closeInbox,
    }
}
