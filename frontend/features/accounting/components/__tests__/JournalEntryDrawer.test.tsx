import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({
    detail: undefined as unknown,
    detailLoading: false,
    createEntry: vi.fn(),
}))

vi.mock("@/features/accounting/hooks/useJournalEntries", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/accounting/hooks/useJournalEntries")>(),
    useJournalEntry: () => ({ data: m.detail, isLoading: m.detailLoading, isError: false, refetch: vi.fn() }),
}))
vi.mock("@/features/accounting/api/accountingApi", () => ({
    accountingApi: { createEntry: m.createEntry, updateEntry: vi.fn() },
}))
vi.mock("@/features/accounting/hooks/useAccounts", () => ({ useAccounts: () => ({ isLoading: false, accounts: [] }) }))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ serverDate: new Date(2026, 10, 15), isLoading: false }) }))
vi.mock("../AccountingLinesTable", () => ({ AccountingLinesTable: () => <div data-testid="lines" /> }))
vi.mock("@/features/documents", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/documents")>(),
    DocumentPreviewModal: () => null,
    useDocumentOutput: () => ({ preview: vi.fn(), download: vi.fn(), print: vi.fn(), previewState: {} }),
}))
vi.mock("@/components/providers/GlobalModalProvider", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/components/providers/GlobalModalProvider")>(),
    useGlobalModalActions: () => ({ setEntityDisplay: vi.fn() }),
    useGlobalModals: () => ({ setEntityDisplay: vi.fn() }),
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: () => true }) }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: () => null,
}))

import { JournalEntryDrawer } from "../JournalEntryDrawer"
import { JournalEntryFormDrawer } from "../JournalEntryFormDrawer"
import type { JournalEntryInitialData } from "@/types/forms"

const draftData = {
    id: 5,
    date: "2026-11-10",
    description: "Pago de arriendo",
    items: [
        { account: 1, label: "", debit: 100, credit: 0 },
        { account: 2, label: "", debit: 0, credit: 100 },
    ],
} as unknown as JournalEntryInitialData

const unlocked = { locked: false, code: null, reason: null, mutable_fields: [], deletable: true, delete_reason: null }
const locked = { ...unlocked, locked: true, code: "posted", reason: "El asiento ya está publicado y no se puede modificar." }

describe("JournalEntryDrawer sobre EntityDrawer master (ADR-0170)", () => {
    beforeEach(() => { m.detail = undefined; m.detailLoading = false; m.createEntry.mockReset() })

    it("crear: titulo y pie «Crear Asiento»", () => {
        render(<JournalEntryDrawer open onOpenChange={vi.fn()} mode="create" />)
        expect(screen.getByText("Nuevo Asiento Contable")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Crear Asiento" })).toBeEnabled()
        expect(screen.getByTestId("lines")).toBeInTheDocument()
    })

    it("crear: una glosa vacia bloquea el envio y no llama a la API", async () => {
        render(<JournalEntryDrawer open onOpenChange={vi.fn()} mode="create" />)
        await userEvent.click(screen.getByRole("button", { name: "Crear Asiento" }))
        await waitFor(() => expect(screen.getByText("La descripción debe tener al menos 3 caracteres")).toBeInTheDocument())
        expect(m.createEntry).not.toHaveBeenCalled()
    })

    it("editar un borrador: pie «Actualizar Asiento»", () => {
        m.detail = { ...draftData, edit_lock: unlocked }
        render(<JournalEntryDrawer open onOpenChange={vi.fn()} initialData={draftData} />)
        expect(screen.getByRole("button", { name: "Actualizar Asiento" })).toBeInTheDocument()
        expect(screen.getByDisplayValue("Pago de arriendo")).toBeEnabled()
    })

    it("asiento publicado: aviso, campos deshabilitados y sin pie de guardado", () => {
        m.detail = { ...draftData, edit_lock: locked }
        render(<JournalEntryDrawer open onOpenChange={vi.fn()} initialData={draftData} />)
        expect(screen.getByText("El asiento ya está publicado y no se puede modificar.")).toBeInTheDocument()
        expect(screen.getByDisplayValue("Pago de arriendo")).toBeDisabled()
        expect(screen.queryByRole("button", { name: "Actualizar Asiento" })).not.toBeInTheDocument()
    })

    it("JournalEntryFormDrawer: renderiza directamente en modo creación sin el shell documental", () => {
        render(<JournalEntryFormDrawer open onOpenChange={vi.fn()} />)
        expect(screen.getByText("Nuevo Asiento Contable")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Crear Asiento" })).toBeEnabled()
    })
})

describe("JournalEntryFormDrawer: alta por la API", () => {
    beforeEach(() => { m.createEntry.mockReset() })

    it("envía la Idempotency-Key que el endpoint exige", async () => {
        m.createEntry.mockResolvedValue({})
        const data = { ...draftData, id: undefined } as unknown as JournalEntryInitialData
        render(<JournalEntryFormDrawer open onOpenChange={vi.fn()} mode="create" initialData={data} />)

        await userEvent.click(screen.getByRole("button", { name: "Crear Asiento" }))

        await waitFor(() => expect(m.createEntry).toHaveBeenCalledTimes(1))
        expect(m.createEntry).toHaveBeenCalledWith(
            expect.objectContaining({ description: "Pago de arriendo" }),
            expect.stringMatching(/^[0-9a-f-]{36}$/),
        )
    })
})
