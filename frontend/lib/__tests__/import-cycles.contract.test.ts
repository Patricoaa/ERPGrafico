// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest"
import { buildImportGraph, stronglyConnected, type ImportGraph } from "./support/importGraph"

/**
 * Cero ciclos de imports estáticos en ejecución (ADR-0180, #496). Solo cuentan los imports que sobreviven
 * a la transpilación: los de solo tipos y los `import()` / `React.lazy` no son aristas.
 *
 * - Si falla: el mensaje lista los archivos de cada componente cíclica. Rompe el ciclo con una de estas
 *   técnicas (ADR-0180/0181): mover la pieza genérica a `/hooks` o `lib` (la feature la reexporta),
 *   claves raíz compartidas en `lib/query-roots.ts`, o `React.lazy` + `Suspense` para un componente.
 * - Ver las cifras: `IMPORT_CYCLES_REPORT=1 npm run test -- import-cycles -t report`.
 */

const ROOT = process.cwd()
const SHOWN_PER_COMPONENT = 12

let runtime: ImportGraph
let components: string[][]

beforeAll(() => {
    runtime = buildImportGraph(ROOT).runtime
    components = stronglyConnected(runtime)
}, 180_000)

describe("import cycles (ADR-0180)", () => {
    it("the runtime import graph has no cyclic component", () => {
        const found = components.map((files) => {
            const sorted = [...files].sort()
            const more = sorted.length > SHOWN_PER_COMPONENT ? ` … +${sorted.length - SHOWN_PER_COMPONENT}` : ""
            return `${sorted.length} archivos: ${sorted.slice(0, SHOWN_PER_COMPONENT).join(", ")}${more}`
        })
        expect(found, "rompe el ciclo; mira la cabecera de este test").toEqual([])
    })

    it.runIf(process.env.IMPORT_CYCLES_REPORT === "1")("report", () => {
        const reach = (start: string) => {
            const seen = new Set([start])
            for (const file of seen) for (const next of runtime[file] ?? []) seen.add(next)
            return seen.size
        }
        const pages = Object.keys(runtime).filter((f) => /^app\/.*page\.tsx$/.test(f)).map(reach).sort((a, b) => a - b)
        process.stdout.write(`${JSON.stringify({
            files: Object.keys(runtime).length,
            filesInRuntimeCycles: components.reduce((n, c) => n + c.length, 0),
            runtimeComponents: components.map((c) => c.length),
            pages: pages.length,
            medianModulesPerPage: pages[pages.length >> 1],
            rootLayoutModules: reach("app/layout.tsx"),
        }, null, 2)}\n`)
    })
})
