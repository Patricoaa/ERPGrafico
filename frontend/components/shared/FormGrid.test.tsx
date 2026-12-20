import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { FormGrid, formGridItemClasses } from "./FormGrid"

/** Lee `col-span-N` del tramo base, `@[22rem]:` y `@md:`/`@3xl:` de una lista de clases. */
function spans(classes: string, prefix: string | null): number | null {
    const re = new RegExp(`(?:^| )${prefix ? `${prefix.replace("[", "\\[").replace("]", "\\]")}:` : ""}col-span-(\\d+)(?= |$)`)
    const m = re.exec(classes)
    return m ? Number(m[1]) : null
}

describe("FormGrid", () => {
    it("es un contenedor de consulta con grilla de 4 columnas por defecto y gap de campos", () => {
        render(<FormGrid data-testid="g"><FormGrid.Item>a</FormGrid.Item></FormGrid>)
        const root = screen.getByTestId("g")
        expect(root).toHaveClass("@container", "min-w-0")
        const grid = root.firstElementChild as HTMLElement
        expect(grid).toHaveClass("grid", "grid-cols-1", "@[22rem]:grid-cols-2", "@md:grid-cols-4", "gap-form-field")
    })

    it("columns={12} colapsa a 4 columnas bajo @3xl", () => {
        render(<FormGrid columns={12} data-testid="g"><FormGrid.Item span={4}>a</FormGrid.Item></FormGrid>)
        const grid = screen.getByTestId("g").firstElementChild as HTMLElement
        expect(grid).toHaveClass("grid-cols-4", "@3xl:grid-cols-12", "gap-form-field")
    })

    it("Item sin span es de ancho completo y no se deja ensanchar (min-w-0)", () => {
        render(<FormGrid><FormGrid.Item data-testid="i">a</FormGrid.Item></FormGrid>)
        const item = screen.getByTestId("i")
        expect(item).toHaveClass("min-w-0", "col-span-1", "@[22rem]:col-span-2", "@md:col-span-4")
    })

    it("en 4 columnas, span a 2 columnas es ceil(span / 2) y a 1 columna es 1", () => {
        for (const span of [1, 2, 3, 4] as const) {
            const c = formGridItemClasses(4, span)
            expect(spans(c, null), `base span=${span}`).toBe(1)
            expect(spans(c, "@[22rem]"), `@[22rem] span=${span}`).toBe(Math.ceil(span / 2))
            expect(spans(c, "@md"), `@md span=${span}`).toBe(span)
        }
    })

    it("en 12 columnas, span a 4 columnas es ceil(span / 3) y desde @3xl es span", () => {
        for (let span = 1; span <= 12; span++) {
            const c = formGridItemClasses(12, span as 1)
            expect(spans(c, null), `base span=${span}`).toBe(Math.ceil(span / 3))
            expect(spans(c, "@3xl"), `@3xl span=${span}`).toBe(span)
        }
    })

    it('"full" ocupa todas las columnas de cada tramo', () => {
        expect(spans(formGridItemClasses(12, "full"), null)).toBe(4)
        expect(spans(formGridItemClasses(12, "full"), "@3xl")).toBe(12)
        expect(spans(formGridItemClasses(4, "full"), "@[22rem]")).toBe(2)
        expect(spans(formGridItemClasses(4, "full"), "@md")).toBe(4)
    })

    it("no reordena: ninguna clase order-*", () => {
        for (const c of [formGridItemClasses(4, 2), formGridItemClasses(12, 6), formGridItemClasses(12, "full")]) {
            expect(c).not.toMatch(/order-/)
        }
    })

    it("un span que no cabe en 4 columnas se trata como ancho completo y avisa", () => {
        const c = formGridItemClasses(4, 7 as 4)
        expect(spans(c, "@md")).toBe(4)
    })
})
