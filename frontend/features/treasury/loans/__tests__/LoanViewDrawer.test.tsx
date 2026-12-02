import { fireEvent, render, screen } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { LoanViewDrawer } from "../LoanViewDrawer"

const m = vi.hoisted(() => ({ loan: { current: null as Record<string, unknown> | null } }))

vi.mock("@/features/documents", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/documents")>(),
    // Stub: lo observable es lo que la ficha entrega al marco (estado, siguiente paso, contexto).
    DocumentSheet: ({ status, primaryAction, actions, context }: {
        status?: string | null
        primaryAction?: { label: string; onClick: () => void } | null
        actions: { label: string }[]
        context: { label: string; value: ReactNode }[]
    }) => (
        <div>
            <p>estado:{status}</p>
            {context.map((c) => <p key={c.label}>{c.label}</p>)}
            {primaryAction && <button onClick={primaryAction.onClick}>siguiente: {primaryAction.label}</button>}
            {actions.map((a) => <span key={a.label}>menu: {a.label}</span>)}
        </div>
    ),
}))
vi.mock("../../hooks/useLoans", () => ({ useLoan: () => ({ data: m.loan.current, isLoading: false, isError: false }) }))

const loan = (status: string) => ({
    id: 3, display_id: "PRE-3", status, status_display: status, installments: [], lender_name: "Banco", principal: "1000",
    loan_number: "X1", currency: "CLP", interest_rate: "1", rate_basis_display: "", amortization_system_display: "",
    term_months: 12, insurance_monthly: "0", opening_fee: "0", stamp_tax: "0", penalty_rate: "0", start_date: null,
    first_due_date: null, next_due_date: null, disbursement_account: 1, disbursement_account_name: "A",
    liability_account: 2, liability_account_name: "B", notes: "", collateral_notes: "",
})

describe("LoanViewDrawer", () => {
    beforeEach(() => { m.loan.current = loan("DRAFT") })

    it("en borrador «Desembolsar» es el siguiente paso y el estado va al marco, no al contexto", () => {
        const onDisburse = vi.fn()
        render(<QueryClientProvider client={new QueryClient()}><LoanViewDrawer loanId={3} open onOpenChange={vi.fn()} onDisburse={onDisburse} /></QueryClientProvider>)
        expect(screen.getByText("estado:DRAFT")).toBeInTheDocument()
        expect(screen.queryByText("Estado")).toBeNull()
        expect(screen.queryByText("menu: Desembolsar")).toBeNull()
        fireEvent.click(screen.getByRole("button", { name: "siguiente: Desembolsar" }))
        expect(onDisburse).toHaveBeenCalledWith(expect.objectContaining({ id: 3 }))
    })
})
