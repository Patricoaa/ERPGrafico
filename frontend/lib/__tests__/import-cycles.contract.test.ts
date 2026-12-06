// @vitest-environment node
import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { diffBaseline, loadBaseline, writeBaseline, type Baseline } from "./support/baseline"
import { buildImportGraph, classifyEdges, stronglyConnected, type ImportGraph } from "./support/importGraph"

/**
 * Trinquete de ciclos de importación (ADR-0180, #496). Cada lista solo puede encogerse.
 *
 * - Regenerar tras corregir: `IMPORT_CYCLES_BASELINE=1 npm run test -- import-cycles` y revisar que
 *   el diff solo quite entradas.
 * - Ver las cifras: `IMPORT_CYCLES_REPORT=1 npm run test -- import-cycles`.
 */

/** Una feature solo debería importar features situadas después de ella (ADR-0180). */
const FEATURE_ORDER = [
    "credits", "partners", "treasury", "sales", "pos", "inventory", "orders", "billing", "settings", "users", "hr",
    "profile", "contacts", "production", "purchasing", "accounting", "finance", "tax", "_shared", "documents", "notes",
    "workflow", "comments", "notifications", "audit", "realtime",
] as const

const ROOT = process.cwd()
const baselineFile = (name: string) => join(ROOT, "lib/__tests__", `import-cycles.${name}.baseline.json`)

const LISTS = [
    ["upward", "la capa genérica no importa features: inyecta el dato o mueve la pieza"],
    ["own-barrel", "dentro de un barrel se importa el archivo, no el barrel"],
    ["back-feature", "va contra el orden de features de ADR-0180"],
    ["design-cycle", "el archivo entró en un ciclo que no depende de los barrels"],
] as const

let current: Record<(typeof LISTS)[number][0], Baseline>
let unordered: string[]
let runtime: ImportGraph

beforeAll(() => {
    const graphs = buildImportGraph(ROOT)
    runtime = graphs.runtime
    const edges = classifyEdges(runtime, FEATURE_ORDER)
    unordered = edges.unordered
    current = {
        upward: edges.upward,
        "own-barrel": edges.ownBarrel,
        "back-feature": edges.backFeature,
        "design-cycle": Object.fromEntries(stronglyConnected(graphs.direct).flat().map((file) => [file, ["en ciclo"]])),
    }
    if (process.env.IMPORT_CYCLES_BASELINE === "1") {
        for (const [name] of LISTS) writeBaseline(baselineFile(name), current[name])
    }
}, 180_000)

describe("import cycles ratchet (ADR-0180)", () => {
    it("every feature with dependencies has a place in the order", () => {
        expect(unordered, "añádela a FEATURE_ORDER").toEqual([])
    })

    it.each(LISTS)("%s: no new entries", (name, why) => {
        const { added } = diffBaseline(current[name], loadBaseline(baselineFile(name)))
        expect(added.map(({ key, id }) => `${key} → ${id}: ${why}`)).toEqual([])
    })

    it.each(LISTS)("%s: resolved entries are removed from the baseline", (name) => {
        const { stale } = diffBaseline(current[name], loadBaseline(baselineFile(name)))
        expect(stale.map(({ key, id }) => `${key} → ${id}: ya no se cumple; quítalo de ${baselineFile(name)}`)).toEqual([])
    })

    it.runIf(process.env.IMPORT_CYCLES_REPORT === "1")("report", () => {
        const sizes = stronglyConnected(runtime).map((c) => c.length)
        const reach = (start: string) => {
            const seen = new Set([start])
            for (const file of seen) for (const next of runtime[file] ?? []) seen.add(next)
            return seen.size
        }
        const pages = Object.keys(runtime).filter((f) => /^app\/.*page\.tsx$/.test(f)).map(reach).sort((a, b) => a - b)
        const count = (b: Baseline) => Object.values(b).reduce((n, ids) => n + ids.length, 0)
        process.stdout.write(`${JSON.stringify({
            files: Object.keys(runtime).length,
            filesInRuntimeCycles: sizes.reduce((a, b) => a + b, 0),
            runtimeComponents: sizes,
            lists: Object.fromEntries(LISTS.map(([name]) => [name, count(current[name])])),
            pages: pages.length,
            medianModulesPerPage: pages[pages.length >> 1],
            rootLayoutModules: reach("app/layout.tsx"),
        }, null, 2)}\n`)
    })
})
