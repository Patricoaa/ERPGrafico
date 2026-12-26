/**
 * ADR-0247 (una región, una silueta): only the component that shows the data knows its final shape, so the
 * layers before it (route boundary, module layout) stay neutral. A route silhouette would be a second one.
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")

function walk(dir: string, match: (file: string) => boolean): string[] {
    return readdirSync(dir).flatMap((name) => {
        const full = path.join(dir, name)
        if (statSync(full).isDirectory()) return walk(full, match)
        return match(full) ? [full] : []
    })
}

const read = (file: string) => readFileSync(file, "utf8")
const rel = (file: string) => path.relative(frontend, file).split(path.sep).join("/")
const appFiles = (name: string) => walk(path.join(frontend, "app"), (f) => path.basename(f) === name)

/** The POS draws its own full screen and was not part of the measurement; it stays until it is reviewed. */
const PENDING = ["app/pos/loading.tsx"]

describe("neutral layers before the content (ADR-0247)", () => {
    it("every loading.tsx renders RouteLoading and nothing else", () => {
        const files = appFiles("loading.tsx")
        expect(files.length).toBeGreaterThan(20)
        const offenders = files.filter((f) => !/return <RouteLoading \/>/.test(read(f)) || /Skeleton/.test(read(f))).map(rel)
        expect(offenders).toEqual(PENDING)
    })

    it("no layout draws a skeleton", () => {
        expect(appFiles("layout.tsx").filter((f) => /Skeleton/.test(read(f))).map(rel)).toEqual([])
    })

    it("no page reads ?modal= on the server: it would make the route dynamic", () => {
        const offenders = appFiles("page.tsx").filter((f) => /searchParams: Promise<\{[^}]*\bmodal\b/.test(read(f))).map(rel)
        expect(offenders).toEqual([])
    })
})

describe("Suspense fallback of panels in a ClientView (ADR-0209)", () => {
    it("never paints a body skeleton (LoadingFallback)", () => {
        const bad = walk(path.join(frontend, "features"), (f) => /ClientView\.tsx$/.test(f))
            .filter((f) => /<Suspense\s+fallback=\{\s*<LoadingFallback/.test(read(f)))
            .map(rel)
        expect(bad).toEqual([])
    })
})
