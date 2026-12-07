import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const FRONTEND_ROOT = process.cwd()
const DASHBOARD_DIR = join(FRONTEND_ROOT, "app/(dashboard)")
const SKIP_DIRS = new Set(["node_modules", ".next", "__tests__", "e2e"])

function collectTsx(dir: string, out: string[] = []): string[] {
    const abs = join(FRONTEND_ROOT, dir)
    if (!existsSync(abs)) return out
    for (const entry of readdirSync(abs)) {
        if (SKIP_DIRS.has(entry)) continue
        const rel = join(dir, entry)
        if (statSync(join(FRONTEND_ROOT, rel)).isDirectory()) {
            collectTsx(rel, out)
        } else if (entry.endsWith(".tsx") && !/\.(test|spec|stories)\.tsx$/.test(entry)) {
            out.push(rel)
        }
    }
    return out
}

function moduleLayoutFiles(): string[] {
    const out: string[] = []
    for (const entry of readdirSync(DASHBOARD_DIR)) {
        const abs = join(DASHBOARD_DIR, entry)
        if (!statSync(abs).isDirectory()) continue
        const layout = join(abs, "layout.tsx")
        if (existsSync(layout)) out.push(`app/(dashboard)/${entry}/layout.tsx`)
    }
    return out.sort()
}

const MODULE_LAYOUTS = moduleLayoutFiles()
const ALL_VIEWS = [...collectTsx("app"), ...collectTsx("features"), ...collectTsx("components")]

describe("Layout y margen único de páginas (ADR-0183)", () => {
    it("encuentra todos los layouts de módulo bajo app/(dashboard)", () => {
        expect(MODULE_LAYOUTS.length).toBeGreaterThanOrEqual(15)
    })

    it("cada layout de módulo envuelve con <PageContainer className=\"flex flex-col\"> y un wrapper flex", () => {
        const offenders: string[] = []
        for (const rel of MODULE_LAYOUTS) {
            const src = readFileSync(join(FRONTEND_ROOT, rel), "utf8")
            if (!/<PageContainer[^>]*className=["'][^"']*\bflex\b[^"']*\bflex-col\b[^"']*["']/.test(src)) {
                offenders.push(`${rel}: falta <PageContainer className="flex flex-col"> (ADR-0183)`)
            }
            if (!/<div[^>]*className=["'][^"']*\bflex-1\b[^"']*\bmin-h-0\b[^"']*\bflex\b[^"']*\bflex-col\b[^"']*["']/.test(src)) {
                offenders.push(`${rel}: falta wrapper <div className="flex-1 min-h-0 flex flex-col"> alrededor de {children}`)
            }
        }
        expect(offenders).toEqual([])
    })

    it("ninguna vista hija ni feature anida <PageContainer>", () => {
        const allowed = new Set([
            "components/shared/PageContainer.tsx",
            "app/(dashboard)/DashboardPageClient.tsx",
            "app/(dashboard)/loading.tsx",
            ...MODULE_LAYOUTS,
        ])
        const offenders = ALL_VIEWS.filter((rel) => {
            if (allowed.has(rel)) return false
            const src = readFileSync(join(FRONTEND_ROOT, rel), "utf8")
            return /<PageContainer[\s>]/.test(src)
        })
        expect(offenders.map((rel) => `${rel}: anida <PageContainer>; el margen exterior es propiedad exclusiva del layout del módulo (ADR-0183)`)).toEqual([])
    })

    it("ningún <TabsContent> omite mt-0", () => {
        const offenders: string[] = []
        for (const rel of [...collectTsx("app"), ...collectTsx("features")]) {
            const src = readFileSync(join(FRONTEND_ROOT, rel), "utf8")
            const matches = src.matchAll(/<TabsContent\b[^>]*>/g)
            for (const match of matches) {
                const tag = match[0]
                if (!/\bmt-0\b/.test(tag)) {
                    offenders.push(`${rel}: <TabsContent> sin mt-0 hereda mt-2 de components/ui/tabs.tsx`)
                }
            }
        }
        expect(offenders).toEqual([])
    })

    it("PageLayoutSkeleton y TreasuryFallback no añaden padding exterior duplicado", () => {
        const skeletons = readFileSync(join(FRONTEND_ROOT, "components/shared/LayoutSkeletons.tsx"), "utf8")
        expect(skeletons).not.toMatch(/<div className="p-4 space-y-4">/)

        const treasuryLayout = readFileSync(join(FRONTEND_ROOT, "app/(dashboard)/treasury/layout.tsx"), "utf8")
        expect(treasuryLayout).not.toMatch(/<div className="space-y-4 p-4">/)
    })
})
