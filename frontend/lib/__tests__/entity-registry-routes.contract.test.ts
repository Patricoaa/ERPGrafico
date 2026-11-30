import { readdirSync, statSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { describe, it, expect } from "vitest"
import { ENTITY_REGISTRY } from "../entity-registry"
import { searchableEntityRoutes } from "../searchableEntityRoutes"

/** Rutas de `app/` (sin grupos `(…)`), para verificar el `listUrl` del registro. */
const APP_DIR = join(__dirname, "..", "..", "app")

function collectRoutes(dir: string, out: string[] = []): string[] {
    for (const entry of readdirSync(dir)) {
        const full = join(dir, entry)
        if (statSync(full).isDirectory()) collectRoutes(full, out)
        else if (entry === "page.tsx") {
            const segments = relative(APP_DIR, dir).split(sep).filter((s) => s && !(s.startsWith("(") && s.endsWith(")")))
            out.push("/" + segments.join("/"))
        }
    }
    return out
}

/**
 * ADR-0087 lote 2 (TC-041): `listUrl` is a static list page. A literal segment must match a literal
 * route segment: `/inventory/products/units` used to "resolve" through `/inventory/products/[id]`.
 */
function hasStaticRoute(url: string, routes: string[]): boolean {
    const path = url.split("?")[0].replace(/\/+$/, "") || "/"
    return routes.includes(path)
}

/**
 * Ratchet: entries whose `listUrl` points to a page that does not exist (measured 2026-10-17, see the
 * issue linked in docs/50-audit/Tablascards/ledger.md TC-042). Fixing one = removing it from this list.
 */
const KNOWN_BROKEN_LIST_URLS: string[] = []

describe("ENTITY_REGISTRY list routes", () => {
    const routes = collectRoutes(APP_DIR)
    const broken = Object.values(ENTITY_REGISTRY)
        .filter((meta) => meta.listUrl && !hasStaticRoute(meta.listUrl, routes))
        .map((meta) => meta.label)

    it("no new listUrl points to a missing page", () => {
        expect(broken.filter((label) => !KNOWN_BROKEN_LIST_URLS.includes(label))).toEqual([])
    })

    it("every known-broken entry is still broken (remove fixed ones from the list)", () => {
        expect(KNOWN_BROKEN_LIST_URLS.filter((label) => !broken.includes(label))).toEqual([])
    })
})

/**
 * ADR-0022 / #178: todo `searchableEntityRoutes` apunta a una página estática existente.
 * Cada entrada se usa en [id]/page.tsx para redirigir al modal de lista; un 404 rompe la navegación.
 */
describe("searchableEntityRoutes routes", () => {
    const routes = collectRoutes(APP_DIR)

    it("every searchableEntityRoutes entry resolves to an existing static page", () => {
        const broken = Object.entries(searchableEntityRoutes)
            .filter(([, url]) => !hasStaticRoute(url, routes))
            .map(([label, url]) => `${label} → ${url}`)
        expect(broken).toEqual([])
    })
})
