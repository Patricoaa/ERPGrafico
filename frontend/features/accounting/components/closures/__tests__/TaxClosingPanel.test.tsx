import { render, screen, fireEvent } from "@testing-library/react"
import { vi, describe, it, expect, beforeEach } from "vitest"

import { TaxClosingPanel } from "../TaxClosingPanel"
import type { ClosingMonth } from "../../../utils/closureModel"

const m = vi.hoisted(() => ({ openEntity: vi.fn(), phase: "payment" as "prior" | "payment" | "close" | "done" }))

vi.mock("@/components/providers/GlobalModalProvider", () => ({
    useGlobalModals: () => ({ openEntity: m.openEntity, tabs: [] }),
}))

vi.mock("@/features/tax", () => ({
    deriveF29Phase: () => m.phase,
    useF29Figures: () => ({ figures: null, isLoading: false, isError: false, refetch: vi.fn() }),
}))

const closing = {
    month: 3,
    acct: { id: 1, status: "OPEN" },
    draft_entries_count: 0,
    draft_invoices_count: 0,
    tax: {
        id: 9,
        status: "OPEN",
        declaration_summary: {
            id: 1,
            vat_to_pay: 1000,
            total_paid: 400,
            is_fully_paid: false,
            folio_number: "123",
            document: "/media/f29.pdf",
            payments: [{ id: 5, payment_date: "2026-04-10", amount: 400, payment_method_display: "Transferencia", movement_id: 77, movement_code: "TES-77" }],
        },
    },
} as unknown as ClosingMonth

const onOpenDeclaration = vi.fn()

function renderPanel() {
    render(<TaxClosingPanel year={2026} closing={closing} isBusy={false} onOpenDeclaration={onOpenDeclaration} onReopen={vi.fn()} />)
}

describe("TaxClosingPanel", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        m.phase = "payment"
    })

    it("deja el pago en su línea y el cierre deshabilitado en la cabecera", () => {
        renderPanel()

        expect(screen.getByRole("button", { name: /cerrar período tributario/i })).toBeDisabled()
        fireEvent.click(screen.getByRole("button", { name: /registrar pago/i }))
        expect(onOpenDeclaration).toHaveBeenCalledOnce()
    })

    it("abre el movimiento de tesorería desde el acordeón de pagos", () => {
        renderPanel()

        expect(screen.queryByText(/TES-77/)).not.toBeInTheDocument()
        fireEvent.click(screen.getByRole("button", { name: /ver 1 pago/i }))
        fireEvent.click(screen.getByRole("button", { name: /TES-77/ }))
        expect(m.openEntity).toHaveBeenCalledWith("treasury.treasurymovement", 77)
    })

    it("enlaza el comprobante y habilita el cierre cuando el pago está completo", () => {
        m.phase = "close"
        renderPanel()

        expect(screen.getByRole("link", { name: /ver comprobante f29/i })).toHaveAttribute("href", "/media/f29.pdf")
        expect(screen.getByRole("button", { name: /cerrar período tributario/i })).toBeEnabled()
        expect(screen.queryByRole("button", { name: /registrar pago/i })).not.toBeInTheDocument()
    })
})
