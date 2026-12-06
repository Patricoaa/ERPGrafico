import { render, screen } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { vi, describe, it, expect } from "vitest"
import { TransferDrawer } from "../TransferDrawer"
import { PaymentFormDrawer } from "../PaymentFormDrawer"

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: () => true }) }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: () => null,
}))
vi.mock("@/features/treasury/hooks/useTreasuryAccounts", () => ({ useTreasuryAccounts: () => ({ accounts: [], isLoading: false }) }))
vi.mock("@/features/treasury/hooks/useTransfer", () => ({ useTransfer: () => ({ createTransfer: vi.fn(), isCreating: false }) }))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ serverDate: new Date(2026, 11, 1), isLoading: false }) }))
vi.mock("@/components/selectors", () => ({ TreasuryAccountSelector: ({ label }: { label: string }) => <div>{label}</div> }))
vi.mock("@/components/selectors/AdvancedContactSelector", () => ({ AdvancedContactSelector: ({ label }: { label: string }) => <div>{label}</div> }))
vi.mock("@/features/finance", () => ({ financeApi: {}, useBillingInvoices: () => ({ data: [], isFetching: false }) }))
vi.mock("../PaymentMethodSelector", () => ({ PaymentMethodSelector: () => <div>Selector de medio de pago</div> }))

const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>)

describe("TransferDrawer (EntityDrawer)", () => {
    it("muestra el traspaso con su pie Cancelar / Confirmar Traspaso", () => {
        wrap(<TransferDrawer open onOpenChange={vi.fn()} />)
        expect(screen.getByText("Traspaso entre Cuentas")).toBeInTheDocument()
        expect(screen.getByText("Cuenta Origen")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Cancelar" })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Confirmar Traspaso" })).toHaveAttribute("type", "submit")
    })
})

describe("PaymentFormDrawer (EntityDrawer)", () => {
    it("crea: título «Registrar Pago» y submit asociado al formulario", () => {
        wrap(<PaymentFormDrawer open onOpenChange={vi.fn()} />)
        expect(screen.getAllByText("Registrar Pago").length).toBeGreaterThan(0)
        expect(screen.getByText("Selector de medio de pago")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Registrar Pago" })).toHaveAttribute("type", "submit")
    })

    it("edita: título «Editar Pago» y botón «Actualizar»", () => {
        wrap(<PaymentFormDrawer open onOpenChange={vi.fn()} initialData={{ id: 3, payment_type: "INBOUND", amount: 1000 }} />)
        expect(screen.getByText("Editar Pago")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Actualizar" })).toHaveAttribute("type", "submit")
    })
})
