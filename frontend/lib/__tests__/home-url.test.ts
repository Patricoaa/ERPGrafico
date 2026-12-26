import { describe, expect, it } from "vitest"
import { getHomeUrl, getModuleDefaultUrl, TODAY_URL } from "../module-registry"

const homeWith = (...granted: string[]) => getHomeUrl((permission) => granted.includes(permission))
const view = (...modules: string[]) => modules.map((id) => `${id}.view_dashboard_${id}`)

/**
 * ADR-0242 y ADR-0246. Los permisos copian los de los puestos sembrados en `backend/core/rbac/seed.py`.
 * Quien tiene bloques de trabajo (producción, ventas, tesorería) empieza en «Hoy»; el resto, en su módulo.
 */
describe("getHomeUrl", () => {
    it.each([
        ["producción", [...view("inventory", "production"), "production.change_workorder"]],
        ["bodega", [...view("sales", "inventory", "production"), "inventory.add_stockmove", "sales.add_saleorder"]],
        ["ventas", [...view("sales", "inventory", "contacts"), "sales.add_saleorder", "treasury.add_treasurymovement"]],
        ["tesorería", [...view("treasury"), "treasury.add_treasurymovement"]],
    ])("%s empieza en «Hoy»", (_role, granted) => {
        expect(homeWith(...granted)).toBe(TODAY_URL)
    })

    it.each([
        ["administración y finanzas", "accounting", [...view("accounting", "hr", "contacts"), "accounting.add_journalentry"]],
        ["RR. HH.", "hr", [...view("hr"), "hr.add_employee"]],
        ["administración del sistema", "security", ["core.view_user"]],
    ])("%s empieza en %s", (_role, moduleId, granted) => {
        expect(homeWith(...granted)).toBe(getModuleDefaultUrl(moduleId))
    })

    it("envía a «Hoy» a quien puede todo", () => {
        expect(getHomeUrl(() => true)).toBe(TODAY_URL)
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
