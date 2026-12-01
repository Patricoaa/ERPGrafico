import { act, renderHook, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import React from "react"

import { useDocumentOutput } from "../useDocumentOutput"

const getPdf = vi.fn<(...args: unknown[]) => Promise<unknown>>()
vi.mock("../../api/documentsApi", () => ({ documentsApi: { getPdf: (...args: unknown[]) => getPdf(...args) } }))
vi.mock("@/lib/errors", () => ({ showApiError: vi.fn() }))

function wrapper({ children }: { children: React.ReactNode }) {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

/** ADR-0169 §7: un solo pedido de PDF por documento, reutilizado por vista previa y descarga. */
describe("useDocumentOutput", () => {
    beforeEach(() => {
        getPdf.mockReset().mockResolvedValue({ blob: new Blob(["%PDF"]), filename: "OV-000482.pdf" })
        URL.createObjectURL = vi.fn(() => "blob:ov")
        URL.revokeObjectURL = vi.fn()
    })

    it("opens the preview with the fetched PDF and reuses it for download", async () => {
        const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
        const { result } = renderHook(() => useDocumentOutput({ label: "sales.saleorder", id: 482 }), { wrapper })

        act(() => result.current.preview())
        expect(result.current.previewState.open).toBe(true)
        await waitFor(() => expect(result.current.previewState.url).toBe("blob:ov"))
        expect(result.current.previewState.filename).toBe("OV-000482.pdf")

        act(() => result.current.download())
        await waitFor(() => expect(click).toHaveBeenCalled())
        expect(getPdf).toHaveBeenCalledTimes(1)
        expect(getPdf).toHaveBeenCalledWith("sales.saleorder", 482)
    })

    it("does nothing without a document", () => {
        const { result } = renderHook(() => useDocumentOutput(null), { wrapper })

        act(() => result.current.download())
        expect(getPdf).not.toHaveBeenCalled()
    })
})
