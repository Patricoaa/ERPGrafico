import { act, fireEvent, renderHook } from "@testing-library/react"
import { describe, it, expect, beforeEach } from "vitest"

import { useRailCollapsed } from "../useRailCollapsed"
import { railLabel } from "../rail-labels"

describe("useRailCollapsed", () => {
    beforeEach(() => localStorage.clear())

    it("parte colapsado, alterna con Ctrl+B y recuerda la preferencia", () => {
        const { result, unmount } = renderHook(() => useRailCollapsed())
        expect(result.current[0]).toBe(true)
        act(() => { fireEvent.keyDown(window, { key: "b", ctrlKey: true }) })
        expect(result.current[0]).toBe(false)
        unmount()
        expect(renderHook(() => useRailCollapsed()).result.current[0]).toBe(false)
    })

    it("no actúa mientras se escribe", () => {
        const input = document.body.appendChild(document.createElement("input"))
        const { result } = renderHook(() => useRailCollapsed())
        act(() => { fireEvent.keyDown(input, { key: "b", ctrlKey: true }) })
        expect(result.current[0]).toBe(true)
        input.remove()
    })
})

describe("railLabel", () => {
    it("el grupo del catálogo y su primera vista no se llaman igual", () => {
        expect(railLabel("Catálogo de Productos", true)).toBe("Catálogo")
        expect(railLabel("Catálogo de Productos", false)).toBe("Productos")
        expect(railLabel("Plan de Cuentas", false)).toBe("Plan de Cuentas")
    })
})
