import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { diffBaseline, loadBaseline, writeBaseline, type Baseline } from "./support/baseline"
import { findFieldContainers } from "./support/formContainers"

/**
 * Ritmo de los contenedores de campos en todas las superficies de formulario (ADR-0172 §1 y §5):
 * drawers, modales, wizards, páginas, paneles y formularios sueltos.
 *
 * Un contenedor de campos es un elemento que apila (`space-y-N`), grilla (`grid-cols-N`) o apila en
 * columna con `gap-N` campos (`Labeled*`, `AccountField`, selectores, `FormControl`) a lo sumo a 3 elementos JSX de distancia. Antes de la fase 1 la escala vigente es: entre campos
 * `space-y-4` / `gap-4` (16 px), entre secciones `space-y-8` (32 px), grillas de 1 a 4 columnas (12 en páginas); también fuera de escala `space-y-1.5`, `gap-2.5` y valores arbitrarios.
 * Desde la fase 1 la regla es «solo FormStack / FormGrid»: cualquier `space-y-*`, `gap-*` o `grid-cols-*` en un contenedor de campos cuenta, también los valores de la escala.
 *
 *  - Un incumplimiento que no está en `form-surfaces.baseline.json` falla.
 *  - Uno que ya se corrigió y sigue en el baseline también falla: la lista solo se encoge.
 *  - La fase 4 del ADR-0172 termina cuando el baseline queda vacío.
 *  - Regenerar: `FORM_SURFACES_BASELINE=1 npx vitest run lib/__tests__/form-surfaces.contract.test.ts`.
 *
 * Fuera de alcance: `components/ui/` (primitivas), `features/pos/` (layouts táctiles propios), los
 * componentes `Labeled*` y el interior de celdas de tabla (`<TableCell>`, `<td>`, p. ej. controles
 * inline de `FormLineItemsTable`).
 */

const ROOT = process.cwd()
const BASELINE_FILE = join(ROOT, "lib/__tests__/form-surfaces.baseline.json")
const BASELINE_NAME = "lib/__tests__/form-surfaces.baseline.json"
const SKIP_DIRS = new Set(["node_modules", ".next", "__tests__"])
const SCOPE = ["app", "features", "components"]
const FIELD_OR_FORM = /<(?:Labeled\w+|AccountField|FormControl|\w*Selector|\w*DateInput)\b|<form[\s>]|\bLabeled\w+ as \w+|\bas Labeled/

function collect(dir: string, out: string[] = []): string[] {
    const abs = join(ROOT, dir)
    if (!existsSync(abs)) return out
    for (const entry of readdirSync(abs)) {
        if (SKIP_DIRS.has(entry)) continue
        const rel = join(dir, entry)
        if (statSync(join(ROOT, rel)).isDirectory()) collect(rel, out)
        else if (/\.tsx$/.test(entry) && !/\.(test|spec|stories)\.tsx$/.test(entry)) out.push(rel)
    }
    return out
}

const inScope = (rel: string): boolean =>
    !rel.startsWith("components/ui/") && !rel.startsWith("features/pos/") && !/^components\/shared\/Labeled[A-Za-z]*\.tsx$/.test(rel)

const FILES = SCOPE.flatMap((d) => collect(d)).filter(inScope)
const surfaces = FILES.filter((rel) => FIELD_OR_FORM.test(readFileSync(join(ROOT, rel), "utf8")))

interface Hit { id: string; line: number }
const hits = new Map<string, Hit[]>()
for (const rel of surfaces) {
    const found: Hit[] = []
    for (const container of findFieldContainers(readFileSync(join(ROOT, rel), "utf8"))) {
        for (const offender of container.offenders) found.push({ id: `escala:${offender}`, line: container.line })
    }
    if (found.length) hits.set(rel, found)
}
const current: Baseline = {}
for (const [file, found] of hits) current[file] = found.map((h) => h.id)

describe("superficies de formulario — ritmo de los campos (ADR-0172)", () => {
    it("encuentra las superficies con formularios", () => {
        expect(surfaces.length).toBeGreaterThanOrEqual(100)
    })

    it("cada contenedor de campos usa FormStack / FormGrid o está en el baseline (no se agregan nuevos)", () => {
        if (process.env.FORM_SURFACES_BASELINE === "1") {
            writeBaseline(BASELINE_FILE, current)
            return
        }
        const { added } = diffBaseline(current, loadBaseline(BASELINE_FILE))
        const report = added.map(({ key, id }) => {
            const hit = hits.get(key)?.find((h) => h.id === id)
            const cls = id.replace("escala:", "")
            return `${key}${hit ? `:${hit.line}` : ""}: «${cls}» entre campos se escribe a mano; usa <FormStack> (apilar) o <FormGrid> / <FormGrid.Item span> (columnas) de @/components/shared (ADR-0172)`
        })
        expect(report, "contenedores de campos con espaciado manual; corrígelos (no los agregues al baseline)").toEqual([])
    })

    it("el baseline no tiene entradas que ya se cumplen", () => {
        if (process.env.FORM_SURFACES_BASELINE === "1") return
        const { stale } = diffBaseline(current, loadBaseline(BASELINE_FILE))
        expect(stale.map(({ key, id }) => `${key}: ya se cumple «${id}»; quítalo de ${BASELINE_NAME}`)).toEqual([])
    })

    it("el baseline no tiene archivos que ya no existen", () => {
        const missing = Object.keys(loadBaseline(BASELINE_FILE)).filter((f) => !existsSync(join(ROOT, f)))
        expect(missing.map((f) => `${f}: no existe; quítalo de ${BASELINE_NAME}`)).toEqual([])
    })
})
