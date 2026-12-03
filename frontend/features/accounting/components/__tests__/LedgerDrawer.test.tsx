import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NuqsTestingAdapter } from "nuqs/adapters/testing"
import { beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({ data: undefined as unknown, error: null as unknown, isLoading: false }))
vi.mock("@/features/accounting/hooks/useLedger", () => ({ useLedger: () => ({ data: m.data, error: m.error, isLoading: m.isLoading }) }))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ serverDate: new Date(2026, 10, 15) }) }))
vi.mock("@/features/documents", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/documents")>(),
    DocumentPreviewModal: () => null,
    useDocumentOutput: () => ({ preview: vi.fn(), download: vi.fn(), print: vi.fn(), previewState: {} }),
}))
vi.mock("@/features/accounting/components/JournalEntryDrawer", () => ({ JournalEntryDrawer: () => null }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: () => true }) }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: () => null,
}))

import { LedgerDrawer } from "../LedgerDrawer"

const data = { opening_balance: 0, period_debit: 100, period_credit: 40, closing_balance: 60, movements: [] }

function renderDrawer() {
    return render(
        <NuqsTestingAdapter>
            <LedgerDrawer accountId={7} accountCode="1.1.01" accountName="Caja" open onOpenChange={vi.fn()} noTrigger />
        </NuqsTestingAdapter>,
    )
}

describe("LedgerDrawer sobre EntityDrawer ledger (ADR-0170)", () => {
    beforeEach(() => { m.data = data; m.error = null; m.isLoading = false })

    it("muestra la identidad y la salida PDF en el menu", async () => {
        renderDrawer()
        expect(screen.getByText("Libro Mayor")).toBeInTheDocument()
        expect(screen.getByText("1.1.01 — Caja")).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: /Guardar/ })).toBeNull()
        await userEvent.click(await screen.findByRole("button", { name: /acciones/i }))
        expect(await screen.findByText(/Descargar/i)).toBeInTheDocument()
    })

    it("si la carga falla muestra el error", async () => {
        m.data = undefined
        m.error = new Error("boom")
        renderDrawer()
        expect(await screen.findByText(/No se pudo cargar/)).toBeInTheDocument()
    })
})
