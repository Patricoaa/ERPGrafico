import { act, render, renderHook, screen, fireEvent, waitFor } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { useArchiveRecordAction } from "../useArchiveRecordAction"

type W = { id: number; name: string; is_active: boolean }

function setup() {
    const toggle = vi.fn(async () => undefined)
    const hook = renderHook(() => useArchiveRecordAction<W>({
        label: "inventory.warehouse",
        isActive: (w) => w.is_active,
        name: (w) => w.name,
        toggle,
    }))
    return { hook, toggle }
}

describe("useArchiveRecordAction (ADR-0171)", () => {
    it("archivar: confirma con el título del registry y llama toggle(item, false)", async () => {
        const { hook, toggle } = setup()
        act(() => hook.result.current.request({ id: 4, name: "Central", is_active: true }))
        render(<>{hook.result.current.dialog}</>)
        expect(screen.getByText("Archivar bodega")).toBeInTheDocument()
        fireEvent.click(screen.getByRole("button", { name: "Archivar" }))
        await waitFor(() => expect(toggle).toHaveBeenCalledWith({ id: 4, name: "Central", is_active: true }, false))
    })

    it("restaurar: título «Restaurar bodega» y toggle(item, true)", async () => {
        const { hook, toggle } = setup()
        act(() => hook.result.current.request({ id: 4, name: "Central", is_active: false }))
        render(<>{hook.result.current.dialog}</>)
        expect(screen.getByText("Restaurar bodega")).toBeInTheDocument()
        fireEvent.click(screen.getByRole("button", { name: "Restaurar" }))
        await waitFor(() => expect(toggle).toHaveBeenCalledWith({ id: 4, name: "Central", is_active: false }, true))
    })
})
