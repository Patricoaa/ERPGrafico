/**
 * ADR-0209 (una región, un dueño): the route `loading.tsx` of a page whose content is a collection
 * draws chrome only (`PageLayoutSkeleton contentType="none"`). The data body belongs to `Collection.View`,
 * with the silhouette of the resolved `?view=`; a route body skeleton shows a second, different silhouette.
 *
 * Next applies the nearest `loading.tsx` at each boundary, so a page with no own file inherits its
 * ancestor's, and an ancestor's file shows while a layout loads. Pages that can still show a route body
 * are listed in LEGACY (a ratchet): migrate them and remove the line; never add.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

const here = path.dirname(fileURLToPath(import.meta.url))
const frontend = path.resolve(here, "../..")
const appDir = path.join(frontend, "app")
const featuresDir = path.join(frontend, "features")

/** Pages still on a route body skeleton, relative to `app/`. Shrink only. */
const LEGACY: ReadonlySet<string> = new Set<string>([
    "(dashboard)/accounting/closures",
    "(dashboard)/accounting/entries",
    "(dashboard)/accounting/ledger",
    "(dashboard)/accounting/rcv/cuadre",
    "(dashboard)/accounting/rcv/imports",
    "(dashboard)/accounting/rcv/purchases",
    "(dashboard)/accounting/rcv/sales",
    "(dashboard)/finances/budgets/list",
    "(dashboard)/hr/absences",
    "(dashboard)/hr/employees",
    "(dashboard)/hr/payrolls",
    "(dashboard)/hr/payrolls/concepts",
    "(dashboard)/inventory/operations/counts",
    "(dashboard)/inventory/operations/manual-operations",
    "(dashboard)/inventory/operations/warehouses",
    "(dashboard)/inventory/products",
    "(dashboard)/inventory/products/uoms/categories",
    "(dashboard)/inventory/products/uoms/units",
    "(dashboard)/production/boms",
    "(dashboard)/production/orders",
    "(dashboard)/purchasing/dtes",
    "(dashboard)/sales/credits",
    "(dashboard)/sales/credits/blacklist",
    "(dashboard)/sales/credits/history",
    "(dashboard)/sales/credits/portfolio",
    "(dashboard)/sales/dtes",
    "(dashboard)/sales/dtes/orders",
    "(dashboard)/treasury/bank-center",
    "(dashboard)/treasury/bank-center/checks",
    "(dashboard)/treasury/bank-center/loans",
    "(dashboard)/treasury/bank-center/movements",
    "(dashboard)/treasury/bank-center/reconciliation",
    "(dashboard)/treasury/operaciones",
    "(dashboard)/treasury/operaciones/accounts",
    "(dashboard)/treasury/operaciones/checks",
    "(dashboard)/treasury/operaciones/methods",
    "(dashboard)/treasury/operaciones/movements",
    "(dashboard)/treasury/terminal-cobro/batches",
    "(dashboard)/treasury/terminal-cobro/devices",
    "(dashboard)/treasury/terminal-cobro/imports",
    "(dashboard)/treasury/terminal-cobro/providers",
    "(dashboard)/treasury/terminal-cobro/sales",
])

function walk(dir: string, match: (file: string) => boolean): string[] {
    const out: string[] = []
    for (const name of readdirSync(dir)) {
        const full = path.join(dir, name)
        if (statSync(full).isDirectory()) out.push(...walk(full, match))
        else if (match(full)) out.push(full)
    }
    return out
}

const read = (file: string) => readFileSync(file, "utf8")

/** The page renders a `*ClientView`, directly or through a sibling wrapper it imports (`./XPageClient`). */
function pageRendersClientView(pageFile: string): boolean {
    const src = read(pageFile)
    if (/ClientView/.test(src)) return true
    const dir = path.dirname(pageFile)
    for (const m of src.matchAll(/from\s+["']\.\/([^"']+)["']/g)) {
        const sibling = ["tsx", "ts"].map((ext) => path.join(dir, `${m[1]}.${ext}`)).find(existsSync)
        if (sibling && /ClientView/.test(read(sibling))) return true
    }
    return false
}

/**
 * The `loading.tsx` files that can show while `dir`'s page is reached. A `loading.tsx` wraps the page and
 * the segments below it, but not the layout beside it, so Next shows:
 * - the page's own boundary (nearest `loading.tsx` at or above the page) while the page loads;
 * - for each `layout.tsx` on the way down, the nearest `loading.tsx` strictly above that layout
 *   (e.g. the dashboard's file while a module layout loads on a client navigation).
 */
function boundaries(dir: string): string[] {
    const nearest = (from: string): string | null => {
        for (let d = from; d.startsWith(appDir); d = path.dirname(d)) {
            const candidate = path.join(d, "loading.tsx")
            if (existsSync(candidate)) return candidate
        }
        return null
    }
    const found = new Set<string>()
    const own = nearest(dir)
    if (own) found.add(own)
    for (let d = dir; d.startsWith(appDir); d = path.dirname(d)) {
        if (!existsSync(path.join(d, "layout.tsx"))) continue
        const above = nearest(path.dirname(d))
        if (above) found.add(above)
    }
    return [...found]
}

/** True when the file draws a route body (any `PageLayoutSkeleton` but `contentType="none"`). */
function drawsRouteBody(loadingFile: string): boolean {
    const src = read(loadingFile)
    return /PageLayoutSkeleton/.test(src) && !/contentType=["']none["']/.test(src)
}

const collectionPages = walk(appDir, (f) => path.basename(f) === "page.tsx")
    .filter(pageRendersClientView)
    .map((f) => path.dirname(f))

const offenders = collectionPages
    .filter((dir) => boundaries(dir).some(drawsRouteBody))
    .map((dir) => path.relative(appDir, dir).split(path.sep).join("/"))
    .sort()

describe("route loading of collection pages (ADR-0209)", () => {
    it("finds the collection pages it is meant to guard", () => {
        expect(collectionPages.length).toBeGreaterThan(30)
    })

    it("covers the pilot routes, already on chrome-only loading", () => {
        const rel = collectionPages.map((dir) => path.relative(appDir, dir).split(path.sep).join("/"))
        for (const route of ["contacts", "sales/sessions", "inventory/products/categories", "inventory/products/attributes"]) {
            expect(rel).toContain(`(dashboard)/${route}`)
            expect(LEGACY.has(`(dashboard)/${route}`)).toBe(false)
        }
    })

    it("no page outside the legacy list draws a route body skeleton", () => {
        expect(offenders.filter((dir) => !LEGACY.has(dir))).toEqual([])
    })

    it("the legacy list has no stale entries", () => {
        expect([...LEGACY].filter((dir) => !offenders.includes(dir))).toEqual([])
    })
})

describe("Suspense fallback of panels in a ClientView (ADR-0209)", () => {
    it("never paints a body skeleton (LoadingFallback)", () => {
        const bad = walk(featuresDir, (f) => /ClientView\.tsx$/.test(f))
            .filter((f) => /<Suspense\s+fallback=\{\s*<LoadingFallback/.test(read(f)))
            .map((f) => path.relative(frontend, f))
        expect(bad).toEqual([])
    })
})
