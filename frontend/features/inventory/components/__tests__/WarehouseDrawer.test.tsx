import { render, screen, fireEvent, waitFor, act } from "@testing-library/react"
import { vi, describe, it, expect, beforeEach } from "vitest"

import { WarehouseDrawer } from "../WarehouseDrawer"

const m = vi.hoisted(() => ({
    can: vi.fn<(permission: string) => boolean>(() => true),
    save: vi.fn(async () => ({})),
    archive: vi.fn(async () => ({})),
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: m.can }) }))
vi.mock("@/features/comments", () => ({ EntitySidebar: () => null, auditTypeForLabel: () => "warehouse" }))
vi.mock("@/components/providers", () => ({ useGlobalModals: () => ({ openEntity: vi.fn() }) }))
vi.mock("../../hooks/useWarehouseMutations", () => ({
    useWarehouseMutations: () => ({ saveWarehouse: m.save, archiveWarehouse: m.archive, isSaving: false }),
}))

const central = { id: 5, name: "Central", code: "BOD-01", address: "", is_active: true }
const openMenu = () => fireEvent.pointerDown(screen.getByRole("button", { name: "Acciones" }), { button: 0, ctrlKey: false })

describe("WarehouseDrawer sobre EntityDrawer (ADR-0170)", () => {
    beforeEach(() => { m.can.mockReset(); m.can.mockReturnValue(true); m.save.mockClear(); m.archive.mockClear() })

    it("creación: «Nueva Bodega», pie «Crear Bodega» y sin ⋮", () => {
        render(<WarehouseDrawer open onOpenChange={vi.fn()} />)
        expect(screen.getByText("Nueva Bodega")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Crear Bodega" })).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: "Acciones" })).toBeNull()
    })

    it("activa: el ⋮ ofrece Archivar", () => {
        render(<WarehouseDrawer open onOpenChange={vi.fn()} initialData={central} />)
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Archivar" })).toBeInTheDocument()
    })

    it("archivada: el ⋮ ofrece Restaurar", () => {
        render(<WarehouseDrawer open onOpenChange={vi.fn()} initialData={{ ...central, is_active: false }} />)
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Restaurar" })).toBeInTheDocument()
    })

    it("guardar envía el payload y cierra", async () => {
        const onOpenChange = vi.fn()
        render(<WarehouseDrawer open onOpenChange={onOpenChange} initialData={central} />)
        fireEvent.change(screen.getByPlaceholderText("Ej: Bodega Central"), { target: { value: "Central Norte" } })
        await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" })) })
        await waitFor(() => expect(m.save).toHaveBeenCalledWith({ id: 5, payload: { name: "Central Norte", code: "BOD-01", address: "" } }))
        expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    it("sin permiso: campos deshabilitados y aviso", () => {
        m.can.mockReturnValue(false)
        render(<WarehouseDrawer open onOpenChange={vi.fn()} initialData={central} />)
        expect(screen.getByText("No tienes permiso para editar bodega")).toBeInTheDocument()
        expect(screen.getByPlaceholderText("Ej: Bodega Central")).toBeDisabled()
    })

    it("sin permiso: Archivar visible pero deshabilitado con su motivo", () => {
        m.can.mockReturnValue(false)
        render(<WarehouseDrawer open onOpenChange={vi.fn()} initialData={central} />)
        openMenu()
        expect(screen.getByRole("menuitem", { name: /Archivar/ })).toHaveAttribute("aria-disabled", "true")
    })

    it("archivar desde el ⋮ confirma, llama archiveWarehouse y el ⋮ pasa a Restaurar", async () => {
        const { rerender } = render(<WarehouseDrawer open onOpenChange={vi.fn()} initialData={central} />)
        openMenu()
        fireEvent.click(screen.getByRole("menuitem", { name: "Archivar" }))
        expect(screen.getByText("Archivar bodega")).toBeInTheDocument()
        await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Archivar" })) })
        await waitFor(() => expect(m.archive).toHaveBeenCalledWith({ id: 5, is_active: false }))
        rerender(<WarehouseDrawer open onOpenChange={vi.fn()} initialData={{ ...central, is_active: false }} />)
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Restaurar" })).toBeInTheDocument()
    })
})
