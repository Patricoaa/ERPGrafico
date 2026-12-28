import { render as rtlRender, screen, within } from "@testing-library/react"
import { NuqsTestingAdapter } from "nuqs/adapters/testing"
import userEvent from "@testing-library/user-event"
import React from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { FiscalMatchCounts, FiscalMatchFilters, FiscalMatchListItem } from "../../types/fiscalMatch"

const m = vi.hoisted(() => ({
    filters: {} as Record<string, string>,
    filterOptions: undefined as Record<string, { label: string; value: string }[]> | undefined,
    groups: [] as unknown[],
    listLoading: false,
    listError: false,
    listRefetch: vi.fn(),
    listCalls: [] as [unknown, number][],
    counts: undefined as unknown,
    countsLoading: false,
    countsError: false,
    countsRefetch: vi.fn(),
    push: vi.fn(),
    replace: vi.fn(),
    query: "status=attention",
    view: "list",
}))

vi.mock("@/components/entity-view", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/components/entity-view")>()
    return {
        ...actual,
        useCollectionQuery: (...args: Parameters<typeof actual.useCollectionQuery>) => {
            m.filterOptions = args[1]?.filterOptions
            return actual.useCollectionQuery(...args)
        },
    }
})
vi.mock("@/hooks/useViewMode", () => ({ useViewMode: () => ({ currentView: m.view, handleViewChange: vi.fn() }) }))
vi.mock("../../hooks/useFiscalMatches", () => ({
    useFiscalMatches: (filters: FiscalMatchFilters, page: number) => {
        m.listCalls.push([filters, page])
        return {
            page: m.listLoading ? undefined : { count: m.groups.length, results: m.groups },
            groups: m.groups,
            totalCount: m.groups.length,
            isLoading: m.listLoading,
            isError: m.listError,
            error: m.listError ? new Error("falló") : null,
            isRefetching: false,
            refetch: m.listRefetch,
        }
    },
    useFiscalMatchCounts: () => ({ counts: m.counts, isLoading: m.countsLoading, isError: m.countsError, refetch: m.countsRefetch }),
}))
vi.mock("next/navigation", () => ({
    useSearchParams: () => new URLSearchParams(m.query),
    useRouter: () => ({ push: m.push, replace: m.replace }),
    usePathname: () => "/accounting/rcv/cuadre",
}))
vi.mock("@/components/providers", () => ({
    EntityPanelTab: ({ label, open, children }: { label: string; open: boolean; children: (open: boolean) => React.ReactNode }) => (
        <div data-testid={`panel-tab-${label}`}>{children(open)}</div>
    ),
}))
vi.mock("../FiscalMatchDrawer", () => ({
    FiscalMatchDrawer: ({ id, open, onGroupChange }: { id: number | null; open: boolean; onGroupChange?: (id: number) => void }) =>
        open ? <button type="button" onClick={() => onGroupChange?.(42)}>{`ficha del grupo #${id}`}</button> : null,
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: () => true, hasPermission: () => true }) }))

import { FiscalMatchClientView } from "../FiscalMatchClientView"

const base: FiscalMatchListItem = {
    id: 1,
    direction: "sale",
    status: "MATCHED",
    status_display: "Cuadrado",
    erp_state: "MATCHED",
    tuu_state: "MATCHED",
    rcv_state: "MATCHED",
    dte_type: 39,
    issue_date: "2026-11-10",
    erp_amount: "12500.00",
    tuu_amount: "12500.00",
    rcv_amount: "12500.00",
    invoice: { id: 77, display_id: "BOL-88213" },
    terminal_sales: [{ id: 5, transaction_at: "2026-11-10T14:02:00-03:00", sale_amount: "12500.00" }],
    rcv_documents: [{ id: 9, folio: "88213" }],
    notice: "",
    closed_period_alert: false,
    issue_error: "",
}

const orphan: FiscalMatchListItem = {
    ...base,
    id: 2,
    status: "MISSING_ERP",
    status_display: "Falta en el ERP",
    erp_state: "MISSING",
    erp_amount: null,
    invoice: null,
    tuu_amount: "7000.00",
    terminal_sales: [{ id: 6, transaction_at: "2026-11-10T15:00:00-03:00", sale_amount: "7000.00" }],
    rcv_documents: [{ id: 10, folio: "88290" }],
}

const counts: FiscalMatchCounts = {
    by_status: { MATCHED: 1204, PENDING: 37, DIFF: 5, AMBIGUOUS: 2, MISSING_ERP: 0, MISSING_EXTERNAL: 0, EXCLUDED: 0 },
    last_run_at: new Date(Date.now() - 4 * 60_000).toISOString(),
    start_date: "2026-10-01",
}

beforeEach(() => {
    m.filters = {}
    m.view = "list"
    m.query = "status=attention"
    m.replace.mockReset()
    m.filterOptions = undefined
    m.groups = [base, orphan]
    m.listLoading = false
    m.listError = false
    m.listRefetch.mockReset()
    m.listCalls = []
    m.counts = counts
    m.countsLoading = false
    m.countsError = false
    m.countsRefetch.mockReset()
    m.push.mockReset()
})

/** La barra de comandos lee los filtros de la URL (nuqs): `m.filters` hace de URL. */
const render = (ui: React.ReactElement) =>
    rtlRender(ui, { wrapper: ({ children }) => <NuqsTestingAdapter searchParams={new URLSearchParams(m.filters)}>{children}</NuqsTestingAdapter> })

describe("FiscalMatchClientView", () => {
    it("muestra los conteos dentro del buscador y abre en necesita atención", () => {
        render(<FiscalMatchClientView />)

        expect(m.listCalls.at(-1)).toEqual([{ direction: "sale", status: ["attention"] }, 1])
        expect(m.filterOptions?.status).toEqual(expect.arrayContaining([
            { label: "Necesita atención (44)", value: "attention" },
            { label: "Cuadrado (1.204)", value: "MATCHED" },
            { label: "Con advertencias (5)", value: "DIFF" },
            { label: "Todos (1.248)", value: "all" },
        ]))
        expect(screen.getByText(/Última revisión: hace 4 minutos/)).toBeInTheDocument()
        expect(screen.queryByRole("group", { name: "Filtros rápidos por estado" })).toBeNull()
        expect(screen.queryByRole("group", { name: "Dirección" })).toBeNull()
    })

    it("applies the URL filters", () => {
        m.filters = { direction: "purchase", status: "DIFF", dte_type: "33", search: "1532" }
        render(<FiscalMatchClientView />)

        expect(m.listCalls.at(-1)).toEqual([{ direction: "purchase", status: ["DIFF"], dte_type: 33, search: "1532" }, 1])
    })

    it("direction=all omite el filtro de dirección", () => {
        m.filters = { direction: "all" }
        render(<FiscalMatchClientView />)

        expect(m.listCalls.at(-1)).toEqual([{ status: ["attention"] }, 1])
    })

    it("usa todo el alto disponible y no muestra las secciones retiradas", () => {
        const { container } = render(<FiscalMatchClientView />)

        expect(container.firstChild).toHaveClass("flex", "flex-1", "min-h-0", "flex-col")
        expect(screen.queryByRole("heading", { name: "Boletas pendientes de folio" })).toBeNull()
        expect(screen.queryByRole("heading", { name: "Resumen mensual de boletas y comprobantes" })).toBeNull()
        expect(screen.getByRole("table", { name: "Cuadre" })).toBeInTheDocument()
    })

    it("status=all lists every group", () => {
        m.filters = { status: "all" }
        render(<FiscalMatchClientView />)
        expect(m.listCalls.at(-1)).toEqual([{ direction: "sale" }, 1])
    })

    const headers = () => within(screen.getByRole("table", { name: "Cuadre" })).getAllByRole("columnheader").map((h) => h.textContent)

    it("muestra documento, motivo y montos en columnas, y abre el grupo", async () => {
        render(<FiscalMatchClientView />)
        const table = screen.getByRole("table", { name: "Cuadre" })
        expect(headers()).toEqual(["Documento", "Tipo", "Fecha", "Qué revisar", "ERP", "TUU", "SII"])
        const [, first, second] = within(table).getAllByRole("row")
        expect(within(first).getByText("Cuadrado")).toBeInTheDocument()
        expect(within(first).getAllByText(/12\.500/)).toHaveLength(3)
        expect(within(second).getByRole("button", { name: /Folio 88290/ })).toBeInTheDocument()
        expect(within(second).getByText("Falta en el ERP")).toBeInTheDocument()
        expect(within(second).getByText("Falta")).toBeInTheDocument()

        await userEvent.click(within(first).getByRole("button", { name: /BOL-88213/ }))
        // La ficha del grupo es un panel de la página: no toca la URL (ADR-0168).
        expect(m.push).not.toHaveBeenCalled()
        expect(screen.getByTestId("panel-tab-tax.fiscalmatch")).toHaveTextContent("ficha del grupo #1")
    })

    it("en compras no muestra TUU", () => {
        m.filters = { direction: "purchase" }
        render(<FiscalMatchClientView />)
        expect(headers()).toEqual(["Documento", "Tipo", "Fecha", "Qué revisar", "ERP", "SII"])
    })

    it("con ventas y compras juntas el tipo dice la dirección", () => {
        m.filters = { direction: "all" }
        m.groups = [base, { ...base, id: 3, direction: "purchase", dte_type: 33 }]
        render(<FiscalMatchClientView />)
        expect(screen.getByText("Boleta · Venta")).toBeInTheDocument()
        expect(screen.getByText("Factura · Compra")).toBeInTheDocument()
    })

    it("las tarjetas muestran el motivo y los montos, con el riel del color del estado", () => {
        m.view = "card"
        render(<FiscalMatchClientView />)
        const [first, second] = within(screen.getByRole("list", { name: "Cuadre" })).getAllByRole("listitem")
        expect(within(first).getByRole("button", { name: "BOL-88213" })).toBeInTheDocument()
        expect(within(first).getByText(/^Boleta · /)).toBeInTheDocument()
        expect(first.querySelector(".bg-success\\/10")).not.toBeNull()
        expect(within(second).getByText("Falta en el ERP")).toBeInTheDocument()
        for (const label of ["ERP", "TUU", "SII"]) expect(within(second).getByText(label)).toBeInTheDocument()
        expect(second.querySelector("[aria-hidden].bg-destructive\\/10")).not.toBeNull()
    })

    it("una URL limpia recibe los filtros por defecto (chips y «Limpiar» visibles)", () => {
        m.query = ""
        render(<FiscalMatchClientView />)
        expect(m.replace).toHaveBeenCalledTimes(1)
        expect(m.replace).toHaveBeenCalledWith("/accounting/rcv/cuadre?direction=sale&status=attention", { scroll: false })
    })

    it("conserva los parámetros presentes al completar los por defecto", () => {
        m.query = "type=39&status=all"
        render(<FiscalMatchClientView />)
        expect(m.replace).toHaveBeenCalledWith("/accounting/rcv/cuadre?type=39&status=all&direction=sale", { scroll: false })
    })

    it("no reescribe la URL cuando ya trae dirección y estado", () => {
        m.query = "direction=all&status=attention"
        const { rerender } = render(<FiscalMatchClientView />)
        rerender(<FiscalMatchClientView />)
        expect(m.replace).not.toHaveBeenCalled()
    })

    it("has no recalculate buttons or summary selectors", () => {
        render(<FiscalMatchClientView />)
        expect(screen.queryByRole("button", { name: /recalcular/i })).toBeNull()
        expect(screen.queryByRole("group", { name: "Año" })).toBeNull()
        expect(screen.queryByRole("group", { name: "Mes" })).toBeNull()
    })

    it("la ficha que sigue a otro grupo pasa a mostrar el nuevo, sin URL", async () => {
        m.query = "direction=sale&status=attention"
        render(<FiscalMatchClientView />)
        const table = screen.getByRole("table", { name: "Cuadre" })
        await userEvent.click(within(table).getByRole("button", { name: /BOL-88213/ }))
        await userEvent.click(screen.getByRole("button", { name: "ficha del grupo #1" }))
        expect(screen.getByRole("button", { name: "ficha del grupo #42" })).toBeInTheDocument()
        expect(m.replace).not.toHaveBeenCalled()
    })

    it("start date banner", () => {
        m.counts = { ...counts, start_date: null }
        const { unmount } = render(<FiscalMatchClientView />)
        expect(screen.getByText("Configure la fecha de inicio del cuadre")).toBeInTheDocument()
        expect(screen.getByRole("link", { name: "Ir a la configuración" })).toHaveAttribute("href", "/accounting/rcv/cuadre?modal=settings&tab=cuadre")
        unmount()

        m.counts = counts
        render(<FiscalMatchClientView />)
        expect(screen.queryByText("Configure la fecha de inicio del cuadre")).toBeNull()
    })

    describe("loading/empty/error states", () => {
        it("loading", () => {
            m.groups = []
            m.listLoading = true
            m.counts = undefined
            m.countsLoading = true
            render(<FiscalMatchClientView />)
            expect(screen.getByRole("table", { name: "Cuadre" })).toHaveAttribute("aria-busy", "true")
            expect(screen.getByLabelText("Cargando conteos del cuadre")).toBeInTheDocument()
        })

        it("empty", () => {
            m.groups = []
            render(<FiscalMatchClientView />)
            expect(screen.getByText("Nada necesita atención")).toBeInTheDocument()
        })

        it("error", async () => {
            m.groups = []
            m.listError = true
            m.counts = undefined
            m.countsError = true
            render(<FiscalMatchClientView />)
            expect(screen.getByText("No se pudieron cargar los conteos del cuadre")).toBeInTheDocument()
            const retry = screen.getAllByRole("button", { name: "Reintentar" })
            expect(retry.length).toBeGreaterThanOrEqual(2)
            await userEvent.click(retry[0])
            expect(m.listRefetch).toHaveBeenCalled()
            await userEvent.click(retry[retry.length - 1])
            expect(m.countsRefetch).toHaveBeenCalled()
        })
    })
})
