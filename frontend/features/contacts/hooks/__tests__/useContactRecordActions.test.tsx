import { renderHook, render, screen, fireEvent, act, waitFor } from "@testing-library/react"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { useContactRecordActions } from "../useContactRecordActions"

const m = vi.hoisted(() => ({ openEntity: vi.fn(), archiveContact: vi.fn(async () => ({})) }))
vi.mock("@/components/providers", () => ({ useGlobalModals: () => ({ openEntity: m.openEntity }) }))
vi.mock("../useContacts", () => ({ useContactMutations: () => ({ archiveContact: m.archiveContact }) }))

const ana = { id: 1, name: "Ana", is_active: true, is_default_customer: false, is_default_vendor: false }

describe("useContactRecordActions (ADR-0171)", () => {
    beforeEach(() => { m.openEntity.mockReset(); m.archiveContact.mockClear() })

    it("editar abre la pestaña del contacto con la fila como placeholder", () => {
        const { result } = renderHook(() => useContactRecordActions())
        result.current.ctx.onEdit(ana)
        expect(m.openEntity).toHaveBeenCalledWith("contacts.contact", 1, ana)
    })

    it("archivar pide confirmación y entrega is_active invertido", async () => {
        const { result, rerender } = renderHook(() => useContactRecordActions())
        act(() => result.current.ctx.onArchive(ana))
        expect(m.archiveContact).not.toHaveBeenCalled()
        rerender()
        render(<>{result.current.dialogs}</>)
        fireEvent.click(screen.getByRole("button", { name: "Archivar" }))
        await waitFor(() => expect(m.archiveContact).toHaveBeenCalledWith({ id: 1, is_active: false }))
    })
})
