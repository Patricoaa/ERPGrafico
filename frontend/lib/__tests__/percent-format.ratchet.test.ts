import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * Percentages carry a decimal comma (P2-6): `formatPercent(value, decimals)` from `@/lib/money`.
 * `value.toFixed(1) + "%"` prints a decimal point (`36.0%`). The debt of the 2026-12-24 audit is paid: BASELINE is empty and no file may reintroduce it.
 */
const PERCENT_TOFIXED = /toFixed\(\d\)\s*\}?\s*(?:\+\s*)?[`'"]?\s*%|toFixed\(\d\)\}%/g

const BASELINE: Record<string, number> = {}

const ROOTS = ["app", "components", "features", "lib"]
const ROOT = join(__dirname, "..", "..")

function sources(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name)
        if (name === "node_modules" || name === "__tests__") return []
        if (statSync(path).isDirectory()) return sources(path)
        return /\.(ts|tsx)$/.test(name) && !/\.(test|stories)\./.test(name) ? [path] : []
    })
}

describe("porcentajes con coma decimal (P2-6)", () => {
    it("ningún archivo suma `toFixed(n)%` por encima de su línea base", () => {
        const over: string[] = []
        for (const root of ROOTS) {
            for (const file of sources(join(ROOT, root))) {
                const rel = relative(ROOT, file).split("\\").join("/")
                const count = (readFileSync(file, "utf8").match(PERCENT_TOFIXED) ?? []).length
                if (count > (BASELINE[rel] ?? 0)) over.push(`${rel}: ${count} (base ${BASELINE[rel] ?? 0})`)
            }
        }
        expect(over, "Usa formatPercent de @/lib/money en vez de toFixed(n) + '%'").toEqual([])
    })
})
