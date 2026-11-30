import { render, screen, fireEvent } from "@testing-library/react"
import { vi, describe, it, expect } from "vitest"
import { LoanRecordDrawer } from "../LoanRecordDrawer"

vi.mock("../LoanViewDrawer", () => ({
    LoanViewDrawer: ({ loanId, onDisburse }: { loanId: number; onDisburse: (loan: { id: number }) => void }) => (
        <button onClick={() => onDisburse({ id: loanId })}>detalle:{loanId}</button>
    ),
}))
vi.mock("../LoanDisburseDrawer", () => ({
    LoanDisburseDrawer: ({ loan, onOpenChange }: { loan: { id: number }; onOpenChange: (open: boolean) => void }) => (
        <button onClick={() => onOpenChange(false)}>desembolso:{loan.id}</button>
    ),
}))

describe("LoanRecordDrawer (ADR-0152, ADR-0168)", () => {
    it("disburses inside the loan's own tab and returns to the detail when closed", () => {
        const onOpenChange = vi.fn()
        render(<LoanRecordDrawer id={9} open onOpenChange={onOpenChange} />)

        fireEvent.click(screen.getByText("detalle:9"))
        expect(screen.getByText("desembolso:9")).toBeInTheDocument()

        fireEvent.click(screen.getByText("desembolso:9"))
        expect(screen.getByText("detalle:9")).toBeInTheDocument()
        expect(onOpenChange).not.toHaveBeenCalled()
    })
})
