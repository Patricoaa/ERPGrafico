/**
 * ADR-0210: the view of a collection is declared by the page, in one place. `Collection.View` says what
 * exists (`table` / `card`), the toggle offers exactly that, and the default view is the `useCollectionViewMode`
 * argument. The registry no longer carries a view policy.
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const root = path.resolve(__dirname, "../..")

function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
        if (name === "node_modules" || name === ".next") continue
        const full = path.join(dir, name)
        if (statSync(full).isDirectory()) walk(full, out)
        else if (/\.(ts|tsx)$/.test(name) && !/\.(test|stories)\./.test(name) && !full.includes("__tests__")) out.push(full)
    }
    return out
}

const sources = [...walk(path.join(root, "features")), ...walk(path.join(root, "components")), ...walk(path.join(root, "hooks")), ...walk(path.join(root, "lib"))]
const read = (file: string) => readFileSync(file, "utf8")

describe("collection view declaration (ADR-0210)", () => {
    it("the entity registry has no viewPolicy", () => {
        const offenders = sources.filter((file) => /\bviewPolicy\b|\bViewPolicy\b/.test(read(file)))
        expect(offenders.map((file) => path.relative(root, file))).toEqual([])
    })

    it("a page whose default view is cards renders a card layout", () => {
        const offenders: string[] = []
        for (const file of sources.filter((f) => f.includes(`${path.sep}features${path.sep}`))) {
            const src = read(file)
            const asksForCards = /use(?:Collection)?ViewMode\(\s*["'][\w.]+["']\s*,\s*["']card["']/.test(src)
            if (asksForCards && !/\bcard[=:]/.test(src)) offenders.push(path.relative(root, file))
        }
        expect(offenders).toEqual([])
    })

    it("finds the pages that choose cards by default", () => {
        const n = sources.filter((f) => /use(?:Collection)?ViewMode\(\s*["'][\w.]+["']\s*,\s*["']card["']/.test(read(f))).length
        // Canary for the regex: only the entities born as cards by design (default-view-mode.contract.test.ts, P2-3).
        expect(n).toBeGreaterThanOrEqual(5)
    })
})
