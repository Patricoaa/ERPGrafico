import { render, screen, fireEvent } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({ open: vi.fn() }))
vi.mock("@/hooks/useNavigator", () => ({ useNavigator: () => ({ open: m.open }) }))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ serverDate: null }) }))
vi.mock("@/features/finance/hooks/useMappingDrawer", () => ({ useMappingDrawer: () => ({ open: false, onOpenChange: vi.fn(), resolvedMappingType: "bs", openDrawer: vi.fn() }) }))
vi.mock("@/features/finance/components/MappingConfigModal", () => ({ MappingConfigModal: () => null }))
vi.mock("@/features/finance/hooks/useStatements", () => ({
    useStatements: () => ({ balanceSheet: { assets: [], liabilities: [], equity: [] }, incomeStatement: null, cashFlow: null, refetch: vi.fn(), isError: false }),
}))
vi.mock("../FinancialStatementTable", () => ({
    FinancialStatementTable: ({ onDrillDown }: { onDrillDown?: (t: { accountId: number; accountName: string; accountCode: string }) => void }) => (
        <span data-testid="row" data-drillable={!!onDrillDown} onClick={() => onDrillDown?.({ accountId: 7, accountName: "Caja", accountCode: "1.1.01" })} />
    ),
}))

import { FinancialStatementsReport } from "../FinancialStatementsReport"

/** ADR-0259: una cuenta del informe abre su ficha como pestaña, en Libro Mayor. */
describe("FinancialStatementsReport: abrir una cuenta", () => {
    beforeEach(() => {
        m.open.mockReset()
        vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 28) })
        return () => { vi.useRealTimers() }
    })

    it("abre la pestaña de la cuenta con el período del informe", () => {
        render(<FinancialStatementsReport activeTab="bs" />)
        fireEvent.click(screen.getByTestId("row"))
        expect(m.open).toHaveBeenCalledWith({ label: "accounting.account", id: 7, display: "1.1.01", view: "ledger:2026-01-01:2026-12-28" })
    })

    it("dentro del modal de cierre las cuentas no se abren", () => {
        render(<FinancialStatementsReport activeTab="bs" hideToolbar />)
        expect(screen.getByTestId("row")).toHaveAttribute("data-drillable", "false")
    })
})
