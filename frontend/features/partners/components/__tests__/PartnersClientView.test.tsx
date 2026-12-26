import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { PartnersClientView } from "../PartnersClientView"

const m = vi.hoisted(() => ({
    partners: [] as Array<{ id: number; name: string }>,
    run: vi.fn(),
    openEntity: vi.fn(),
    rootProps: {} as Record<string, unknown>,
    search: "",
    useOnOpen: vi.fn(),
}))

vi.mock("next/navigation", () => ({
    usePathname: () => "/finances/partners/composition",
    useRouter: () => ({ replace: vi.fn() }),
    useSearchParams: () => new URLSearchParams(m.search),
}))
vi.mock("@/components/providers", () => ({
    useGlobalModals: () => ({ openEntity: m.openEntity }),
}))
vi.mock("@/features/contacts", () => ({
    usePartners: () => ({ partners: m.partners, isLoading: false, isFetching: false, refetch: vi.fn(), error: null }),
    netEquityPercentages: () => ({}),
}))
vi.mock("../../hooks", () => ({ useOnOpen: m.useOnOpen }))
vi.mock("../../hooks/usePartnerAnalyticsData", () => ({ usePartnerAnalyticsData: () => ({}) }))
vi.mock("../../hooks/usePartnerEvolutionData", () => ({ usePartnerEvolutionData: () => ({}) }))
vi.mock("../partnerAnalyticsScreen", () => ({ buildPartnerAnalyticsScreen: () => ({}) }))
vi.mock("../../entity-view/partner.entity", () => ({ partnerEntity: {}, partnerViews: { table: {}, card: {} } }))
vi.mock("../PartnerActionModal", () => ({ usePartnerActions: () => ({ run: m.run, host: null }) }))
vi.mock("@/components/shared", () => ({
    AnalyticsPanelContent: () => null,
    ToolbarCreateButton: ({ label, variant, onClick }: { label: string; variant?: string; onClick?: () => void }) => <button data-variant={variant} onClick={onClick}>{label}</button>,
}))
vi.mock("@/components/entity-view", () => {
    const Root = ({ children, onOpen, ...rest }: { children: ReactNode; onOpen: (p: { id: number }) => void } & Record<string, unknown>) => {
        m.rootProps = { ...rest, onOpen }
        return <div>{children}</div>
    }
    const Toolbar = ({ action, children }: { action?: ReactNode; children?: ReactNode }) => (
        <div role="toolbar">
            {children}
            {action}
        </div>
    )
    const View = ({ emptyAction }: { emptyAction?: ReactNode }) => (
        <div>
            {m.partners.map(p => (
                <button key={p.id} onClick={() => (m.rootProps.onOpen as (p: { id: number }) => void)(p)}>{p.name}</button>
            ))}
            {m.partners.length === 0 && <div data-testid="empty">{emptyAction}</div>}
        </div>
    )
    return {
        Collection: Object.assign(Root, { Root, Toolbar, View, Analytics: () => null }),
        useCollectionViewMode: () => ({ view: "table", onViewChange: vi.fn() }),
        useCollectionAnalytics: (tab: string) => ({ open: false, onOpenChange: vi.fn(), tab, onTabChange: vi.fn() }),
        useEntityCollection: () => ({}),
        useCollectionQuery: () => ({ params: {}, sorting: undefined, search: { filterFn: (rows: unknown[]) => rows, isFiltered: false, clearAll: vi.fn() } }),
    }
})

const createAction = <button>Añadir Socio</button>

beforeEach(() => {
    m.run.mockClear()
    m.openEntity.mockClear()
    m.rootProps = {}
    m.search = ""
    m.useOnOpen.mockReset()
    m.partners = [{ id: 7, name: "Ana Socia" }]
})

describe("PartnersClientView", () => {
    it("abre «Añadir Socio» con ?modal=new y el contacto de la URL (ADR-0247: se lee en el cliente)", () => {
        m.search = "modal=new&contact=9"
        m.useOnOpen.mockImplementationOnce((open: boolean, onOpen: () => void) => { if (open) onOpen() })
        render(<PartnersClientView createAction={createAction} />)
        expect(m.run).toHaveBeenCalledWith({ type: "add-partner", contactId: 9 })
    })

    it("con socios la barra tiene Añadir y Transferencia, sin Suscripción ni Aporte", async () => {
        render(<PartnersClientView createAction={createAction} />)
        expect(screen.getByRole("button", { name: "Añadir Socio" })).toBeInTheDocument()
        const transfer = screen.getByRole("button", { name: "Transferencia" })
        expect(transfer).toHaveAttribute("data-variant", "outline")
        await userEvent.click(transfer)
        expect(m.run).toHaveBeenCalledWith({ type: "transfer" })
        expect(screen.queryByText(/Nueva Suscripción/)).toBeNull()
        expect(screen.queryByText(/Registrar Aporte/)).toBeNull()
    })

    it("clic en una fila abre la ficha y no hay menú de acciones por fila", async () => {
        render(<PartnersClientView createAction={createAction} />)
        await userEvent.click(screen.getByRole("button", { name: "Ana Socia" }))
        expect(m.openEntity).toHaveBeenCalledWith("contacts.partner", 7, { id: 7, name: "Ana Socia" })
        expect(m.rootProps.actions).toBeUndefined()
    })

    it("sin socios hay un único botón de añadir y no hay Transferencia", () => {
        m.partners = []
        render(<PartnersClientView createAction={createAction} />)
        expect(screen.getAllByRole("button", { name: /Añadir/i })).toHaveLength(1)
        expect(screen.queryByRole("button", { name: /Transferencia/ })).toBeNull()
    })
})
