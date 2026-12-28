import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"
import { diffBaseline, loadBaseline, writeBaseline, type Baseline } from "./support/baseline"
import { CLASSIFICATION, DOCUMENT_ORIGIN } from "./support/drawerClassification"
import { parseDrawerBody } from "./support/drawerBodyFacts"
import { evaluateDrawerBody, type BodyContext, type Violation } from "./support/drawerBodyRules"

/**
 * Cuerpo de los drawers por arquetipo (ADR-0172 §5; reglas acordadas en el issue #441).
 *
 * La prueba de marco (`entity-drawers.frame.contract.test.ts`) solo exige que aparezca la etiqueta del
 * marco. Esta mira lo que hay dentro: la forma del cuerpo de cada arquetipo, el margen que pone solo el
 * marco y los escapes prohibidos.
 *
 *  - Un incumplimiento que no está en `entity-drawers.body.baseline.json` falla.
 *  - Uno que ya se corrigió y sigue en el baseline también falla: hay que quitarlo (la lista solo se encoge).
 *  - Regenerar: `ENTITY_DRAWER_BODY_BASELINE=1 npx vitest run lib/__tests__/entity-drawers.body.contract.test.ts`.
 */

const ROOT = process.cwd()
const BASELINE_FILE = join(ROOT, "lib/__tests__/entity-drawers.body.baseline.json")
const BASELINE_NAME = "lib/__tests__/entity-drawers.body.baseline.json"
const SKIP_DIRS = new Set(["node_modules", ".next", "__tests__"])

interface Target { file: string; ctx: BodyContext }

function collectFrameUsers(dir: string, out: string[] = []): string[] {
    const abs = join(ROOT, dir)
    if (!existsSync(abs)) return out
    for (const entry of readdirSync(abs)) {
        if (SKIP_DIRS.has(entry)) continue
        const rel = join(dir, entry)
        if (statSync(join(ROOT, rel)).isDirectory()) collectFrameUsers(rel, out)
        else if (/\.tsx$/.test(entry) && !/\.(test|spec|stories)\.tsx$/.test(entry) && !rel.startsWith("features/_shared/drawer/") && readFileSync(join(ROOT, rel), "utf8").includes("<EntityDrawer")) out.push(rel)
    }
    return out
}

function targets(): Target[] {
    const byFile = new Map<string, { kind: "entity" | "document"; labels: string[] }>()
    for (const [label, entry] of Object.entries(CLASSIFICATION)) {
        if (entry.kind === "exception") continue
        const prev = byFile.get(entry.file)
        if (prev) prev.labels.push(label)
        else byFile.set(entry.file, { kind: entry.kind, labels: [label] })
    }
    const out: Target[] = [...byFile.entries()].map(([file, { kind, labels }]) => ({
        file,
        ctx: { kind, origin: labels.every((l) => DOCUMENT_ORIGIN[l] === "system") ? "system" : "user" },
    }))
    // Todo archivo que monta `<EntityDrawer` fuera del registro (libros y drawers de operación) pasa por las reglas comunes.
    for (const file of collectFrameUsers("features")) {
        if (byFile.has(file)) continue
        const ledger = readFileSync(join(ROOT, file), "utf8").includes('archetype="ledger"')
        out.push({ file, ctx: { kind: ledger ? "ledger" : "entity", origin: "user" } })
    }
    return out
}

const idOf = (v: Violation): string => (v.detail ? `${v.rule}:${v.detail}` : v.rule)

const TARGETS = targets()
/** Resuelve un import del drawer a su texto: `./x`, `../x` (relativo al archivo) o `@/x` (raíz del frontend). */
function resolverFor(file: string) {
    return (spec: string): string | null => {
        const base = spec.startsWith("@/") ? join(ROOT, spec.slice(2)) : join(ROOT, dirname(file), spec)
        for (const candidate of [`${base}.tsx`, join(base, "index.tsx")]) {
            if (existsSync(candidate)) return readFileSync(candidate, "utf8")
        }
        return null
    }
}

const violations = new Map<string, Violation[]>()
const FACTS = new Map<string, ReturnType<typeof parseDrawerBody>>()
for (const { file, ctx } of TARGETS) {
    const facts = parseDrawerBody(readFileSync(join(ROOT, file), "utf8"), resolverFor(file))
    FACTS.set(file, facts)
    const found = evaluateDrawerBody(facts, ctx)
    if (found.length) violations.set(file, found)
}
const current: Baseline = {}
for (const [file, found] of violations) current[file] = found.map(idOf)

describe("ENTITY_DRAWERS — cuerpo por arquetipo (ADR-0172 §5)", () => {
    it("analiza todos los drawers del registro y los libros", () => {
        expect(TARGETS.filter((t) => t.ctx.kind !== "ledger").length).toBeGreaterThanOrEqual(45)
        // Cuenta corriente de crédito y pagos de remuneraciones; el libro mayor es una pestaña (ADR-0259).
        expect(TARGETS.filter((t) => t.ctx.kind === "ledger").length).toBeGreaterThanOrEqual(2)
    })

    it("cada drawer analizado declara su arquetipo (un valor no literal apagaría las reglas)", () => {
        const blind = TARGETS.filter((t) => {
            const f = FACTS.get(t.file)!
            if (t.ctx.kind === "entity") return f.archetype === null
            if (t.ctx.kind === "document") return !f.usesDocumentSheet && !f.frameTags.includes("DocumentDrawerShell") && f.archetype === null
            return f.archetype !== "ledger"
        }).map((t) => `${t.file}: no se pudo leer el arquetipo ni el marco; escribe archetype="…" como literal`)
        expect(blind).toEqual([])
    })

    it("cada incumplimiento está en el baseline (no se agregan nuevos)", () => {
        if (process.env.ENTITY_DRAWER_BODY_BASELINE === "1") {
            writeBaseline(BASELINE_FILE, current)
            return
        }
        const { added } = diffBaseline(current, loadBaseline(BASELINE_FILE))
        const report = added.map(({ key, id }) => {
            const v = violations.get(key)?.find((x) => idOf(x) === id)
            return `${key}${v?.line ? `:${v.line}` : ""}: ${v?.message ?? id}`
        })
        expect(report, "incumplimientos nuevos del cuerpo del drawer; corrígelos (no los agregues al baseline)").toEqual([])
    })

    it("el baseline no tiene entradas que ya se cumplen", () => {
        if (process.env.ENTITY_DRAWER_BODY_BASELINE === "1") return
        const { stale } = diffBaseline(current, loadBaseline(BASELINE_FILE))
        expect(
            stale.map(({ key, id }) => `${key}: ya se cumple «${id}»; quítalo de ${BASELINE_NAME}`),
        ).toEqual([])
    })

    it("el baseline no tiene archivos que ya no existen", () => {
        const missing = Object.keys(loadBaseline(BASELINE_FILE)).filter((f) => !existsSync(join(ROOT, f)))
        expect(missing.map((f) => `${f}: no existe; quítalo de ${BASELINE_NAME}`)).toEqual([])
    })
})
