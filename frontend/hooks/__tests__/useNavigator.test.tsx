import { renderHook } from "@testing-library/react"
import { vi, describe, it, expect, beforeEach } from "vitest"

import { useNavigator } from "../useNavigator"

const { push, replace, openEntity, runGuarded } = vi.hoisted(() => ({
    push: vi.fn(),
    replace: vi.fn(),
    openEntity: vi.fn(),
    runGuarded: vi.fn((action: () => void) => action()),
}))

vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }) }))
vi.mock("@/components/providers/GlobalModalProvider", () => ({
    useGlobalModalActions: () => ({ openEntity, runGuarded }),
}))
vi.mock("@/lib/entity-drawers", () => ({ hasEntityDrawer: (label: string) => label === "sales.saledelivery" }))

/** ADR-0168: único punto de apertura de documentos. */
describe("useNavigator", () => {
    beforeEach(() => { push.mockReset(); replace.mockReset(); openEntity.mockReset(); runGuarded.mockClear() })

    it("open() opens the sheet as a tab on the current page", () => {
        const { result } = renderHook(() => useNavigator())
        result.current.open({ label: "sales.saledelivery", id: 9, display: "DES-9", view: "lines" })
        expect(openEntity).toHaveBeenCalledWith("sales.saledelivery", 9, undefined, undefined, { display: "DES-9", view: "lines" })
        expect(push).not.toHaveBeenCalled()
    })

    it("open() sends a type without a sheet to its background page", () => {
        const { result } = renderHook(() => useNavigator())
        result.current.open({ label: "core.backgroundjob", id: 3 })
        expect(openEntity).not.toHaveBeenCalled()
        expect(push).toHaveBeenCalledWith("/security/jobs")
    })

    it("go() navigates to the background page with ?open, through the unsaved-changes guard", () => {
        const { result } = renderHook(() => useNavigator())
        result.current.go({ label: "sales.saledelivery", id: 9 })
        expect(runGuarded).toHaveBeenCalledTimes(1)
        expect(push).toHaveBeenCalledWith("/sales/dtes/fulfillment?open=sales.saledelivery:9")
    })

    it("go() can replace the history entry (redirects)", () => {
        const { result } = renderHook(() => useNavigator())
        result.current.go({ label: "sales.saledelivery", id: 9 }, { replace: true })
        expect(replace).toHaveBeenCalledWith("/sales/dtes/fulfillment?open=sales.saledelivery:9")
        expect(push).not.toHaveBeenCalled()
    })

    it("hrefFor() returns the same link go() uses", () => {
        const { result } = renderHook(() => useNavigator())
        expect(result.current.hrefFor({ label: "sales.saledelivery", id: 9 })).toBe("/sales/dtes/fulfillment?open=sales.saledelivery:9")
    })
})
