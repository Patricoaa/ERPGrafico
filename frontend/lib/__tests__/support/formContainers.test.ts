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

    it("desde la fase 1 también space-y-4 y space-y-8 son manuales: se usa FormStack", () => {
        const c = findFieldContainers(wrap(`<div className="space-y-4"><LabeledSelect /></div>`))
        expect(c).toHaveLength(1)
        expect(c[0].offenders).toEqual(["space-y-4"])
        expect(findFieldContainers(wrap(`<div className="space-y-8"><LabeledSwitch /></div>`))[0].offenders).toEqual(["space-y-8"])
    })

    it("un contenedor que ya es FormStack o FormGrid no tiene clases de espaciado que marcar", () => {
        expect(findFieldContainers(wrap(`<FormStack><LabeledInput /></FormStack>`))).toEqual([])
        expect(findFieldContainers(wrap(`<FormGrid><FormGrid.Item><LabeledInput /></FormGrid.Item></FormGrid>`))).toEqual([])
    })

    it("un flex con gap-2 y botones, sin Labeled*, no es un contenedor de campos", () => {
        expect(findFieldContainers(wrap(`<div className="flex gap-2"><button /></div>`))).toEqual([])
        expect(findFieldContainers(wrap(`<div className="space-y-6"><button /></div>`))).toEqual([])
    })

    it("grid con gap-6 y LabeledSelect marca gap-6", () => {
        const c = findFieldContainers(wrap(`<div className="grid grid-cols-2 gap-6"><LabeledSelect /></div>`))
        expect(c[0].offenders).toEqual(["grid-cols-2", "gap-6"])
    })

    it("grid-cols con prefijo responsive también se marca se marca, también con prefijo responsive", () => {
        const c = findFieldContainers(wrap(`<div className="grid grid-cols-1 md:grid-cols-6 gap-4"><LabeledInput /></div>`))
        expect(c[0].offenders).toEqual(["grid-cols-1", "md:grid-cols-6", "gap-4"])
    })

    it("flex-col con gap-3 y campos es un contenedor; flex-col sin campos no", () => {
        expect(findFieldContainers(wrap(`<div className="flex flex-col gap-3"><LabeledInput /></div>`))[0].offenders).toEqual(["gap-3"])
        expect(findFieldContainers(wrap(`<div className="flex flex-col gap-3"><span /></div>`))).toEqual([])
    })

    it("lee cn(...) y plantillas con literales", () => {
        const c = findFieldContainers(wrap(`<div className={cn("grid grid-cols-2", open && "gap-6")}><LabeledInput /></div>`))
        expect(c[0].offenders).toEqual(["grid-cols-2", "gap-6"])
    })

    it("un Labeled* profundo, dentro de un render prop, cuenta", () => {
        const c = findFieldContainers(wrap(`<div className="space-y-6"><FormField render={({ field }) => (<LabeledInput {...field} />)} /></div>`))
        expect(c).toHaveLength(1)
    })

    it("un contenedor anidado dentro de otro se cuenta por separado", () => {
        const c = findFieldContainers(wrap(`<div className="space-y-6"><div className="grid grid-cols-2 gap-6"><LabeledInput /></div></div>`))
        expect(c.map((x) => x.offenders)).toEqual([["space-y-6"], ["grid-cols-2", "gap-6"]])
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
        expect(findFieldContainers(wrap(`<div className="flex gap-4"><LabeledInput /></div>`))[0].offenders).toEqual(["gap-4"])
    })

    it("un control variant=\"inline\" es de celda, no un campo: no hace contenedor de campos", () => {
        expect(findFieldContainers(wrap(`<div className="flex items-center gap-2"><Icon /><LabeledSelect variant="inline" /></div>`))).toEqual([])
        expect(findFieldContainers(wrap(`<div className="flex items-center gap-2"><Icon /><LabeledSelect variant="standalone" /></div>`))).toHaveLength(1)
    })

    it("una fila flex con un campo y un botón al lado no es un contenedor de campos (§1: campo + control auxiliar)", () => {
        expect(findFieldContainers(wrap(`<div className="flex items-end gap-2"><LabeledInput /><Button /></div>`))).toEqual([])
        expect(findFieldContainers(wrap(`<div className="flex gap-2"><LabeledInput /><NotchedButton /></div>`))).toEqual([])
    })

    it("la excepción campo + botón no cubre filas de campos ni apilados en columna", () => {
        expect(findFieldContainers(wrap(`<div className="flex gap-4"><LabeledInput /><LabeledSelect /></div>`))).toHaveLength(1)
        expect(findFieldContainers(wrap(`<div className="flex flex-col gap-2"><LabeledInput /><Button /></div>`))).toHaveLength(1)
        expect(findFieldContainers(wrap(`<div className="space-y-2"><LabeledInput /><Button /></div>`))).toHaveLength(1)
    })

    it("un envoltorio de página lejos de los campos no es contenedor de campos", () => {
        const deep = wrap(`<div className="space-y-6"><Card><CardContent><section><div><LabeledInput /></div></section></CardContent></Card></div>`)
        expect(findFieldContainers(deep).filter((c) => c.classes.includes("space-y-6"))).toEqual([])
    })

    it("grid-cols-12 con gap-4 se migra a FormGrid columns={12}", () => {
        expect(findFieldContainers(wrap(`<div className="grid grid-cols-12 gap-4"><LabeledInput /></div>`))[0].offenders).toEqual(["grid-cols-12", "gap-4"])
    })

    it("omite celdas de tabla (<TableCell> y <td>) con controles inline compactos, pero sigue marcando fuera de ellas", () => {
        expect(findFieldContainers(wrap(`<TableCell><div className="flex items-center gap-1"><MaterialSelector /><LabeledSelect /></div></TableCell>`))).toEqual([])
        expect(findFieldContainers(wrap(`<td><FormItem className="space-y-0"><FormControl><AccountSelector /></FormControl></FormItem></td>`))).toEqual([])
        expect(findFieldContainers(wrap(`<div className="flex items-center gap-1"><LabeledInput /><LabeledSelect /></div>`))[0].offenders).toEqual(["gap-1"])
    })
})
