import { describe, expect, it } from "vitest"
import { getHomeUrl, getModuleDefaultUrl } from "../module-registry"

const homeWith = (...granted: string[]) => getHomeUrl((permission) => granted.includes(permission))
const view = (...modules: string[]) => modules.map((id) => `${id}.view_dashboard_${id}`)

/** ADR-0242. Los permisos copian los de los puestos sembrados en `backend/core/rbac/seed.py`. */
describe("getHomeUrl", () => {
    it.each([
        ["producción", "production", [...view("inventory", "production"), "production.change_workorder"]],
        ["bodega", "inventory", [...view("sales", "inventory", "production"), "inventory.add_stockmove", "sales.add_saleorder"]],
        ["ventas", "sales", [...view("sales", "inventory", "contacts"), "sales.add_saleorder", "treasury.add_treasurymovement"]],
        ["administración y finanzas", "accounting", [...view("accounting", "hr", "contacts"), "accounting.add_journalentry", "treasury.add_treasurymovement"]],
        ["tesorería", "treasury", [...view("treasury"), "treasury.add_treasurymovement"]],
        ["RR. HH.", "hr", [...view("hr"), "hr.add_employee"]],
        ["administración del sistema", "security", ["core.view_user"]],
    ])("%s empieza en %s", (_role, moduleId, granted) => {
        expect(homeWith(...granted)).toBe(getModuleDefaultUrl(moduleId))
    })

    it("envía a producción a quien puede todo", () => {
        expect(getHomeUrl(() => true)).toBe(getModuleDefaultUrl("production"))
    })

    it("usa el primer módulo visible cuando solo se puede consultar", () => {
        expect(homeWith(...view("contacts", "finances"))).toBe(getModuleDefaultUrl("finances"))
    })

    it("no elige un módulo que no se puede abrir, aunque haya permiso de escritura", () => {
        expect(homeWith("production.change_workorder", ...view("hr"))).toBe(getModuleDefaultUrl("hr"))
    })

    it("devuelve null sin acceso a ningún módulo", () => {
        expect(homeWith()).toBeNull()
    })
})
