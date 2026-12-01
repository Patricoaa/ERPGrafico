import { renderHook } from "@testing-library/react"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { resolveEntityDrawerMode } from "../resolveEntityDrawerMode"
import { useEntityDrawerMode } from "../useEntityDrawerMode"
import type { EditLock } from "@/lib/edit-policy"

const auth = vi.hoisted(() => ({ can: vi.fn<(permission: string) => boolean>(() => true) }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: auth.can }) }))

const base = { archetype: "catalog" as const, hasRecord: true, recordPending: false, canChange: true, lock: null, entityTitle: "Bodega" }
const locked: EditLock = { locked: true, code: "posted", reason: "Tiene efectos contables.", mutable_fields: ["notes"], deletable: false, delete_reason: null }

describe("resolveEntityDrawerMode", () => {
    it("sin registro → create", () => {
        expect(resolveEntityDrawerMode({ ...base, hasRecord: false })).toMatchObject({ mode: "create", readOnly: false, lockReason: null })
    })
    it("record y ledger → view siempre; ledger sin motivo", () => {
        expect(resolveEntityDrawerMode({ ...base, archetype: "record", recordLockReason: "Registro importado desde TUU" }))
            .toMatchObject({ mode: "view", readOnly: true, lockReason: "Registro importado desde TUU", editableFields: [] })
        expect(resolveEntityDrawerMode({ ...base, archetype: "ledger" })).toMatchObject({ mode: "view", lockReason: null })
    })
    it("sin permiso → view con motivo, sin campos editables aunque haya lock", () => {
        expect(resolveEntityDrawerMode({ ...base, canChange: false, lock: locked }))
            .toMatchObject({ mode: "view", lockReason: "No tienes permiso para editar bodega", editableFields: [] })
    })
    it("bloqueado por política → view con el motivo del backend y mutable_fields", () => {
        expect(resolveEntityDrawerMode({ ...base, lock: locked }))
            .toMatchObject({ mode: "view", readOnly: true, lockReason: "Tiene efectos contables.", editableFields: ["notes"] })
    })
    it("sin bloqueo → edit", () => {
        expect(resolveEntityDrawerMode({ ...base, lock: { ...locked, locked: false, mutable_fields: [] } }))
            .toMatchObject({ mode: "edit", readOnly: false })
    })
    it("detalle pendiente → readOnly y pending, sin motivo", () => {
        expect(resolveEntityDrawerMode({ ...base, recordPending: true }))
            .toMatchObject({ mode: "edit", readOnly: true, pending: true, lockReason: null, editableFields: [] })
    })
    it("lo que no depende del detalle se resuelve antes de esperarlo: permiso, record y ledger", () => {
        expect(resolveEntityDrawerMode({ ...base, recordPending: true, canChange: false }))
            .toMatchObject({ mode: "view", pending: false, lockReason: "No tienes permiso para editar bodega" })
        expect(resolveEntityDrawerMode({ ...base, recordPending: true, archetype: "ledger" }))
            .toMatchObject({ mode: "view", pending: false })
        expect(resolveEntityDrawerMode({ ...base, recordPending: true, archetype: "record", recordLockReason: "Importado" }))
            .toMatchObject({ mode: "view", pending: false, lockReason: "Importado" })
    })
})

describe("useEntityDrawerMode", () => {
    beforeEach(() => { auth.can.mockReset() })

    it("pregunta por el permiso declarado en el registry", () => {
        auth.can.mockReturnValue(true)
        const { result } = renderHook(() => useEntityDrawerMode("inventory.warehouse", { id: 1 }, { archetype: "catalog", recordPending: false }))
        expect(auth.can).toHaveBeenCalledWith("inventory.change_warehouse")
        expect(result.current.mode).toBe("edit")
    })
    it("sin permiso → view", () => {
        auth.can.mockReturnValue(false)
        const { result } = renderHook(() => useEntityDrawerMode("inventory.warehouse", { id: 1 }, { archetype: "catalog", recordPending: false }))
        expect(result.current).toMatchObject({ mode: "view", lockReason: "No tienes permiso para editar bodega" })
    })
    it("deriva el permiso del label cuando el registry no lo declara", () => {
        auth.can.mockReturnValue(true)
        renderHook(() => useEntityDrawerMode("inventory.attribute", { id: 1 }, { archetype: "catalog", recordPending: false }))
        expect(auth.can).toHaveBeenCalledWith("inventory.change_attribute")
    })
    it("lee edit_lock del registro", () => {
        auth.can.mockReturnValue(true)
        const { result } = renderHook(() => useEntityDrawerMode("inventory.uom", { id: 1, edit_lock: locked }, { archetype: "catalog", recordPending: false }))
        expect(result.current).toMatchObject({ mode: "view", lockReason: "Tiene efectos contables.", editableFields: ["notes"] })
    })
})
