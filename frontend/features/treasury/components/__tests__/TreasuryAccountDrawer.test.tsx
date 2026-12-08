import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { vi, describe, it, expect, beforeEach } from "vitest"
import type { TreasuryAccount } from "../../types"
import { TreasuryAccountDrawer } from "../TreasuryAccountDrawer"

const m = vi.hoisted(() => ({
    can: vi.fn<(permission: string) => boolean>(() => true),
    updateAccount: vi.fn(async () => ({})),
    get: vi.fn(),
}))
vi.mock("@/lib/api", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/lib/api")>(),
    default: { get: m.get },
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: m.can }) }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: () => <div data-testid="rail" />,
}))
vi.mock("../../hooks/useTreasuryAccounts", async (importOriginal) => ({
    ...await importOriginal<typeof import("../../hooks/useTreasuryAccounts")>(),
    useTreasuryAccounts: () => ({ createAccount: vi.fn(), updateAccount: m.updateAccount, isCreating: false, isUpdating: false }),
}))
vi.mock("../../api/treasuryApi", async (importOriginal) => ({
    ...await importOriginal<typeof import("../../api/treasuryApi")>(),
    treasuryApi: { getBanks: vi.fn(async () => []) },
}))
vi.mock("../../credit-lines/CreditLineDrawer", () => ({ CreditLineDrawer: () => null }))
vi.mock("../../hooks/useCreditLineRecordActions", () => ({ useCreditLineRecordActions: () => ({ ctx: { onArchive: vi.fn() }, dialogs: null }) }))
vi.mock("../../hooks/useTreasuryAccountRecordActions", () => ({ useTreasuryAccountRecordActions: () => ({ ctx: { onEdit: vi.fn(), onArchive: vi.fn() }, dialogs: null }) }))
vi.mock("@/components/selectors/AccountSelector", () => ({ AccountSelector: ({ disabled }: { disabled?: boolean }) => <button disabled={disabled}>Cuenta contable</button> }))

const caja = { id: 4, name: "Caja 1", account_type: "CASH", currency: "CLP", account: 2, bank: null, is_active: true, is_system_managed: false } as unknown as TreasuryAccount
const setup = (props: Partial<React.ComponentProps<typeof TreasuryAccountDrawer>> = {}) =>
    render(<QueryClientProvider client={new QueryClient()}><TreasuryAccountDrawer open onOpenChange={vi.fn()} account={caja} {...props} /></QueryClientProvider>)
const openMenu = () => fireEvent.pointerDown(screen.getByRole("button", { name: "Acciones" }), { button: 0, ctrlKey: false })

describe("TreasuryAccountDrawer sobre EntityDrawer master (ADR-0170)", () => {
    beforeEach(() => { m.can.mockReset(); m.can.mockReturnValue(true); m.updateAccount.mockClear() })

    it("creación: pie «Crear Cuenta» y sin riel", async () => {
        setup({ account: null })
        expect(await screen.findByRole("button", { name: "Crear Cuenta" })).toBeInTheDocument()
    })

    it("con registro: «Guardar Cambios» y ⋮ con Archivar", async () => {
        setup()
        expect(await screen.findByRole("button", { name: "Guardar Cambios" })).toBeInTheDocument()
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Archivar" })).toBeInTheDocument()
    })

    it("sin permiso: aviso y nombre deshabilitado", async () => {
        m.can.mockReturnValue(false)
        setup()
        expect(await screen.findByText("No tienes permiso para editar cuenta de tesorería")).toBeInTheDocument()
        expect(screen.getByDisplayValue("Caja 1")).toBeDisabled()
    })

    it("gestionada por sistema: aviso propio, campos y guardado bloqueados", async () => {
        setup({ account: { ...caja, account_type: "BRIDGE", is_system_managed: true } })
        expect(await screen.findByText(/gestionada automáticamente por el sistema/)).toBeInTheDocument()
        expect(screen.getByDisplayValue("Caja 1")).toBeDisabled()
        expect(screen.getByRole("button", { name: "Guardar Cambios" })).toBeDisabled()
    })

    it("con el detalle pendiente el formulario está bloqueado", async () => {
        setup({ recordPending: true })
        await waitFor(() => expect(screen.getByDisplayValue("Caja 1")).toBeDisabled())
    })

    it("guarda con el id y cierra", async () => {
        const onOpenChange = vi.fn()
        setup({ onOpenChange })
        fireEvent.click(await screen.findByRole("button", { name: "Guardar Cambios" }))
        await waitFor(() => expect(m.updateAccount).toHaveBeenCalledWith(expect.objectContaining({ id: 4 })))
        await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    })
})

describe("TreasuryAccountDrawer: línea de crédito de una cuenta corriente", () => {
    it("muestra la línea existente que llega en la respuesta paginada", async () => {
        const line = { id: 9, credit_limit: "500000", used_amount: "0", available_amount: "500000", status: "ACTIVE", interest_rate: "1.5" }
        m.get.mockResolvedValue({ data: { count: 1, results: [line] } })
        setup({ account: { ...caja, account_type: "CHECKING" } })

        await waitFor(() => expect(m.get).toHaveBeenCalledWith("/treasury/credit-lines/", { params: { treasury_account_id: 4 } }))
        expect(await screen.findByText("Línea de Crédito (Sobregiro)")).toBeTruthy()
        await waitFor(() => expect(screen.queryByText("Agregar Línea de Crédito")).toBeNull())
    })
})
