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

    it("con el campo vacío ofrece solo las acciones", () => {
        expect(titles(operator, "")).toEqual(["Nueva orden de trabajo"])
    })
})
