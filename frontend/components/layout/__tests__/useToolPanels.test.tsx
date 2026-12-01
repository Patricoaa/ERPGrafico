import { describe, it, expect } from "vitest"
import { act, renderHook } from "@testing-library/react"
import { useToolPanels } from "../useToolPanels"

describe("useToolPanels", () => {
    it("abre un modal a la vez: calculadora, bandeja y buscador se excluyen", () => {
        const { result } = renderHook(() => useToolPanels())
        act(() => result.current.openCalculator())
        expect(result.current.isCalculatorOpen).toBe(true)
        act(() => result.current.openInbox())
        expect(result.current.isInboxOpen).toBe(true)
        expect(result.current.isCalculatorOpen).toBe(false)
        act(() => result.current.setSearchOpen(true))
        expect(result.current.isSearchOpen).toBe(true)
        expect(result.current.isInboxOpen).toBe(false)
    })

    it("la calculadora queda montada tras su primera apertura para conservar su estado", () => {
        const { result } = renderHook(() => useToolPanels())
        expect(result.current.hasOpenedCalculator).toBe(false)
        act(() => result.current.openCalculator())
        act(() => result.current.closeCalculator())
        expect(result.current.isCalculatorOpen).toBe(false)
        expect(result.current.hasOpenedCalculator).toBe(true)
    })

    it("cierra la bandeja sin afectar al buscador", () => {
        const { result } = renderHook(() => useToolPanels())
        act(() => result.current.openInbox())
        act(() => result.current.closeInbox())
        expect(result.current.isInboxOpen).toBe(false)
        expect(result.current.isSearchOpen).toBe(false)
    })
})
