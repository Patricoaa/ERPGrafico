import { describe, expect, it } from "vitest"
import { CMYK_ACCENT } from "../TabBar"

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
