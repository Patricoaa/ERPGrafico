// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { buildImportGraph, classifyEdges, stronglyConnected, type ImportGraph } from "./importGraph"

const FIXTURE: Record<string, string> = {
    // a ↔ b through their barrels, but no declaring file depends back on its importer.
    "features/a/index.ts": 'export { viewA } from "./viewA"\nexport { dataA } from "./dataA"\n',
    "features/a/viewA.ts": 'import { dataB } from "@/features/b"\nexport const viewA = () => dataB\n',
    "features/a/dataA.ts": "export const dataA = 1\n",
    "features/b/index.ts": 'export { viewB } from "./viewB"\nexport { dataB } from "./dataB"\n',
    "features/b/viewB.ts": 'import { dataA } from "@/features/a"\nexport const viewB = () => dataA\n',
    "features/b/dataB.ts": "export const dataB = 2\n",
    // A type-only import and a dynamic import do not exist while modules are evaluated.
    "features/c/types.ts": 'import type { X } from "./user"\nexport type Y = X\nexport const y = 1\n',
    "features/c/user.ts": 'import { y } from "./types"\nexport type X = number\nexport const u = y\n',
    "features/c/lazy.ts": 'export const load = () => import("./lazyTarget")\n',
    "features/c/lazyTarget.ts": 'import { load } from "./lazy"\nexport const t = load\n',
    "features/c/__tests__/ignored.test.ts": 'import { load } from "../lazy"\nexport const z = load\n',
}

let root: string
beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), "import-graph-"))
    for (const [file, source] of Object.entries(FIXTURE)) {
        mkdirSync(dirname(join(root, file)), { recursive: true })
        writeFileSync(join(root, file), source)
    }
})
afterAll(() => rmSync(root, { recursive: true, force: true }))

const sorted = (components: string[][]) => components.map((c) => [...c].sort())

describe("buildImportGraph", () => {
    it("keeps only the imports that exist at run time", () => {
        const { runtime } = buildImportGraph(root)
        expect(runtime["features/c/user.ts"]).toEqual(["features/c/types.ts"])
        expect(runtime["features/c/types.ts"]).toEqual([])
        expect(runtime["features/c/lazy.ts"]).toEqual([])
        expect(Object.keys(runtime)).not.toContain("features/c/__tests__/ignored.test.ts")
    })

    it("a cycle made by barrels disappears when imports point at the declaring file", () => {
        const { runtime, direct } = buildImportGraph(root)
        expect(sorted(stronglyConnected(runtime))).toEqual([[
            "features/a/index.ts", "features/a/viewA.ts", "features/b/index.ts", "features/b/viewB.ts",
        ]])
        expect(direct["features/a/viewA.ts"]).toEqual(["features/b/dataB.ts"])
        expect(stronglyConnected(direct)).toEqual([])
    })
})

describe("classifyEdges", () => {
    const graph: ImportGraph = {
        "hooks/useX.ts": ["features/sales/index.ts", "lib/y.ts"],
        "features/sales/View.tsx": ["features/sales/index.ts"],
        "features/sales/Other.tsx": ["features/treasury/index.ts"],
        "features/treasury/View.tsx": ["features/sales/index.ts"],
        "components/shared/Field.tsx": ["components/shared/index.ts"],
        "features/nueva/View.tsx": ["features/sales/index.ts"],
    }
    const found = classifyEdges(graph, ["treasury", "sales"])

    it("lists the generic layer importing a feature", () => {
        expect(found.upward).toEqual({ "hooks/useX.ts": ["features/sales/index.ts"] })
    })

    it("lists a file importing the barrel that contains it", () => {
        expect(found.ownBarrel).toEqual({
            "features/sales/View.tsx": ["features/sales/index.ts"],
            "components/shared/Field.tsx": ["components/shared/index.ts"],
        })
    })

    it("lists imports that go against the declared feature order", () => {
        expect(found.backFeature).toEqual({ "features/sales/Other.tsx": ["features/treasury/index.ts"] })
    })

    it("reports a feature that has dependencies and no place in the order", () => {
        expect(found.unordered).toEqual(["nueva"])
    })
})
