import { describe, expect, it } from "vitest"
import { render, screen } from "@testing-library/react"
import { CMYK_ACCENT, TabBar } from "../TabBar"

/** ADR-0243 (P1-5): la tinta por posición solo pinta la barra; el texto nunca depende de la posición. */
describe("CMYK_ACCENT", () => {
    it("ninguna posición tiñe el texto con cian, magenta o amarillo", () => {
        for (const accent of CMYK_ACCENT) {
            for (const key of ["text", "activeText", "openText", "hoverText"] as const) {
                expect(accent[key]).toMatch(/text-foreground$/)
            }
        }
    })

    it("la barra sí conserva las cuatro tintas", () => {
        expect(CMYK_ACCENT.map((a) => a.bar)).toEqual(["bg-cyan", "bg-magenta", "bg-yellow", "bg-foreground"])
    })
})

/** La pestaña activa no tiene relleno: la insignia trae su propio fondo, opuesto a su texto en ambos temas. */
describe("insignia de la pestaña activa", () => {
    it.each(["underline", "folder"] as const)("en %s usa el par sólido primary / primary-foreground", (variant) => {
        render(<TabBar items={[{ value: "a", label: "Tareas", badge: 4 }]} value="a" onValueChange={() => {}} variant={variant}>x</TabBar>)
        const classes = screen.getByText("4").className.split(/\s+/)
        expect(classes).toContain("group-data-[state=active]:bg-primary")
        expect(classes).toContain("group-data-[state=active]:text-primary-foreground")
    })
})
