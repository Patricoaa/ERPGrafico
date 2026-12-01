import { act, renderHook, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import React from "react"

import { useDocumentDownload, useDocumentOutput, type DocumentOutputRef } from "../useDocumentOutput"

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
        expect(getPdf).toHaveBeenCalledWith("sales.saleorder", 482, undefined)
    })

    it("sends the document params and fetches again when they change (libro mayor)", async () => {
        vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
        const november = { label: "accounting.account", id: 7, params: { start_date: "2026-11-01", end_date: "2026-11-30" } }
        const { result, rerender } = renderHook(({ target }: { target: DocumentOutputRef }) => useDocumentOutput(target), {
            wrapper, initialProps: { target: november },
        })

        act(() => result.current.download())
        await waitFor(() => expect(getPdf).toHaveBeenCalledWith("accounting.account", 7, november.params))

        const december = { ...november, params: { start_date: "2026-12-01", end_date: "2026-12-31" } }
        rerender({ target: december })
        act(() => result.current.download())
        await waitFor(() => expect(getPdf).toHaveBeenCalledWith("accounting.account", 7, december.params))
        expect(getPdf).toHaveBeenCalledTimes(2)
    })

    it("downloads directly from a list action and frees the blob", async () => {
        const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
        const { result } = renderHook(() => useDocumentDownload())

        await act(() => result.current({ label: "treasury.possession", id: 4 }))

        expect(getPdf).toHaveBeenCalledWith("treasury.possession", 4, undefined)
        expect(click).toHaveBeenCalled()
        expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:ov")
    })

    it("does nothing without a document", () => {
        const { result } = renderHook(() => useDocumentOutput(null), { wrapper })

        act(() => result.current.download())
        expect(getPdf).not.toHaveBeenCalled()
    })
})
