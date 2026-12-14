import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NuqsTestingAdapter } from "nuqs/adapters/testing"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ReconciliationPanel } from "../ReconciliationPanel"
import { buildReconciledRows } from "../../lib/reconciledRows"

const m = vi.hoisted(() => ({
    groupMatch: vi.fn(async () => {}),
    unmatch: vi.fn(async () => {}),
    suggestions: [] as unknown[],
}))

const line = { id: 1, line_number: 1, transaction_date: "2026-11-03", description: "Transferencia Andes", reference: "TRX 1", debit: "0", credit: "1000", balance: "0", reconciliation_state: "UNRECONCILED", reconciliation_state_display: "", reconciliation_status: "UNRECONCILED" }
const payment = { id: 101, amount: "1000", date: "2026-11-03", contact_name: "Editorial Andes", display_id: "ING-1", movement_type: "INBOUND" }

vi.mock("../../hooks/useReconciliationQueries", () => ({
    useStatementQuery: () => ({ data: { state: "DRAFT", treasury_account_name: "Banco" }, isError: false }),
    useUnreconciledLinesQuery: () => ({ data: { results: [line], count: 1 }, isLoading: false, isError: false, refetch: vi.fn() }),
    useUnreconciledPaymentsQuery: () => ({ data: { results: [payment], count: 1 }, isLoading: false, isError: false, refetch: vi.fn() }),
    useReconciledLinesQuery: () => ({ data: { results: [], count: 0 }, isLoading: false, isError: false }),
    useLineSuggestionsQuery: (id: number) => ({ data: id ? m.suggestions : [] }),
    usePaymentSuggestionsQuery: () => ({ data: [] }),
}))
vi.mock("../../hooks/useReconciliationMutations", () => ({
    useGroupMatchMutation: () => ({ groupMatch: m.groupMatch, isGroupMatching: false }),
    useUnmatchMutation: () => ({ unmatch: m.unmatch, isUnmatching: false }),
    useConfirmMatchMutation: () => ({ confirmMatch: vi.fn(), isConfirmingMatch: false }),
    useRefreshReconciliation: () => vi.fn(),
    useExcludeMutation: () => ({ exclude: vi.fn() }),
    useBulkExcludeMutation: () => ({ bulkExclude: vi.fn() }),
    useRestoreMutation: () => ({ restore: vi.fn() }),
    useBulkRestoreMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useCreateMovementMutation: () => ({ createMovement: vi.fn() }),
}))
vi.mock("@/features/_shared", () => ({ LazyDrawer: () => null }))
vi.mock("@/features/treasury", () => ({ MovementWizard: () => null }))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ serverDate: null }) }))
vi.mock("../AutoMatchProgressModal", () => ({ AutoMatchProgressModal: () => null }))
vi.mock("../SplitAllocationModal", () => ({ SplitAllocationModal: () => null }))
vi.mock("../ExclusionModal", () => ({ ExclusionModal: () => null }))
vi.mock("../ReconciliationIntelligencePanel", () => ({ ReconciliationIntelligencePanel: () => null }))

function setup() {
    render(
        <NuqsTestingAdapter>
            <ReconciliationPanel statementId={1} treasuryAccountId={9} tool={null} onToolClose={() => {}} idleFooter={<p>Faltan 1 líneas</p>} />
        </NuqsTestingAdapter>,
    )
    return userEvent.setup()
}

describe("ReconciliationPanel (ADR-0219)", () => {
    beforeEach(() => {
        m.groupMatch.mockClear()
        m.unmatch.mockClear()
        m.suggestions = []
    })

    it("concilia sin confirmación cuando no hay diferencia y permite deshacer", async () => {
        const user = setup()
        await user.click(await screen.findByText("Transferencia Andes"))
        await user.click(screen.getByText("Editorial Andes"))
        await user.click(screen.getByRole("button", { name: "Conciliar" }))

        expect(m.groupMatch).toHaveBeenCalledWith({ payload: { line_ids: [1], payment_ids: [101] }, confirmPayload: {}, lineId: 1 })
        await user.click(await screen.findByRole("button", { name: "Deshacer" }))
        expect(m.unmatch).toHaveBeenCalledWith(1)
    })

    it("envía un lote sugerido como lote, no como movimiento", async () => {
        m.suggestions = [{ is_batch: true, batch_data: { id: 101, name: "Terminal", display_id: "LOTE-1", net_amount: "1000" }, difference: "0" }]
        const user = setup()
        await user.click(await screen.findByText("Transferencia Andes"))
        await user.click(screen.getByRole("button", { name: "Usar sugerencia" }))
        await user.click(screen.getByRole("button", { name: "Conciliar" }))

        expect(m.groupMatch).toHaveBeenCalledWith({ payload: { line_ids: [1], payment_ids: [], batch_ids: [101] }, confirmPayload: {}, lineId: 1 })
    })
})

describe("buildReconciledRows", () => {
    const movement = { id: 5, display_id: "ING-5", amount: "500", movement_type_display: "Depósito" }

    it("un solo movimiento queda en una fila que lo abre", () => {
        const [row] = buildReconciledRows([{ key: "group-1", group: { id: 1, movements: [movement], batches: [], difference_amount: 0, difference_type: "OTHER", difference_type_display: "" }, lines: [{ ...line, credit: "500" }] }])
        expect(row).toMatchObject({ lineId: 1, amount: 500, difference: 0, target: { type: "payment", id: 5 }, children: [], state: { label: "Cuadrado" } })
    })

    it("un grupo con ajuste despliega sus partes", () => {
        const [row] = buildReconciledRows([{ key: "group-2", group: { id: 2, movements: [movement], batches: [], difference_amount: -13, difference_type: "COMMISSION", difference_type_display: "", difference_journal_entry: 7 }, lines: [{ ...line, credit: "487" }] }])
        expect(row.state?.label).toBe("Con ajuste")
        expect(row.target).toBeNull()
        expect(row.children.map((c) => c.target)).toEqual([{ type: "payment", id: 5 }, { type: "journal_entry", id: 7 }])
    })
})

describe("buildReconciledRows: grupo por confirmar (ADR-0219)", () => {
    it("marca como pendiente un grupo MATCHED", () => {
        const [row] = buildReconciledRows([{
            key: "group-1",
            group: null,
            lines: [{ id: 1, line_number: 1, transaction_date: "2026-11-02", description: "Abono", reference: "", credit: "100", debit: "0", reconciliation_status: "MATCHED" } as never],
        }])
        expect(row.pending).toBe(true)
        expect(row.state?.label).toBe("Por confirmar")
    })
})
