import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, it, expect } from "vitest"

/**
 * ADR-0168: el único enlace profundo es `?open=label:id[&view=]` y solo lo lee el núcleo
 * (`DocumentLinkReader` + `lib/document-navigation`). Ninguna vista lee ni escribe `open`, `selected` ni
 * `action` en la URL: abrir un registro es `openEntity` / `useNavigator`, y las acciones son estado de la página.
 *
 * `ALLOWED` es un ratchet: solo puede perder entradas. La bandeja de tareas sale con las notificaciones (PR 7).
 */
const ALLOWED = new Set([
    "features/workflow/components/TaskInbox.tsx",
])

const CORE = new Set([
    "components/providers/DocumentLinkReader.tsx",
    "lib/document-navigation.ts",
])

const PARAM = String.raw`["'\`](open|selected|selected-[a-z]+|action)["'\`]`
const PATTERNS = [
    new RegExp(String.raw`\.(get|set|has|delete|getAll)\(\s*${PARAM}`),
    /[?&](selected|action)=/,
]

const ROOT = process.cwd()
const SKIP_DIRS = new Set(["node_modules", ".next", "__tests__"])

function collect(dir: string, out: string[] = []): string[] {
    for (const entry of readdirSync(join(ROOT, dir))) {
        if (SKIP_DIRS.has(entry)) continue
        const rel = join(dir, entry)
        if (statSync(join(ROOT, rel)).isDirectory()) collect(rel, out)
        else if (/\.tsx?$/.test(entry) && !/\.(test|spec|stories)\.tsx?$/.test(entry)) out.push(rel)
    }
    return out
}

function offenders(): string[] {
    const found: string[] = []
    for (const dir of ["app", "features", "components", "hooks", "lib"]) {
        for (const rel of collect(dir)) {
            if (CORE.has(rel)) continue
            const source = readFileSync(join(ROOT, rel), "utf8")
            if (PATTERNS.some(pattern => pattern.test(source))) found.push(rel)
        }
    }
    return found.sort()
}

describe("parámetros de enlace profundo (ADR-0168)", () => {
    it("ninguna vista lee ni escribe open / selected / action en la URL", () => {
        expect(offenders().filter(file => !ALLOWED.has(file))).toEqual([])
    })

    it("la lista permitida no conserva archivos que ya cumplen", () => {
        const actual = new Set(offenders())
        expect([...ALLOWED].filter(file => !actual.has(file))).toEqual([])
    })
})
