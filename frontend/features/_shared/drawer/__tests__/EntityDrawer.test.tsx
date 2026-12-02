import { render, screen } from "@testing-library/react"
import { describe, it, expect, vi, beforeEach } from "vitest"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import type { EditLock } from "@/lib/edit-policy"
import { EntityDrawer, type EntityDrawerContext } from "../EntityDrawer"
import { relationsTab } from "../EntityDrawerTabs"

const auth = vi.hoisted(() => ({ can: vi.fn<(permission: string) => boolean>(() => true) }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: auth.can }) }))
vi.mock("@/features/comments", () => ({
    EntitySidebar: () => <button type="button">Comentarios</button>,
    auditTypeForLabel: (label: string) => (label === "inventory.warehouse" ? "warehouse" : null),
}))
vi.mock("@/features/documents", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/features/documents")>()),
    DocumentRelationsTab: () => <div>Relaciones del registro</div>,
}))

const lockedNotes: EditLock = { locked: true, code: "posted", reason: "Tiene efectos contables.", mutable_fields: ["notes"], deletable: false, delete_reason: null }
const wh: { id: number; code: string; name: string; edit_lock?: EditLock } = { id: 3, code: "BOD-01", name: "Central" }
const base = { label: "inventory.warehouse", open: true, onOpenChange: vi.fn() }
const nameInput = <input aria-label="Nombre" />

describe("EntityDrawer — marco (ADR-0170)", () => {
    beforeEach(() => { auth.can.mockReset(); auth.can.mockReturnValue(true) })

    it("catalog sin registro: creación sin riel ni ⋮, pie «Crear Bodega»", () => {
        render(<EntityDrawer {...base} archetype="catalog" form={{ id: "warehouse-form" }}>{nameInput}</EntityDrawer>)
        expect(screen.getByText("Nueva Bodega")).toBeInTheDocument()
        expect(screen.queryByText("Comentarios")).toBeNull()
        expect(screen.queryByRole("button", { name: "Acciones" })).toBeNull()
        const submit = screen.getByRole("button", { name: "Crear Bodega" })
        expect(submit).toHaveAttribute("type", "submit")
        expect(submit).toHaveAttribute("form", "warehouse-form")
    })

    it("catalog con registro y permiso: editable, con riel y «Guardar cambios»", () => {
        render(<EntityDrawer {...base} archetype="catalog" record={wh} form={{ id: "warehouse-form" }}>{nameInput}</EntityDrawer>)
        expect(screen.getByLabelText("Nombre")).toBeEnabled()
        expect(screen.getByText("Comentarios")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeEnabled()
    })

    it("sin permiso: aviso, campos deshabilitados, sin pie y comentarios activos", () => {
        auth.can.mockReturnValue(false)
        render(<EntityDrawer {...base} archetype="catalog" record={wh} form={{ id: "warehouse-form" }}>{nameInput}</EntityDrawer>)
        expect(screen.getByText("No tienes permiso para editar bodega")).toBeInTheDocument()
        expect(screen.getByLabelText("Nombre")).toBeDisabled()
        expect(screen.queryByRole("button", { name: "Guardar cambios" })).toBeNull()
        expect(screen.getByRole("button", { name: "Comentarios" })).toBeEnabled()
    })

    it("bloqueado con notas editables: el formulario decide por campo y hay pie", () => {
        let ctx: EntityDrawerContext | null = null
        render(
            <EntityDrawer {...base} archetype="catalog" record={{ ...wh, edit_lock: lockedNotes }} form={{ id: "f", fields: ["name", "notes"] }}>
                {(c) => { ctx = c; return <input aria-label="Notas" disabled={!c.isFieldEditable("notes")} /> }}
            </EntityDrawer>,
        )
        expect(screen.getByText("Tiene efectos contables.")).toBeInTheDocument()
        expect(ctx!.isFieldEditable("notes")).toBe(true)
        expect(ctx!.isFieldEditable("name")).toBe(false)
        expect(screen.getByLabelText("Notas")).toBeEnabled()
        expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeInTheDocument()
    })

    it("bloqueado sin campos editables en el formulario: sin pie", () => {
        render(
            <EntityDrawer {...base} archetype="catalog" record={{ ...wh, edit_lock: lockedNotes }} form={{ id: "f", fields: ["name"] }}>
                {nameInput}
            </EntityDrawer>,
        )
        expect(screen.getByText("Tiene efectos contables.")).toBeInTheDocument()
        expect(screen.getByLabelText("Nombre")).toBeDisabled()
        expect(screen.queryByRole("button", { name: "Guardar cambios" })).toBeNull()
    })

    it("detalle pendiente: campos y submit deshabilitados, sin aviso", () => {
        render(<EntityDrawer {...base} archetype="catalog" record={wh} recordPending form={{ id: "f" }}>{nameInput}</EntityDrawer>)
        expect(screen.getByLabelText("Nombre")).toBeDisabled()
        expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeDisabled()
        expect(screen.queryByText(/No tienes permiso|efectos contables/)).toBeNull()
    })

    it("sin permiso y detalle pendiente: aviso de permiso y sin pie desde el primer render", () => {
        auth.can.mockReturnValue(false)
        render(<EntityDrawer {...base} archetype="catalog" record={wh} recordPending form={{ id: "f" }}>{nameInput}</EntityDrawer>)
        expect(screen.getByText("No tienes permiso para editar bodega")).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: "Guardar cambios" })).toBeNull()
    })

    it("con acciones muestra el menú ⋮", () => {
        render(
            <EntityDrawer {...base} archetype="catalog" record={wh}
                actions={[{ id: "archive", label: "Archivar", onClick: vi.fn(), destructive: true }, { id: "dup", label: "Duplicar", onClick: vi.fn() }]}>
                {nameInput}
            </EntityDrawer>,
        )
        expect(screen.getByRole("button", { name: "Acciones" })).toBeInTheDocument()
    })

    it("ledger: sin riel ni pie", () => {
        render(<EntityDrawer {...base} archetype="ledger" record={wh} form={{ id: "f" }}>{nameInput}</EntityDrawer>)
        expect(screen.queryByText("Comentarios")).toBeNull()
        expect(screen.queryByRole("button", { name: /Guardar|Crear/ })).toBeNull()
    })

    it("Tabs en vista: solo las pestañas de formulario quedan deshabilitadas", () => {
        auth.can.mockReturnValue(false)
        render(
            <EntityDrawer {...base} archetype="master" record={wh} form={{ id: "warehouse-form" }}>
                <EntityDrawer.Tabs
                    defaultTab="datos"
                    tabs={[
                        { value: "datos", label: "Datos", form: true, forceMount: true, content: nameInput },
                        { value: "resumen", label: "Resumen", forceMount: true, content: <Button type="button">Abrir movimiento</Button> },
                    ]}
                />
            </EntityDrawer>,
        )
        expect(screen.getByLabelText("Nombre")).toBeDisabled()
        expect(screen.getByRole("button", { name: "Abrir movimiento", hidden: true })).toBeEnabled()
    })

    it("estados de carga y error", () => {
        const { rerender } = render(<EntityDrawer {...base} archetype="catalog" record={wh} isLoading>{nameInput}</EntityDrawer>)
        expect(screen.getByLabelText("Cargando bodega")).toBeInTheDocument()
        rerender(<EntityDrawer {...base} archetype="catalog" record={wh} error={new Error("boom")}>{nameInput}</EntityDrawer>)
        expect(screen.getByText(/No se pudo cargar bodega/)).toBeInTheDocument()
    })

    it("boundary screen: sin overlay por defecto; con showOverlay lo muestra", () => {
        const { unmount } = render(<EntityDrawer {...base} archetype="catalog" boundary="screen" form={{ id: "f" }}>{nameInput}</EntityDrawer>)
        expect(document.querySelector('[data-slot="sheet-overlay"]')).toBeNull()
        unmount()
        render(<EntityDrawer {...base} archetype="catalog" boundary="screen" showOverlay form={{ id: "f" }}>{nameInput}</EntityDrawer>)
        expect(document.querySelector('[data-slot="sheet-overlay"]')).not.toBeNull()
    })

    it("relationsTab usa el padding global de las pestañas (sin noPadding manual)", () => {
        expect(relationsTab("inventory.warehouse", 3).noPadding).toBeFalsy()
        render(
            <QueryClientProvider client={new QueryClient()}>
                <EntityDrawer {...base} archetype="master" record={wh}>
                    <EntityDrawer.Tabs tabs={[{ ...relationsTab("inventory.warehouse", 3), content: <div>Relaciones del registro</div> }]} />
                </EntityDrawer>
            </QueryClientProvider>,
        )
        const panel = screen.getByText("Relaciones del registro").closest('[role="tabpanel"]')
        expect(panel?.className).toContain("p-drawer-body")
    })

    it("master sin form (ficha de lectura): sin permiso no muestra el aviso de edición", () => {
        auth.can.mockReturnValue(false)
        render(<EntityDrawer {...base} archetype="master" record={wh}><div>Resumen</div></EntityDrawer>)
        expect(screen.queryByText("No tienes permiso para editar bodega")).toBeNull()
        expect(screen.getByText("Resumen")).toBeInTheDocument()
    })

    it("form.disabled deshabilita el botón de guardar (bloqueo propio del drawer)", () => {
        render(<EntityDrawer {...base} archetype="catalog" record={wh} form={{ id: "warehouse-form", disabled: true }}>{nameInput}</EntityDrawer>)
        expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeDisabled()
    })

    it("form.lockFields deshabilita los campos aunque el registro sea editable", () => {
        render(<EntityDrawer {...base} archetype="catalog" record={wh} form={{ id: "warehouse-form", lockFields: true }}>{nameInput}</EntityDrawer>)
        expect(screen.getByLabelText("Nombre")).toBeDisabled()
    })
})
