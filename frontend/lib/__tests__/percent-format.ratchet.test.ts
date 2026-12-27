import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * Percentages carry a decimal comma (P2-6): `formatPercent(value, decimals)` from `@/lib/money`.
 * `value.toFixed(1) + "%"` prints a decimal point (`36.0%`). The debt of the 2026-12-24 audit is paid: BASELINE is empty and no file may reintroduce it.
 */
const PERCENT_TOFIXED = /toFixed\(\d\)\s*\}?\s*(?:\+\s*)?[`'"]?\s*%|toFixed\(\d\)\}%/g

/**
 * The same number stored first and printed later: `const pct = x.toFixed(1)` … `{pct}%`. The first pattern
 * missed it in the financial statements and in «% pagado».
 */
const STORED_TOFIXED = /const (\w+) =[^\n]*\.toFixed\(\d\)/g
const storedPercents = (source: string): number =>
    [...source.matchAll(STORED_TOFIXED)].filter(([, name]) => new RegExp(`\\{${name}\\}\\s*%`).test(source)).length

/** Without a locale the browser decides: «26/12/2026, 3:05:00 p. m.» against the 24 h clock of the app. */
const LOCALE_LESS = /\.toLocale(?:Date|Time)?String\(\s*\)/
/** `data-day` is an attribute of the calendar cell, not text. */
const LOCALE_LESS_ALLOWED = ["components/ui/calendar.tsx"]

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
                const source = readFileSync(file, "utf8")
                const count = (source.match(PERCENT_TOFIXED) ?? []).length + storedPercents(source)
                if (count > (BASELINE[rel] ?? 0)) over.push(`${rel}: ${count} (base ${BASELINE[rel] ?? 0})`)
            }
        }
        expect(over, "Usa formatPercent de @/lib/money en vez de toFixed(n) + '%'").toEqual([])
    })

    it("ningún archivo da formato a fechas u horas sin locale (P2-6)", () => {
        const found = ROOTS.flatMap((root) => sources(join(ROOT, root)))
            .filter((file) => LOCALE_LESS.test(readFileSync(file, "utf8")))
            .map((file) => relative(ROOT, file).split("\\").join("/"))
            .filter((file) => !LOCALE_LESS_ALLOWED.includes(file))
        expect(found, "Usa formatPlainDate / formatDateWith / formatTimeWith de @/lib/utils").toEqual([])
    })
})
