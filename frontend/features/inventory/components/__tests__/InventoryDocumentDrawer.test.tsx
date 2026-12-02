import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { InventoryDocumentDrawer } from "../InventoryDocumentDrawer"

const m = vi.hoisted(() => ({ annul: vi.fn(async () => ({})) }))

vi.mock("@/features/documents", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/documents")>(),
    DocumentSheet: ({ actions }: { actions: { label: string; onClick: () => void }[] }) => (
        <div>{actions.map((a) => <button key={a.label} onClick={a.onClick}>menu {a.label}</button>)}</div>
    ),
}))
vi.mock("@/components/providers/GlobalModalProvider", () => ({ useGlobalModalActions: () => ({ setEntityDisplay: vi.fn() }) }))
vi.mock("../../hooks/useInventoryDocuments", () => ({
    useInventoryDocument: () => ({
        data: { id: 4, display_id: "DOC-4", status: "CONFIRMED", document_type_display: "Ajuste", details: [], date: null },
        isLoading: false, isError: false,
    }),
    useInventoryDocumentMutations: () => ({ confirmDocument: vi.fn(), isConfirming: false, annulDocument: m.annul, isAnnulling: false }),
}))

describe("InventoryDocumentDrawer", () => {
    beforeEach(() => m.annul.mockClear())

    it("anular pide confirmación antes de ejecutar", async () => {
        render(<InventoryDocumentDrawer documentId={4} open onOpenChange={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: "menu Anular documento" }))
        expect(m.annul).not.toHaveBeenCalled()
        fireEvent.click(await screen.findByRole("button", { name: "Anular documento" }))
        await waitFor(() => expect(m.annul).toHaveBeenCalledWith(4))
    })
})
