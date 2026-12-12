import { act, renderHook } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const replace = vi.fn()
const push = vi.fn()
const state = { search: "", saved: undefined as string | undefined, authenticated: true }
const saveViewMode = vi.fn()

vi.mock("next/navigation", () => ({
    useSearchParams: () => new URLSearchParams(state.search),
    useRouter: () => ({ replace, push }),
    usePathname: () => "/inventory/products",
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ isAuthenticated: state.authenticated }) }))
vi.mock("../useViewModePreference", () => ({
    useViewModePreference: () => ({ getSavedView: () => state.saved, saveViewMode }),
}))

import { useViewMode } from "../useViewMode"

const LABEL = "inventory.product"

describe("useViewMode", () => {
    beforeEach(() => {
        replace.mockClear()
        push.mockClear()
        saveViewMode.mockClear()
        state.search = ""
        state.saved = undefined
        state.authenticated = true
    })

    it("lets the URL win over the saved preference and does not rewrite it", () => {
        state.search = "view=list"
        state.saved = "card"
        const { result } = renderHook(() => useViewMode(LABEL))
        expect(result.current.currentView).toBe("list")
        expect(replace).not.toHaveBeenCalled()
    })

    it("falls back to the saved preference when the URL has no view", () => {
        state.saved = "card"
        const { result } = renderHook(() => useViewMode(LABEL))
        expect(result.current.currentView).toBe("card")
    })

    it("writes a saved preference present on mount to the URL, keeping other params", () => {
        state.search = "search=abc"
        state.saved = "card"
        renderHook(() => useViewMode(LABEL))
        expect(replace).toHaveBeenCalledTimes(1)
        expect(replace).toHaveBeenCalledWith("/inventory/products?search=abc&view=card", { scroll: false })
    })

    it("writes the preference once it arrives after mount", () => {
        const { rerender } = renderHook(() => useViewMode(LABEL))
        expect(replace).not.toHaveBeenCalled()
        state.saved = "card"
        rerender()
        expect(replace).toHaveBeenCalledTimes(1)
        expect(replace).toHaveBeenCalledWith("/inventory/products?view=card", { scroll: false })
    })

    it("writes only once even if it re-renders afterwards", () => {
        state.saved = "card"
        const { rerender } = renderHook(() => useViewMode(LABEL))
        rerender()
        rerender()
        expect(replace).toHaveBeenCalledTimes(1)
    })

    it("does not overwrite an explicit ?view= when the preference arrives later", () => {
        state.search = "view=list"
        const { rerender } = renderHook(() => useViewMode(LABEL))
        state.saved = "card"
        rerender()
        expect(replace).not.toHaveBeenCalled()
    })

    it("does not write anything while unauthenticated", () => {
        state.saved = "card"
        state.authenticated = false
        renderHook(() => useViewMode(LABEL))
        expect(replace).not.toHaveBeenCalled()
    })

    it("persists the choice and pushes the URL when the view changes", () => {
        const { result } = renderHook(() => useViewMode(LABEL))
        act(() => result.current.handleViewChange("card"))
        expect(push).toHaveBeenCalledWith("/inventory/products?view=card", { scroll: false })
        expect(saveViewMode).toHaveBeenCalledWith(LABEL, "card")
    })
})
