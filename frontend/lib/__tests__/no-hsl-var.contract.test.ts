import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * Los tokens de color de `globals.css` ya son colores completos (`oklch(...)`). Envolverlos en
 * `hsl(var(--token))` produce un color inválido: en SVG el relleno cae a negro (texto ilegible en
 * oscuro) y el trazo desaparece (auditoría UI/UX, P1-8). Se usa `var(--token)`.
 */
const ROOT = join(__dirname, "..", "..")
const SKIP = new Set(["node_modules", ".next", "storybook-static", "playwright-report", "__tests__", "stories"])

function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
        if (SKIP.has(name)) continue
        const full = join(dir, name)
        if (statSync(full).isDirectory()) walk(full, out)
        else if (/\.(ts|tsx|css)$/.test(name)) out.push(full)
    }
    return out
}

describe("tokens de color en gráficos y SVG", () => {
    it("ningún archivo envuelve un token en hsl(var(--…))", () => {
        const offenders = ["app", "components", "features", "lib", "hooks", "contexts"]
            .flatMap((d) => walk(join(ROOT, d)))
            .filter((f) => /hsl\(\s*var\(/.test(readFileSync(f, "utf8")))
            .map((f) => relative(ROOT, f))
        expect(offenders).toEqual([])
    })
})
