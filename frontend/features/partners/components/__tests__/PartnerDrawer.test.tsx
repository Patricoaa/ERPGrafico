import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Partner } from "@/features/contacts"
import { PartnerDrawer } from "../PartnerDrawer"
import { demoteBlockedReason } from "../partnerActions"

const m = vi.hoisted(() => ({
    partners: [] as unknown[],
    run: vi.fn(),
    overview: undefined as unknown,
    overviewCalls: [] as (number | null)[],
    can: vi.fn<(permission: string) => boolean>(() => true),
}))

vi.mock("@/features/contacts", () => ({
    usePartners: () => ({ partners: m.partners, isLoading: false }),
    netEquityPercentages: () => ({}),
}))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: () => null,
}))
vi.mock("@/features/documents", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/documents")>(),
    DocumentRelationsTab: ({ label, id }: { label: string; id: number }) => <div>relations-tab {label} #{id}</div>,
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: m.can }) }))
vi.mock("../../hooks", () => ({
    useProfitDistributions: () => ({ distributions: [], isLoading: false, error: null, refetch: vi.fn() }),
    usePartnerOverview: (id: number | null) => (m.overviewCalls.push(id), { data: m.overview, isLoading: false, isError: false, refetch: vi.fn() }),
}))
vi.mock("../PartnerActionModal", () => ({
    usePartnerActions: () => ({ run: m.run, host: null }),
}))
vi.mock("../PartnerDistributionsPanel", () => ({ PartnerDistributionsPanel: () => <div>distributions-panel</div> }))
vi.mock("../PartnerCapitalPanel", () => ({ PartnerCapitalPanel: () => <div>capital-panel</div> }))
vi.mock("../PartnerCapitalMovementsPanel", () => ({ PartnerCapitalMovementsPanel: () => <div>movements-panel</div> }))
vi.mock("../PartnerSummaryPanel", () => ({
    PartnerSummaryPanel: ({ onGoToTab }: { onGoToTab: (t: "capital") => void }): ReactNode => (
        <button onClick={() => onGoToTab("capital")}>Ver capital</button>
    ),
}))

const partner: Partner = {
    id: 7, name: "Ana Socia", tax_id: "1-9", partner_equity_percentage: "50",
    partner_total_contributions: "0", partner_total_paid_in: "0", partner_pending_capital: "0",
    partner_excess_capital: "0", partner_provisional_withdrawals_balance: "0",
    partner_earnings_balance: "0", partner_dividends_payable_balance: "0", partner_net_equity: "0",
}

const renderDrawer = (id = 7) => render(<PartnerDrawer id={id} open onOpenChange={vi.fn()} />)

beforeEach(() => {
    m.run.mockClear()
    m.can.mockReset(); m.can.mockReturnValue(true)
    m.partners = [partner]
    m.overview = undefined
    m.overviewCalls = []
})

describe("PartnerDrawer", () => {
    it("muestra las 5 pestañas en orden", () => {
        renderDrawer()
        const names = screen.getAllByRole("tab").map(t => t.textContent)
        expect(names).toEqual(["Resumen", "Capital", "Movimientos de capital", "Distribución de utilidades", "Relaciones"])
    })

    it("Relaciones muestra los relacionados del socio (contacts.partner)", async () => {
        renderDrawer()
        await userEvent.click(screen.getByRole("tab", { name: "Relaciones" }))
        expect(await screen.findByText("relations-tab contacts.partner #7")).toBeInTheDocument()
    })

    it("el Resumen cambia de pestaña con onGoToTab", async () => {
        renderDrawer()
        await userEvent.click(screen.getByRole("button", { name: "Ver capital" }))
        expect(await screen.findByText("capital-panel")).toBeInTheDocument()
    })

    it("el menú del header reúne todas las acciones y ejecuta la baja si no hay bloqueo", async () => {
        renderDrawer()
        await userEvent.click(screen.getByRole("button", { name: "Acciones" }))
        const items = screen.getAllByRole("menuitem")
        expect(items.map(i => i.textContent)).toEqual([
            "Suscribir / reducir capital", "Registrar aporte", "Transferir capital", "Registrar retiro", "Dar de baja",
        ])
        await userEvent.click(items[items.length - 1])
        expect(m.run).toHaveBeenCalledWith({ type: "demote", partnerId: 7 })
    })

    it("con saldos pendientes la baja está deshabilitada y muestra el motivo", async () => {
        const blocked = { ...partner, partner_total_contributions: "100" }
        m.partners = [blocked]
        renderDrawer()
        await userEvent.click(screen.getByRole("button", { name: "Acciones" }))
        const item = screen.getByRole("menuitem", { name: /Dar de baja/ })
        expect(item).toHaveAttribute("aria-disabled", "true")
        expect(item).toHaveTextContent(demoteBlockedReason(blocked) ?? "")
        await userEvent.click(item)
        expect(m.run).not.toHaveBeenCalled()
    })

    it("subtítulo: RUT y fecha de alta; solo RUT mientras carga o sin fecha", () => {
        m.overview = { info: { tax_id: "1-9", partner_since: "2025-01-02", contact_id: 7 } }
        const { unmount } = renderDrawer()
        expect(screen.getByText(/^RUT 1-9 · socio desde .*2025/)).toBeInTheDocument()
        unmount()
        m.overview = { info: { tax_id: "1-9", partner_since: null, contact_id: 7 } }
        renderDrawer()
        expect(screen.getByText("RUT 1-9")).toBeInTheDocument()
    })

    it("un id que no es socio muestra el aviso", () => {
        renderDrawer(99)
        expect(screen.getByText("Este contacto no es un socio de la sociedad.")).toBeInTheDocument()
        expect(m.overviewCalls.every(c => c === null)).toBe(true)
    })

    it("sin permiso change_partner no muestra el aviso de edición (ficha de lectura) y el resumen sigue navegable", async () => {
        m.can.mockReturnValue(false)
        renderDrawer()
        expect(screen.queryByText(/No tienes permiso para editar/)).toBeNull()
        await userEvent.click(screen.getByRole("button", { name: "Ver capital" }))
        expect(await screen.findByText("capital-panel")).toBeInTheDocument()
    })

    it("sin permiso de edición las acciones del menú quedan deshabilitadas con el motivo y no se ejecutan", async () => {
        m.can.mockReturnValue(false)
        renderDrawer()
        await userEvent.click(screen.getByRole("button", { name: "Acciones" }))
        const item = screen.getByRole("menuitem", { name: /Registrar aporte/ })
        expect(item).toHaveAttribute("aria-disabled", "true")
        expect(item).toHaveTextContent("No tienes permiso para editar socio")
        await userEvent.click(item)
        expect(m.run).not.toHaveBeenCalled()
    })

    it("un socio existente no se titula «Nuevo»", () => {
        renderDrawer()
        expect(screen.queryByText(/^Nuev/)).toBeNull()
    })
})
