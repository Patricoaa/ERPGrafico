import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { RcvDocumentDetail } from "../../types"

const m = vi.hoisted(() => ({
    doc: undefined as unknown,
    isError: false,
}))

vi.mock("../../hooks/useRcvDocuments", () => ({
    useRcvDocument: () => ({ document: m.doc, isLoading: false, isError: m.isError }),
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: () => true }) }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }))
vi.mock("@/features/documents", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/documents")>(),
    DocumentRelationsTab: ({ label, id }: { label: string; id: number }) => <div>relations-tab {label} #{id}</div>,
}))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: () => null,
}))

import { RcvDocumentDrawer } from "../rcv/RcvDocumentDrawer"

const doc: RcvDocumentDetail = {
    id: 9, display_id: "RCV-9", direction: "PURCHASES", company_rut: "11111111-1", period: "202610", dte_type: 33, dte_type_label: "Factura Electrónica",
    folio: 4521, counterparty_rut: "76000000-0", counterparty_name: "Proveedor de Prueba", issue_date: "2026-10-05",
    received_at: "2026-10-06T10:00:00-03:00", acknowledged_at: null, operation_type: "", status: "Confirmada",
    acknowledgement: "Recibo otorgado por el receptor", service_indicator: null, exempt_amount: "0", net_amount: "10000",
    vat_amount: "1900", vat_recoverable: "1900", vat_non_recoverable: "0", total_amount: "11900", other_taxes_total: "0",
    reference_dte_type: null, reference_folio: "", is_missing: false,
    fiscal_match: null,
    raw: { folio: 4521 },
    first_import: { id: 3, period: "202610" }, last_import: { id: 5, period: "202611" }, missing_since_import: null,
    created_at: "2026-11-01T10:00:00-03:00", updated_at: "2026-11-01T10:00:00-03:00",
}

beforeEach(() => {
    m.doc = doc
    m.isError = false
})

describe("RcvDocumentDrawer", () => {
    it("muestra identificación, acuse y datos originales plegados", async () => {
        render(<RcvDocumentDrawer id={9} open onOpenChange={vi.fn()} />)
        expect(screen.getByText("33 · Factura Electrónica")).toBeInTheDocument()
        expect(screen.getByText("Recibo otorgado por el receptor")).toBeInTheDocument()
        expect(screen.queryByText(/"folio": 4521/)).not.toBeInTheDocument()
        await userEvent.click(screen.getByRole("button", { name: /Mostrar/ }))
        expect(screen.getByText(/"folio": 4521/)).toBeInTheDocument()
    })

    it("no serializa los datos originales mientras están plegados", async () => {
        const stringify = vi.spyOn(JSON, "stringify")
        try {
            render(<RcvDocumentDrawer id={9} open onOpenChange={vi.fn()} />)
            expect(stringify.mock.calls.some(([value]) => value === doc.raw)).toBe(false)
            await userEvent.click(screen.getByRole("button", { name: /Mostrar/ }))
            expect(stringify.mock.calls.some(([value]) => value === doc.raw)).toBe(true)
        } finally {
            stringify.mockRestore()
        }
    })

    it("muestra el período de la ficha con nombre de mes", () => {
        render(<RcvDocumentDrawer id={9} open onOpenChange={vi.fn()} />)
        expect(screen.getByText("Octubre 2026")).toBeInTheDocument()
    })

    it("se nombra por su código y ofrece la pestaña Relaciones", () => {
        render(<RcvDocumentDrawer id={9} open onOpenChange={vi.fn()} />)
        expect(screen.getByText("RCV-9")).toBeInTheDocument()
        expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Detalle", "Relaciones"])
    })

    it("avisa si el documento no vino en la última importación", () => {
        m.doc = { ...doc, is_missing: true, missing_since_import: { id: 7, period: "202611" } }
        render(<RcvDocumentDrawer id={9} open onOpenChange={vi.fn()} />)
        expect(screen.getByText("No vino en la última importación")).toBeInTheDocument()
    })

    it("si la carga falla muestra el error", () => {
        m.doc = undefined
        m.isError = true
        render(<RcvDocumentDrawer id={9} open onOpenChange={vi.fn()} />)
        expect(screen.getByText(/No se pudo cargar/)).toBeInTheDocument()
    })

    describe("Cuadre", () => {
        it("muestra el estado del grupo sin botón: la ficha del cuadre se abre desde Relaciones", () => {
            m.doc = { ...doc, fiscal_match: { id: 21, status: "MISSING_ERP", status_display: "Falta en el ERP" } }
            render(<RcvDocumentDrawer id={9} open onOpenChange={vi.fn()} />)
            expect(screen.getByText("Falta en el ERP")).toBeInTheDocument()
            expect(screen.queryByRole("button", { name: "Ver cuadre" })).not.toBeInTheDocument()
        })

        it("sin grupo muestra «Sin evaluar»", () => {
            render(<RcvDocumentDrawer id={9} open onOpenChange={vi.fn()} />)
            expect(screen.getByText("Sin evaluar")).toBeInTheDocument()
        })

        it("la vinculación y el registro en el ERP viven en la ficha del grupo, no aquí", () => {
            m.doc = { ...doc, fiscal_match: { id: 21, status: "MISSING_ERP", status_display: "Falta en el ERP" } }
            render(<RcvDocumentDrawer id={9} open onOpenChange={vi.fn()} />)
            expect(screen.queryByRole("button", { name: "Vincular" })).not.toBeInTheDocument()
            expect(screen.queryByText("Registrar en el ERP")).not.toBeInTheDocument()
            expect(screen.queryByText("Venta TUU")).not.toBeInTheDocument()
        })
    })
})
