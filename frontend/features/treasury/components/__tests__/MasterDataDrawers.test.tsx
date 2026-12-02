import { fireEvent, render, screen } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { vi, describe, it, expect, beforeEach } from "vitest"
import type { Bank, PaymentMethod } from "../../types"
import { BankDrawer } from "../BankDrawer"
import { PaymentMethodDrawer } from "../PaymentMethodDrawer"

const m = vi.hoisted(() => ({ can: vi.fn<(permission: string) => boolean>(() => true) }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: m.can }) }))
vi.mock("@/components/providers", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/components/providers")>(),
    useGlobalModals: () => ({ openEntity: vi.fn() }),
}))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: () => <div data-testid="rail" />,
}))
vi.mock("@/features/treasury/hooks/useMasterData", () => ({
    useBanks: () => ({ createBank: vi.fn(), updateBank: vi.fn(), archiveBank: vi.fn(), restoreBank: vi.fn(), isCreating: false, isUpdating: false }),
    usePaymentMethods: () => ({ createMethod: vi.fn(), updateMethod: vi.fn(), archiveMethod: vi.fn(), isCreating: false, isUpdating: false }),
}))
vi.mock("@/components/selectors/TreasuryAccountSelector", () => ({ TreasuryAccountSelector: ({ disabled }: { disabled?: boolean }) => <button disabled={disabled}>Cuenta de tesorería</button> }))

const bank = { id: 3, name: "Banco Uno", code: "B1", swift_code: "", is_active: true } as unknown as Bank
const method = { id: 5, name: "Visa Débito", method_type: "DEBIT_CARD", treasury_account: 2, settlement_account: null, is_active: true, allow_for_sales: false, allow_for_purchases: true, is_terminal_integration: false } as unknown as PaymentMethod
const wrap = (node: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>)
const openMenu = () => fireEvent.pointerDown(screen.getByRole("button", { name: "Acciones" }), { button: 0, ctrlKey: false })

describe("BankDrawer sobre EntityDrawer catálogo (ADR-0170)", () => {
    beforeEach(() => { m.can.mockReset(); m.can.mockReturnValue(true) })

    it("creación: pie «Crear Banco»", async () => {
        wrap(<BankDrawer open onOpenChange={vi.fn()} bank={null} onSuccess={vi.fn()} />)
        expect(await screen.findByRole("button", { name: "Crear Banco" })).toBeInTheDocument()
    })

    it("con registro: «Guardar Cambios» y ⋮ con Archivar", async () => {
        wrap(<BankDrawer open onOpenChange={vi.fn()} bank={bank} onSuccess={vi.fn()} />)
        expect(await screen.findByRole("button", { name: "Guardar Cambios" })).toBeInTheDocument()
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Archivar" })).toBeInTheDocument()
    })

    it("sin permiso: aviso y nombre deshabilitado", async () => {
        m.can.mockReturnValue(false)
        wrap(<BankDrawer open onOpenChange={vi.fn()} bank={bank} onSuccess={vi.fn()} />)
        expect(await screen.findByText("No tienes permiso para editar banco")).toBeInTheDocument()
        expect(screen.getByDisplayValue("Banco Uno")).toBeDisabled()
    })
})

describe("PaymentMethodDrawer sobre EntityDrawer catálogo (ADR-0170)", () => {
    beforeEach(() => { m.can.mockReset(); m.can.mockReturnValue(true) })

    it("creación: pie «Crear Método»", async () => {
        wrap(<PaymentMethodDrawer open onOpenChange={vi.fn()} method={null} onSuccess={vi.fn()} />)
        expect(await screen.findByRole("button", { name: "Crear Método" })).toBeInTheDocument()
    })

    it("con registro: «Guardar Cambios» y ⋮ con Archivar", async () => {
        wrap(<PaymentMethodDrawer open onOpenChange={vi.fn()} method={method} onSuccess={vi.fn()} />)
        expect(await screen.findByRole("button", { name: "Guardar Cambios" })).toBeInTheDocument()
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Archivar" })).toBeInTheDocument()
    })

    it("sin permiso: aviso y nombre y cuenta deshabilitados", async () => {
        m.can.mockReturnValue(false)
        wrap(<PaymentMethodDrawer open onOpenChange={vi.fn()} method={method} onSuccess={vi.fn()} />)
        expect(await screen.findByText("No tienes permiso para editar método de pago")).toBeInTheDocument()
        expect(screen.getByDisplayValue("Visa Débito")).toBeDisabled()
        expect(screen.getByRole("button", { name: "Cuenta de tesorería" })).toBeDisabled()
    })
})
