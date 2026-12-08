import { describe, expect, it, vi } from "vitest"
import { renderHook } from "@testing-library/react"

const state = vi.hoisted(() => ({
    buildEnabled: true,
    debugTools: false,
    user: null as { is_superuser: boolean } | null,
}))

vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ debugTools: state.debugTools }) }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: state.user }) }))
vi.mock("@/lib/debug-tools", () => ({
    get DEBUG_TOOLS_BUILD_ENABLED() {
        return state.buildEnabled
    },
}))

import { useDebugToolsAccess, visibleSettingsTabs } from "../useDebugToolsAccess"

describe("useDebugToolsAccess", () => {
    it("permite solo con build, debug_tools y superusuario", () => {
        state.buildEnabled = true
        state.debugTools = true
        state.user = { is_superuser: true }
        expect(renderHook(() => useDebugToolsAccess()).result.current).toBe(true)
    })

    it("niega si el build no incluye las herramientas", () => {
        state.buildEnabled = false
        state.debugTools = true
        state.user = { is_superuser: true }
        expect(renderHook(() => useDebugToolsAccess()).result.current).toBe(false)
    })

    it("niega sin debug_tools", () => {
        state.buildEnabled = true
        state.debugTools = false
        state.user = { is_superuser: true }
        expect(renderHook(() => useDebugToolsAccess()).result.current).toBe(false)
    })

    it("niega a un usuario que no es superusuario", () => {
        state.buildEnabled = true
        state.debugTools = true
        state.user = { is_superuser: false }
        expect(renderHook(() => useDebugToolsAccess()).result.current).toBe(false)
    })
})

describe("visibleSettingsTabs", () => {
    const tabs = [{ value: "jobs" }, { value: "debug" }]
    it("oculta la pestaña Depuración sin acceso", () => {
        expect(visibleSettingsTabs(tabs, false).map((t) => t.value)).toEqual(["jobs"])
    })
    it("la muestra con acceso", () => {
        expect(visibleSettingsTabs(tabs, true).map((t) => t.value)).toEqual(["jobs", "debug"])
    })
})
