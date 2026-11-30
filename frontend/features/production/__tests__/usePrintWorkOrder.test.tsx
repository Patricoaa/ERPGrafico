import { act, renderHook, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const h = vi.hoisted(() => ({
    calls: [] as number[],
    impl: (async () => new Blob(["%PDF-"], { type: "application/pdf" })) as (id: number) => Promise<Blob>,
    apiErrors: [] as Array<[unknown, string | undefined]>,
}))
vi.mock("../api/productionApi", () => ({
    productionApi: {
        printWorkOrderPdf: (id: number) => {
            h.calls.push(id)
            return h.impl(id)
        },
    },
}))
vi.mock("@/lib/errors", () => ({
    showApiError: (err: unknown, msg?: string) => {
        h.apiErrors.push([err, msg])
    },
}))

import { usePrintWorkOrder } from "../hooks/usePrintWorkOrder"

const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>{children}</QueryClientProvider>
)

describe("usePrintWorkOrder", () => {
    const openSpy = vi.fn()
    beforeEach(() => {
        h.calls = []
        h.apiErrors = []
        h.impl = async () => new Blob(["%PDF-"], { type: "application/pdf" })
        openSpy.mockReset()
        vi.stubGlobal("open", openSpy)
        URL.createObjectURL = vi.fn(() => "blob:ot-5")
        URL.revokeObjectURL = vi.fn()
    })
    afterEach(() => vi.unstubAllGlobals())

    it("pide el PDF de la OT y lo abre en una pestaña nueva", async () => {
        const { result } = renderHook(() => usePrintWorkOrder(), { wrapper })
        act(() => result.current.printWorkOrder(5))
        await waitFor(() => expect(openSpy).toHaveBeenCalledWith("blob:ot-5", "_blank"))
        expect(h.calls).toEqual([5])
    })

    it("muestra el error si el PDF falla", async () => {
        h.impl = async () => {
            throw new Error("500")
        }
        const { result } = renderHook(() => usePrintWorkOrder(), { wrapper })
        act(() => result.current.printWorkOrder(5))
        await waitFor(() => expect(h.apiErrors).toHaveLength(1))
        expect(h.apiErrors[0][1]).toBe("Error al generar PDF")
        expect(openSpy).not.toHaveBeenCalled()
    })
})
