import { describe, expect, it } from "vitest"
import { todayBlocks } from "../today-blocks"

const can = (...granted: string[]) => (permission: string) => granted.includes(permission)

describe("todayBlocks (ADR-0246)", () => {
    it("no hay «Hoy» sin ningún bloque de trabajo", () => {
        expect(todayBlocks(can())).toEqual([])
        expect(todayBlocks(can("accounting.view_dashboard_accounting", "hr.view_dashboard_hr"))).toEqual([])
    })

    it("el operador ve su trabajo y su bandeja, no el dinero", () => {
        expect(todayBlocks(can("production.view_dashboard_production"))).toEqual(["work", "decisions"])
    })

    it("ventas ve la bandeja y lo por facturar", () => {
        expect(todayBlocks(can("sales.view_dashboard_sales"))).toEqual(["decisions", "billing"])
    })

    it("gerencia ve todos los bloques", () => {
        expect(todayBlocks(() => true)).toEqual(["work", "decisions", "billing", "cash"])
    })
})
