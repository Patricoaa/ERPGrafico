import { describe, expect, it } from "vitest"
import { findFieldContainers } from "./formContainers"

const wrap = (jsx: string) => `export function F() {\n  return (\n${jsx}\n  )\n}\n`

describe("findFieldContainers", () => {
    it("space-y-6 alrededor de un LabeledInput es un contenedor fuera de la escala", () => {
        const c = findFieldContainers(wrap(`<div className="space-y-6"><LabeledInput label="a" /></div>`))
        expect(c).toHaveLength(1)
        expect(c[0].offenders).toEqual(["space-y-6"])
        expect(c[0].line).toBeGreaterThan(0)
    })

    it("space-y-4 y space-y-8 con campos están en la escala", () => {
        const c = findFieldContainers(wrap(`<div className="space-y-4"><LabeledSelect /></div>`))
        expect(c).toHaveLength(1)
        expect(c[0].offenders).toEqual([])
        expect(findFieldContainers(wrap(`<div className="space-y-8"><LabeledSwitch /></div>`))[0].offenders).toEqual([])
    })

    it("un flex con gap-2 y botones, sin Labeled*, no es un contenedor de campos", () => {
        expect(findFieldContainers(wrap(`<div className="flex gap-2"><button /></div>`))).toEqual([])
        expect(findFieldContainers(wrap(`<div className="space-y-6"><button /></div>`))).toEqual([])
    })

    it("grid con gap-6 y LabeledSelect marca gap-6", () => {
        const c = findFieldContainers(wrap(`<div className="grid grid-cols-2 gap-6"><LabeledSelect /></div>`))
        expect(c[0].offenders).toEqual(["gap-6"])
    })

    it("grid-cols fuera de 1 a 4 se marca, también con prefijo responsive", () => {
        const c = findFieldContainers(wrap(`<div className="grid grid-cols-1 md:grid-cols-6 gap-4"><LabeledInput /></div>`))
        expect(c[0].offenders).toEqual(["md:grid-cols-6"])
    })

    it("flex-col con gap-3 y campos es un contenedor; flex-col sin campos no", () => {
        expect(findFieldContainers(wrap(`<div className="flex flex-col gap-3"><LabeledInput /></div>`))[0].offenders).toEqual(["gap-3"])
        expect(findFieldContainers(wrap(`<div className="flex flex-col gap-3"><span /></div>`))).toEqual([])
    })

    it("lee cn(...) y plantillas con literales", () => {
        const c = findFieldContainers(wrap(`<div className={cn("grid grid-cols-2", open && "gap-6")}><LabeledInput /></div>`))
        expect(c[0].offenders).toEqual(["gap-6"])
    })

    it("un Labeled* profundo, dentro de un render prop, cuenta", () => {
        const c = findFieldContainers(wrap(`<div className="space-y-6"><FormField render={({ field }) => (<LabeledInput {...field} />)} /></div>`))
        expect(c).toHaveLength(1)
    })

    it("un contenedor anidado dentro de otro se cuenta por separado", () => {
        const c = findFieldContainers(wrap(`<div className="space-y-6"><div className="grid grid-cols-2 gap-6"><LabeledInput /></div></div>`))
        expect(c.map((x) => x.offenders)).toEqual([["space-y-6"], ["gap-6"]])
    })

    it("reconoce AccountField, selectores y FormControl como campos", () => {
        for (const field of ["AccountField", "TreasuryAccountSelector", "AdvancedContactSelector", "PeriodValidationDateInput", "FormControl"]) {
            expect(findFieldContainers(wrap(`<div className="space-y-6"><${field} /></div>`)), field).toHaveLength(1)
        }
    })

    it("reconoce un Labeled* importado con alias", () => {
        const src = `import { LabeledInput as LI } from "@/components/shared"\n` + wrap(`<div className="space-y-6"><LI label="a" /></div>`)
        expect(findFieldContainers(src)).toHaveLength(1)
    })

    it("space-y-1.5, gap-2.5 y valores arbitrarios están fuera de la escala", () => {
        expect(findFieldContainers(wrap(`<div className="space-y-1.5"><LabeledInput /></div>`))[0].offenders).toEqual(["space-y-1.5"])
        expect(findFieldContainers(wrap(`<div className="grid gap-2.5"><LabeledInput /></div>`))[0].offenders).toEqual(["gap-2.5"])
        expect(findFieldContainers(wrap(`<div className="grid gap-[18px]"><LabeledInput /></div>`))[0].offenders).toEqual(["gap-[18px]"])
    })

    it("grid o flex con gap sin grid-cols/flex-col también son contenedores", () => {
        expect(findFieldContainers(wrap(`<div className="grid gap-6"><LabeledInput /></div>`))[0].offenders).toEqual(["gap-6"])
        expect(findFieldContainers(wrap(`<div className="flex gap-6"><LabeledInput /></div>`))[0].offenders).toEqual(["gap-6"])
        expect(findFieldContainers(wrap(`<div className="flex gap-4"><LabeledInput /></div>`))[0].offenders).toEqual([])
    })

    it("un envoltorio de página lejos de los campos no es contenedor de campos", () => {
        const deep = wrap(`<div className="space-y-6"><Card><CardContent><section><div><LabeledInput /></div></section></CardContent></Card></div>`)
        expect(findFieldContainers(deep).filter((c) => c.classes.includes("space-y-6"))).toEqual([])
    })

    it("grid-cols-12 está en la escala (páginas)", () => {
        expect(findFieldContainers(wrap(`<div className="grid grid-cols-12 gap-4"><LabeledInput /></div>`))[0].offenders).toEqual([])
    })
})
