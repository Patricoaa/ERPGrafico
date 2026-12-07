import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { StatementDetailDrawer } from "./StatementDetailDrawer"

const m = vi.hoisted(() => ({
    statement: { current: null as Record<string, unknown> | null },
    cancel: vi.fn(async () => ({})),
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: () => true }) }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: () => null,
}))
vi.mock("@/features/documents", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/documents")>(),
    DocumentRelationsTab: ({ label, id }: { label: string; id: number }) => <div data-testid="relations-tab">{label}#{id}</div>,
}))
vi.mock("../hooks/useCardStatements", () => ({
    useCardStatement: () => ({ data: m.statement.current, isLoading: false, isError: false }),
    useStatementCharges: () => ({ data: { movements: [], installments: [], pending_charges: [] }, isLoading: false }),
    useCardStatementMutations: () => ({ cancel: m.cancel, isCanceling: false }),
}))
vi.mock("./PayStatementModal", () => ({ PayStatementModal: ({ open }: { open: boolean }) => (open ? <div>pay-modal</div> : null) }))

const stmt = (status: string) => ({
    id: 9, display_id: "EST-9", status, period_month: 11, period_year: 2026,
    cut_off_date: "2026-11-05", due_date: "2026-11-25", paid_at: null, payment_account_name: null, notes: "",
})
const setup = () => render(<QueryClientProvider client={new QueryClient()}><StatementDetailDrawer statementId={9} open onOpenChange={vi.fn()} /></QueryClientProvider>)
const openMenu = () => fireEvent.pointerDown(screen.getByRole("button", { name: "Acciones" }), { button: 0, ctrlKey: false })

describe("StatementDetailDrawer sobre EntityDrawer record (ADR-0170)", () => {
    beforeEach(() => { m.cancel.mockClear() })

    it("estado abierto: muestra el período y Pagar es el siguiente paso del ⋮", async () => {
        m.statement.current = stmt("OPEN")
        setup()
        expect(await screen.findByText("11/2026")).toBeInTheDocument()
        openMenu()
        fireEvent.click(screen.getByRole("menuitem", { name: /Pagar/ }))
        expect(await screen.findByText("pay-modal")).toBeInTheDocument()
    })

    it("Anular está en el ⋮ y pide confirmación antes de anular", async () => {
        m.statement.current = stmt("OPEN")
        setup()
        await screen.findByText("11/2026")
        openMenu()
        fireEvent.click(screen.getByRole("menuitem", { name: "Anular" }))
        expect(m.cancel).not.toHaveBeenCalled()
        fireEvent.click(await screen.findByRole("button", { name: "Anular" }))
        await waitFor(() => expect(m.cancel).toHaveBeenCalledWith({ id: 9, notes: "Anulado desde la UI" }))
    })

    it("estado pagado: sin Pagar ni Anular", async () => {
        m.statement.current = stmt("PAID")
        setup()
        await screen.findByText("11/2026")
        expect(screen.queryByRole("button", { name: "Acciones" })).toBeNull()
    })

    it("muestra la pestaña Relaciones cuando el estado de cuenta está cargado", async () => {
        m.statement.current = stmt("OPEN")
        setup()
        const relTab = await screen.findByRole("tab", { name: /Relaciones/ })
        await userEvent.click(relTab)
        expect(screen.getByTestId("relations-tab")).toHaveTextContent("treasury.creditcardstatement#9")
    })
})
