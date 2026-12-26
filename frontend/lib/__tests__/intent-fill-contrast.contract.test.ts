import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * Pares relleno/texto de los intents (success, info, destructive, warning) en claro y en oscuro.
 * `success-foreground` sobre `success` medía 2,35:1 en oscuro (auditoría UI/UX, P1-10): botones de
 * confirmar ilegibles. Cada par debe llegar a 4,5:1 (WCAG AA, texto normal).
 */
const CSS = readFileSync(join(process.cwd(), "app", "globals.css"), "utf8")

/** Cuerpo del primer bloque `selector { ... }` (sin anidación en este archivo). */
function block(selector: string): string {
    const start = CSS.indexOf(`${selector} {`)
    if (start < 0) throw new Error(`${selector} no encontrado`)
    return CSS.slice(start, CSS.indexOf("\n}", start))
}

type Triple = [number, number, number]

function rawTokens(body: string): Map<string, string> {
    return new Map([...body.matchAll(/--([a-z-]+-raw):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]))
}

function resolve(name: string, ...layers: Map<string, string>[]): Triple {
    let value: string | undefined
    for (const layer of layers) if (layer.has(name)) value = layer.get(name)
    if (!value) throw new Error(`${name} sin valor`)
    const ref = value.match(/^var\(--([a-z-]+-raw)\)$/)
    if (ref) return resolve(ref[1]!, ...layers)
    const [l, c, h] = value.split(/\s+/).map(Number)
    return [l!, c!, h!]
}

function luminance([l, c, h]: Triple): number {
    const a = c * Math.cos((h * Math.PI) / 180)
    const b = c * Math.sin((h * Math.PI) / 180)
    const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
    const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
    const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
    const lin = [
        4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
        -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
        -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
    ].map((v) => Math.min(1, Math.max(0, v)))
    return 0.2126 * lin[0]! + 0.7152 * lin[1]! + 0.0722 * lin[2]!
}

function ratio(a: Triple, b: Triple): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (hi! + 0.05) / (lo! + 0.05)
}

const light = rawTokens(block(":root"))
const dark = rawTokens(block(".dark"))
const INTENTS = ["success", "info", "destructive", "warning"] as const

describe.each([
    ["claro", [light]],
    ["oscuro", [light, dark]],
] as const)("relleno de intent y su texto — %s", (_mode, layers) => {
    it.each(INTENTS)("%s: el texto sobre el relleno llega a 4,5:1", (intent) => {
        const bg = resolve(`${intent}-raw`, ...layers)
        const fg = resolve(`${intent}-foreground-raw`, ...layers)
        expect(ratio(bg, fg)).toBeGreaterThanOrEqual(4.5)
    })
})
