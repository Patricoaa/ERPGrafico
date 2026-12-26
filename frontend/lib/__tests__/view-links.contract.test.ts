import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOTS = ["app", "components", "features", "lib"]

const sources = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sources(path)
        return /\.tsx?$/.test(entry.name) && !entry.name.includes(".test.") ? [path] : []
    })

/** `?v=<vista>` solo marca la pestaña: los filtros de la vista viajan aparte en la URL. */
describe("enlaces a una vista de colección", () => {
    it("todo enlace a «Fabricables» lleva también su filtro", () => {
        const incomplete = ROOTS.flatMap(sources).filter((file) =>
            [...readFileSync(file, "utf8").matchAll(/["'`][^"'`\s]*[?&]v=manufacturable[^"'`\s]*["'`]/g)]
                .some(([link]) => !link.includes("product_type=MANUFACTURABLE")))
        expect(incomplete).toEqual([])
    })
})
