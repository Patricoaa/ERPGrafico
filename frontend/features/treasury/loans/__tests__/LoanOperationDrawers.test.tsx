import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { vi, describe, it, expect } from "vitest"
import type { BankLoan } from "../types"
import { LoanDisburseDrawer } from "../LoanDisburseDrawer"
import { LoanRegisterDrawer } from "../LoanRegisterDrawer"

const m = vi.hoisted(() => ({ disburse: vi.fn(async () => ({})), create: vi.fn(async () => ({})) }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: () => true }) }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: () => null,
}))
vi.mock("../../hooks/useLoans", () => ({ useLoanMutations: () => ({ disburse: m.disburse, isDisbursing: false, create: m.create, isCreating: false }) }))
vi.mock("../../hooks/useMasterData", () => ({ useBanks: () => ({ banks: [] }) }))
vi.mock("../../hooks/useTreasuryAccounts", () => ({ useTreasuryAccounts: () => ({ accounts: [] }) }))
vi.mock("@/features/settings", () => ({ useTreasurySettings: () => ({ settings: { loan_commission_expense_account: 1, loan_stamp_tax_expense_account: 2 } }) }))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ dateString: "2026-12-01" }) }))
vi.mock("@/components/selectors/AccountSelector", () => ({ AccountSelector: () => null }))

const loan = { id: 9, display_id: "CRE-9", lender_name: "Banco X", loan_number: "001", principal: "1000000", term_months: 12, opening_fee: "0", stamp_tax: "0" } as unknown as BankLoan
const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>)

describe("LoanDisburseDrawer (EntityDrawer)", () => {
    it("muestra la operación, el pie y desembolsa con valores válidos", async () => {
        const onOpenChange = vi.fn()
        wrap(<LoanDisburseDrawer open onOpenChange={onOpenChange} loan={loan} />)
        expect(screen.getByText("Desembolsar Crédito")).toBeInTheDocument()
        expect(screen.getByText("CRE-9")).toBeInTheDocument()
        fireEvent.click(screen.getByRole("button", { name: "Confirmar Desembolso" }))
        await waitFor(() => expect(m.disburse).toHaveBeenCalledTimes(1))
        const [arg] = m.disburse.mock.calls[0] as unknown as [{ id: number; payload: { date: string } }]
        expect(arg.id).toBe(9)
        expect(arg.payload.date).toBe("2026-12-01")
        fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
        expect(onOpenChange).toHaveBeenCalledWith(false)
    })
})

describe("LoanRegisterDrawer (EntityDrawer)", () => {
    it("muestra la operación y el pie Cancelar / Registrar Crédito", () => {
        wrap(<LoanRegisterDrawer open onOpenChange={vi.fn()} />)
        expect(screen.getByText("Registrar Crédito Bancario")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Cancelar" })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Registrar Crédito" })).toHaveAttribute("type", "submit")
    })
})
