import { render, screen } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { PayrollClientView } from "../PayrollClientView"

const m = vi.hoisted(() => ({
    scope: "query" as "query" | "all",
    open: true,
    usePayrolls: vi.fn(),
}))

vi.mock("@/components/providers", () => ({ useGlobalModals: () => ({ openEntity: vi.fn() }), EntityPanelTab: () => null }))
vi.mock("@/hooks/useCreatePanelRoute", () => ({ useCreatePanelRoute: () => ({ open: false, close: vi.fn(), tab: {} }) }))
vi.mock("@/features/treasury", () => ({ PaymentModal: () => null }))
vi.mock("../CreatePayrollDrawer", () => ({ CreatePayrollDrawer: () => null }))
vi.mock("../../hooks/usePayrolls", () => ({ usePayrolls: m.usePayrolls }))
vi.mock("../../hooks/usePayrollAnalyticsData", () => ({ usePayrollAnalyticsData: (rows: unknown[]) => ({ rows }) }))
vi.mock("../payrollAnalyticsScreen", () => ({ buildPayrollAnalyticsScreen: (data: { rows: unknown[] }) => ({ count: data.rows.length }) }))
vi.mock("@/components/entity-view", async (original) => {
    const Pass = ({ children }: { children?: ReactNode }) => <div>{children}</div>
    return {
        ...(await original<typeof import("@/components/entity-view")>()),
        Collection: { Root: Pass, Analytics: Pass, Toolbar: () => null, View: () => null },
        useCollectionViewMode: () => ({ view: "table", onViewChange: vi.fn() }),
        useCollectionAnalytics: () => ({ open: m.open, scope: m.scope, tab: "resumen", onTabChange: vi.fn(), onOpenChange: vi.fn(), onScopeChange: vi.fn() }),
        useCollectionQuery: () => ({ params: { status: "DRAFT" }, groupBy: null, search: { isFiltered: true, clearAll: vi.fn() } }),
        useEntityCollection: () => ({}),
    }
})
vi.mock("@/components/shared", async (original) => ({
    ...(await original<typeof import("@/components/shared")>()),
    AnalyticsPanelContent: ({ count }: { count: number }) => <p>Liquidaciones analizadas: {count}</p>,
    ActionConfirmModal: () => null,
}))

beforeEach(() => {
    m.scope = "query"
    m.open = true
    m.usePayrolls.mockImplementation((filters?: object) => ({ payrolls: filters ? [{ id: 1 }] : [{ id: 1 }, { id: 2 }, { id: 3 }], isLoading: false, refetch: vi.fn() }))
})

describe("PayrollClientView · alcance de la analítica", () => {
    it("mide las liquidaciones filtradas y no pide las demás", () => {
        render(<PayrollClientView />)
        expect(screen.getByText("Liquidaciones analizadas: 1")).toBeInTheDocument()
        expect(m.usePayrolls).toHaveBeenCalledWith(undefined, { enabled: false })
    })

    it("«Analizar sin filtros» mide todas", () => {
        m.scope = "all"
        render(<PayrollClientView />)
        expect(screen.getByText("Liquidaciones analizadas: 3")).toBeInTheDocument()
    })
})
