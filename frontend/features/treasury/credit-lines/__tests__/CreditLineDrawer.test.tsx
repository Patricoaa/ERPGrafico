import { fireEvent, render, screen } from "@testing-library/react"
import { vi, describe, it, expect, beforeEach } from "vitest"
import { CreditLineDrawer } from "../CreditLineDrawer"
import type { CreditLine } from "../types"

const m = vi.hoisted(() => ({ can: vi.fn<(permission: string) => boolean>(() => true) }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: m.can }) }))
vi.mock("@/features/comments", () => ({ EntitySidebar: () => null, auditTypeForLabel: () => null }))
vi.mock("../../api/treasuryApi", () => ({ treasuryApi: { getAccounts: vi.fn(async () => []) } }))
vi.mock("../../hooks/useCreditLines", () => ({
    useCreditLineMutations: () => ({ create: { mutateAsync: vi.fn(), isPending: false }, update: { mutateAsync: vi.fn(), isPending: false }, remove: { mutateAsync: vi.fn() } }),
}))

const line: CreditLine = {
    id: 8, treasury_account: 3, account_name: "Cta Cte", code: "LC-1", currency: "CLP", credit_limit: "5000000", used_amount: "0",
    available_amount: "5000000", utilization_rate: null, interest_rate: "1.5", rate_basis: "MONTHLY", spread: "0", commitment_fee: "0",
    valid_from: "2026-01-01", valid_until: null, auto_renewal: false, renewal_term_months: null, collateral_notes: "", notes: "",
    status: "ACTIVE", status_display: "Activa", created_at: "", updated_at: "", created_by: null,
}
const openMenu = () => fireEvent.pointerDown(screen.getByRole("button", { name: "Acciones" }), { button: 0, ctrlKey: false })

describe("CreditLineDrawer sobre EntityDrawer (ADR-0170)", () => {
    beforeEach(() => { m.can.mockReset(); m.can.mockReturnValue(true) })

    it("creación: «Nueva Línea de Crédito» y pie «Crear Línea de Crédito»", () => {
        render(<CreditLineDrawer open onOpenChange={vi.fn()} />)
        expect(screen.getByText("Nueva Línea de Crédito")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Crear Línea de Crédito" })).toBeInTheDocument()
    })

    it("con registro: «Guardar cambios» y el ⋮ ofrece Archivar", () => {
        render(<CreditLineDrawer open onOpenChange={vi.fn()} creditLine={line} />)
        expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeEnabled()
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Archivar" })).toBeInTheDocument()
    })

    it("sin permiso: aviso y campos deshabilitados", () => {
        m.can.mockReturnValue(false)
        render(<CreditLineDrawer open onOpenChange={vi.fn()} creditLine={line} />)
        expect(screen.getByText("No tienes permiso para editar línea de crédito")).toBeInTheDocument()
        expect(screen.getByDisplayValue("LC-1")).toBeDisabled()
    })

    it("CreditLineDrawer sobre otro drawer usa boundary screen", () => {
        render(<CreditLineDrawer open onOpenChange={vi.fn()} creditLine={line} />)
        // "screen" anchors the panel to the page under the app header; "embedded" would be absolute inside its container.
        const panel = screen.getByRole("dialog")
        expect(panel.style.position).not.toBe("absolute")
        expect(panel.style.top).toBe("var(--header-height)")
    })
})
