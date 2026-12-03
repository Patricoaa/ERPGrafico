import { render, renderHook, screen, fireEvent } from "@testing-library/react"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { createEntityActions } from "@/components/shared"
import { useRecordActions } from "../useRecordActions"

const auth = vi.hoisted(() => ({ can: vi.fn<(permission: string) => boolean>(() => true) }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: auth.can }) }))

type W = { id: number; is_active: boolean }
const both = createEntityActions<W, object>((item) => [
    { action: "edit", onClick: vi.fn() },
    { action: item.is_active ? "archive" : "restore", onClick: vi.fn() },
])
const onlyArchive = createEntityActions<W, object>(() => [{ action: "archive", onClick: vi.fn() }])
const withDelete = createEntityActions<W, object>(() => [
    { action: "delete", onClick: vi.fn() },
    { action: "archive", onClick: vi.fn() },
])
const w: W = { id: 4, is_active: true }

describe("useRecordActions (ADR-0171)", () => {
    beforeEach(() => { auth.can.mockReset(); auth.can.mockReturnValue(true) })

    it("con permiso: el drawer recibe archivar habilitado", () => {
        const { result } = renderHook(() => useRecordActions(both, {}, "inventory.warehouse"))
        expect(result.current.forDrawer(w)).toEqual([expect.objectContaining({ id: "archive", disabled: false })])
        expect(auth.can).toHaveBeenCalledWith("inventory.change_warehouse")
    })

    it("sin permiso: archivar deshabilitado con motivo en fila y drawer; editar sigue habilitado", () => {
        auth.can.mockReturnValue(false)
        const { result } = renderHook(() => useRecordActions(both, {}, "inventory.warehouse"))
        expect(result.current.forDrawer(w)[0]).toMatchObject({ disabled: true, disabledReason: "No tienes permiso para editar bodega" })
        render(<>{result.current.forCollection(w, "table")}</>)
        fireEvent.pointerDown(screen.getByRole("button", { name: "Más acciones" }), { button: 0, ctrlKey: false })
        expect(screen.getByRole("menuitem", { name: /Archivar/ })).toHaveAttribute("aria-disabled", "true")
        expect(screen.getByRole("menuitem", { name: /Editar/ })).not.toHaveAttribute("aria-disabled", "true")
    })

    it("una sola acción, deshabilitada por permiso, va al menú y no a la flecha", () => {
        auth.can.mockReturnValue(false)
        const { result } = renderHook(() => useRecordActions(onlyArchive, {}, "inventory.warehouse"))
        render(<>{result.current.forCollection(w, "table")}</>)
        expect(screen.queryByRole("button", { name: "Archivar" })).toBeNull()
        fireEvent.pointerDown(screen.getByRole("button", { name: "Más acciones" }), { button: 0, ctrlKey: false })
        expect(screen.getByRole("menuitem", { name: /Archivar/ })).toHaveAttribute("aria-disabled", "true")
    })

    it("forDrawer(null) → []", () => {
        const { result } = renderHook(() => useRecordActions(both, {}, "inventory.warehouse"))
        expect(result.current.forDrawer(null)).toEqual([])
    })

    it("eliminar pide delete_*, no change_*; archivar sigue pidiendo change_*", () => {
        auth.can.mockImplementation((p) => p === "inventory.change_warehouse")
        const { result, rerender } = renderHook(() => useRecordActions(withDelete, {}, "inventory.warehouse"))
        expect(result.current.forDrawer(w)).toEqual([
            expect.objectContaining({ id: "delete", disabled: true, disabledReason: "No tienes permiso para eliminar bodega" }),
            expect.objectContaining({ id: "archive", disabled: false }),
        ])
        auth.can.mockImplementation((p) => p === "inventory.delete_warehouse")
        rerender()
        expect(result.current.forDrawer(w)).toEqual([
            expect.objectContaining({ id: "delete", disabled: false }),
            expect.objectContaining({ id: "archive", disabled: true, disabledReason: "No tienes permiso para editar bodega" }),
        ])
    })

    it("defaultAction: devuelve el clic de la única acción solo si está habilitada", () => {
        const { result } = renderHook(() => useRecordActions(onlyArchive, {}, "inventory.warehouse"))
        expect(result.current.defaultAction(w)).toBeTypeOf("function")
        auth.can.mockReturnValue(false)
        const { result: denied } = renderHook(() => useRecordActions(onlyArchive, {}, "inventory.warehouse"))
        expect(denied.current.defaultAction(w)).toBeNull()
    })
})
