import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, it, expect } from "vitest"

/**
 * Escala de superficies del modo oscuro (docs/20-contracts/color-system.md §5.2, ADR-0232):
 * el riel, el contenido y los flotantes deben distinguirse entre sí, el texto debe leerse
 * sobre todos ellos y el anillo de foco no puede llevar transparencia propia.
 */

const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8")
const darkStart = css.indexOf(".dark {")
const dark = css.slice(darkStart, css.indexOf("\n}", darkStart))

type Oklch = [number, number, number]

function token(name: string): Oklch {
    const match = dark.match(new RegExp(`--${name}-raw:\\s*([\\d.]+) ([\\d.]+) ([\\d.]+);`))
    if (!match) throw new Error(`--${name}-raw no está en .dark`)
    return [Number(match[1]), Number(match[2]), Number(match[3])]
}

function luminance([L, C, H]: Oklch): number {
    const a = C * Math.cos((H * Math.PI) / 180)
    const b = C * Math.sin((H * Math.PI) / 180)
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
    const clamp = (x: number) => Math.min(1, Math.max(0, x))
    return (
        0.2126 * clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) +
        0.7152 * clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) +
        0.0722 * clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
    )
}

function contrast(x: Oklch, y: Oklch): number {
    const [low, high] = [luminance(x), luminance(y)].sort((a, b) => a - b)
    return (high + 0.05) / (low + 0.05)
}

const SURFACES = ["sidebar-surface", "background", "card", "popover"]

describe("superficies del modo oscuro", () => {
    it("suben en este orden: riel, fondo, tarjeta, flotante", () => {
        const levels = SURFACES.map((name) => token(name)[0])
        expect(levels).toEqual([...levels].sort((a, b) => a - b))
        expect(new Set(levels).size).toBe(levels.length)
    })

    it("separan el riel del contenido", () => {
        expect(contrast(token("sidebar-surface"), token("card"))).toBeGreaterThanOrEqual(1.14)
    })

    it.each([...SURFACES, "muted"])("el texto secundario se lee sobre %s", (surface) => {
        expect(contrast(token("muted-foreground"), token(surface))).toBeGreaterThanOrEqual(4.5)
    })

    it.each(["success-text", "warning-text", "destructive-text", "info-text"])("%s se lee sobre card y popover", (ink) => {
        for (const surface of ["card", "popover"]) {
            expect(contrast(token(ink), token(surface))).toBeGreaterThanOrEqual(4.5)
        }
    })

    it.each(["info", "destructive"])("%s sirve como texto sobre card y como relleno con su foreground", (ink) => {
        expect(contrast(token(ink), token("card"))).toBeGreaterThanOrEqual(4.5)
        expect(contrast(token(ink), token(`${ink}-foreground`))).toBeGreaterThanOrEqual(4.5)
    })

    it("el anillo de foco es opaco", () => {
        expect(css).not.toMatch(/--(color-)?ring:\s*oklch\(var\(--ring-raw\)\s*\//)
    })
})
