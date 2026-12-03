import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { PayrollDetailDrawer } from "../PayrollDetailDrawer"

vi.mock("@/features/documents", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/documents")>(),
    DocumentSheet: ({ actions, footer }: { actions: { label: string; destructive?: boolean }[]; footer?: React.ReactNode }) => (
        <div>
            {actions.map((a) => <span key={a.label}>{a.destructive ? "destructiva" : "normal"}: {a.label}</span>)}
            {footer}
        </div>
    ),
    useInvalidateDocuments: () => vi.fn(),
}))
vi.mock("@/features/treasury", () => ({ PaymentModal: () => null }))
vi.mock("../PayrollPickerModal", () => ({ PayrollPickerModal: () => null }))
vi.mock("../payrollSummary", () => ({
    PayrollOverviewStrip: () => null, PayrollTotalsBox: () => null,
    livePayrollTotals: () => ({}), payrollTotals: () => ({ pending: 0 }), usePayrollSections: () => [],
}))
vi.mock("@/features/hr/hooks/usePayrolls", () => ({
    usePayrollDetail: () => ({
        payrollDetail: { payroll: { id: 1, status: "DRAFT", status_display: "Borrador", employee: 2, items: [] }, concepts: [], payments: [] },
        isLoading: false, isError: false, refetch: vi.fn(),
    }),
}))
vi.mock("@/features/hr/hooks/usePayrollDraft", () => ({
    suggestedAdvanceAmount: () => 0,
    usePayrollDraft: () => ({
        lines: [], lineValues: [], advances: [], advanceValues: [], lineErrors: {}, advanceErrors: {}, pendingMovements: [],
        movementsLoading: false, isDirty: false, isSaving: false, setLineValues: vi.fn(), setAdvanceValues: vi.fn(),
        removeLine: vi.fn(), removeAdvance: vi.fn(), addConcept: vi.fn(), addAdvance: vi.fn(), save: vi.fn(), resync: vi.fn(),
    }),
}))

describe("PayrollDetailDrawer", () => {
    it("borrador: «Eliminar borrador» es destructiva en el ⋮ y el pie solo edita/contabiliza", () => {
        render(<PayrollDetailDrawer payrollId={1} open onOpenChange={vi.fn()} />)
        expect(screen.getByText("destructiva: Eliminar borrador")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: /Contabilizar/ })).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: /Eliminar borrador/ })).toBeNull()
    })
})
