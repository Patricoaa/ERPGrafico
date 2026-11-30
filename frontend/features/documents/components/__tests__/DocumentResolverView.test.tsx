import { render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { vi, describe, it, expect, beforeEach } from "vitest"
import React from "react"

import { DocumentResolverView } from "../DocumentResolverView"

const { getMock, replaceMock, pushMock, openEntityMock } = vi.hoisted(() => ({
    getMock: vi.fn(), replaceMock: vi.fn(), pushMock: vi.fn(), openEntityMock: vi.fn(),
}))

vi.mock("@/lib/api", () => ({ default: { get: getMock } }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: replaceMock, push: pushMock }) }))
vi.mock("@/components/providers/GlobalModalProvider", () => ({
    useGlobalModalActions: () => ({ openEntity: openEntityMock, runGuarded: (action: () => void) => action() }),
}))
vi.mock("@/lib/entity-drawers", () => ({ hasEntityDrawer: (label: string) => label === "sales.saledelivery" }))

const ref = (overrides: Record<string, unknown>) => ({
    label: "sales.saledelivery", id: 9, display_id: "DES-9", title: "Despacho", icon: null,
    status: "CONFIRMED", status_display: "Confirmado", date: "2026-10-02", partner_name: "Imprenta Norte",
    url: "/d/sales.saledelivery/9", accessible: true, exists: true, ...overrides,
})

const wrap = (ui: React.ReactElement) =>
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>)

/** `/d/{label}/{id}` en transición (ADR-0168): redirige al fondo con `?open`, nunca abre la ficha sobre sí mismo. */
describe("DocumentResolverView", () => {
    beforeEach(() => { getMock.mockReset(); replaceMock.mockReset(); pushMock.mockReset(); openEntityMock.mockReset() })

    it("still follows a canonical URL the backend declares", async () => {
        getMock.mockResolvedValue({ data: ref({ label: "sales.saleorder", id: 4, url: "/sales/orders?selected=4" }) })

        wrap(<DocumentResolverView label="sales.saleorder" id={4} />)

        await waitFor(() => expect(replaceMock).toHaveBeenCalledWith("/sales/orders?selected=4"))
        expect(getMock).toHaveBeenCalledWith("/core/documents/sales.saleorder/4/")
        expect(openEntityMock).not.toHaveBeenCalled()
    })

    it("sends a resolver-only type to its background page with ?open, replacing the history entry", async () => {
        getMock.mockResolvedValue({ data: ref({}) })

        wrap(<DocumentResolverView label="sales.saledelivery" id={9} />)

        await waitFor(() => expect(replaceMock).toHaveBeenCalledWith("/sales/dtes/fulfillment?open=sales.saledelivery:9"))
        expect(replaceMock).toHaveBeenCalledTimes(1)
        expect(pushMock).not.toHaveBeenCalled()
        expect(openEntityMock).not.toHaveBeenCalled()
    })

    it("says so when the user cannot see the document", async () => {
        getMock.mockResolvedValue({ data: ref({ accessible: false }) })

        wrap(<DocumentResolverView label="sales.saledelivery" id={9} />)

        await waitFor(() => expect(screen.getByText("No tienes permiso para ver este documento")).toBeInTheDocument())
        expect(replaceMock).not.toHaveBeenCalled()
    })

    it("says so when the document no longer exists", async () => {
        getMock.mockResolvedValue({ data: ref({ exists: false }) })

        wrap(<DocumentResolverView label="sales.saledelivery" id={9} />)

        await waitFor(() => expect(screen.getByText("El documento no existe o fue eliminado.")).toBeInTheDocument())
        expect(replaceMock).not.toHaveBeenCalled()
    })

    it("shows an error state when the document cannot be resolved", async () => {
        getMock.mockRejectedValue(new Error("Documento no encontrado."))

        wrap(<DocumentResolverView label="sales.saledelivery" id={999} />)

        await waitFor(() => expect(screen.getByText("No se pudo abrir el documento")).toBeInTheDocument())
        expect(replaceMock).not.toHaveBeenCalled()
    })
})
