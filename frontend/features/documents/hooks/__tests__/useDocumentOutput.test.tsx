import { act, renderHook, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import React from "react"
import { toast } from "sonner"

import { showApiError } from "@/lib/errors"

import { useDocumentDownload, useDocumentOutput, type DocumentOutputRef } from "../useDocumentOutput"

const getPdf = vi.fn<(...args: unknown[]) => Promise<unknown>>()
vi.mock("../../api/documentsApi", () => ({ documentsApi: { getPdf: (...args: unknown[]) => getPdf(...args) } }))
vi.mock("@/lib/errors", () => ({ showApiError: vi.fn() }))
vi.mock("sonner", () => ({ toast: { loading: vi.fn(() => "pdf-notice"), dismiss: vi.fn() } }))

function wrapper({ children }: { children: React.ReactNode }) {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

/** ADR-0169 §7: un solo pedido de PDF por documento, reutilizado por impresión y descarga. */
describe("useDocumentOutput", () => {
    beforeEach(() => {
        vi.mocked(toast.loading).mockClear()
        vi.mocked(toast.dismiss).mockClear()
        getPdf.mockReset().mockResolvedValue({ blob: new Blob(["%PDF"]), filename: "OV-000482.pdf" })
        URL.createObjectURL = vi.fn(() => "blob:ov")
        URL.revokeObjectURL = vi.fn()
    })

    it("fetches the PDF once and reuses it between download and print", async () => {
        const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
        const { result, unmount } = renderHook(() => useDocumentOutput({ label: "sales.saleorder", id: 482 }), { wrapper })

        act(() => result.current.download())
        await waitFor(() => expect(click).toHaveBeenCalledTimes(1))
        act(() => result.current.print())
        await waitFor(() => expect(document.querySelector('iframe[src="blob:ov"]')).not.toBeNull())

        expect(getPdf).toHaveBeenCalledTimes(1)
        expect(getPdf).toHaveBeenCalledWith("sales.saleorder", 482, undefined)
        expect(toast.loading).toHaveBeenCalledTimes(1)
        unmount()
    })

    it("shows a notice while the PDF is generated and closes it when ready", async () => {
        vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
        let resolve: (file: unknown) => void = () => {}
        getPdf.mockReturnValue(new Promise((done) => { resolve = done }))
        const { result } = renderHook(() => useDocumentOutput({ label: "sales.saleorder", id: 482 }), { wrapper })

        act(() => result.current.download())
        expect(toast.loading).toHaveBeenCalledWith("Generando PDF…")
        expect(toast.dismiss).not.toHaveBeenCalled()

        await act(async () => resolve({ blob: new Blob(["%PDF"]), filename: "OV-000482.pdf" }))
        await waitFor(() => expect(toast.dismiss).toHaveBeenCalledWith("pdf-notice"))
    })

    it("closes the notice and reports the error when the PDF fails", async () => {
        getPdf.mockRejectedValue(new Error("500"))
        const { result } = renderHook(() => useDocumentOutput({ label: "sales.saleorder", id: 482 }), { wrapper })

        act(() => result.current.print())
        await waitFor(() => expect(toast.dismiss).toHaveBeenCalledWith("pdf-notice"))
        expect(showApiError).toHaveBeenCalledWith(expect.any(Error), "No se pudo generar el PDF")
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
