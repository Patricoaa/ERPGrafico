import { describe, expect, it } from "vitest"
import { searchDestinations } from "../search-destinations"

const can = (...granted: string[]) => (permission: string) => granted.includes(permission)
const titles = (...args: Parameters<typeof searchDestinations>) => searchDestinations(...args).map((d) => d.title)

describe("searchDestinations (Ctrl K, ADR-0246)", () => {
    const operator = can("production.view_dashboard_production", "production.add_workorder")

    it("«ot» encuentra la acción de crear una orden de trabajo", () => {
        expect(titles(operator, "ot")).toContain("Nueva orden de trabajo")
    })

    it("ignora acentos y mayúsculas", () => {
        expect(titles(operator, "PRODUCCIÓN")).toEqual(expect.arrayContaining(["Nueva orden de trabajo", "Producción"]))
    })

    it("no ofrece pantallas ni acciones sin permiso", () => {
        const none = can("hr.view_dashboard_hr")
        expect(titles(none, "ot")).toEqual([])
        expect(titles(none, "producción")).toEqual([])
        expect(titles(none, "recursos")).toEqual(["RRHH"])
    })

    it("ofrece «Hoy» solo a quien tiene bloques de trabajo (P2-4)", () => {
        expect(titles(operator, "hoy")).toEqual(["Hoy"])
        expect(titles(can("hr.view_dashboard_hr"), "hoy")).toEqual([])
    })

    it("llega a las pantallas internas de los módulos visibles", () => {
        const seller = can("sales.view_dashboard_sales", "treasury.view_dashboard_treasury")
        expect(searchDestinations(seller, "despachos")).toEqual([expect.objectContaining({ title: "Despachos y Devoluciones", href: "/sales/dtes/fulfillment", context: "Ventas" })])
        expect(titles(seller, "conciliacion")).toEqual(["Conciliación Bancaria"])
        expect(titles(can("hr.view_dashboard_hr"), "despachos")).toEqual([])
    })

    it("no repite una pestaña cuya primera subpestaña es la misma pantalla", () => {
        const all = searchDestinations(() => true, "catalogo")
        expect(all.map((d) => d.href)).toEqual(["/inventory/products"])
    })

    it("cada destino tiene un id único (es la key de la fila)", () => {
        for (const q of ["a", "c", "d", "m", "r", "s"]) {
            const ids = searchDestinations(() => true, q).map((d) => d.id)
            expect(new Set(ids).size).toBe(ids.length)
        }
    })

    it("con el campo vacío ofrece solo las acciones", () => {
        expect(titles(operator, "")).toEqual(["Nueva orden de trabajo"])
    })
})
