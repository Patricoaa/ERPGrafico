import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * Percentages carry a decimal comma (P2-6): `formatPercent(value, decimals)` from `@/lib/money`.
 * `value.toFixed(1) + "%"` prints a decimal point (`36.0%`). The BASELINE lists the files that still do it
 * (the debt of the 2026-12-24 audit); a file never gets more occurrences and a new file gets none.
 * When a file is migrated, lower or remove its entry.
 */
const PERCENT_TOFIXED = /toFixed\(\d\)\s*\}?\s*(?:\+\s*)?[`'"]?\s*%|toFixed\(\d\)\}%/g

const BASELINE: Record<string, number> = {
    "features/finance/components/BIAnalyticsDashboard.tsx": 1,
    "features/finance/components/RatiosDashboard.tsx": 1,
    "features/finance/entity-view/financialStatement.entity.tsx": 1,
    "features/inventory/analytics/CostsBlock.tsx": 1,
    "features/inventory/analytics/LdmComposition.tsx": 1,
    "features/inventory/analytics/ProductionBlock.tsx": 1,
    "features/inventory/analytics/SalesBlock.tsx": 1,
    "features/inventory/analytics/composeCosts.ts": 4,
    "features/inventory/analytics/composeOverview.ts": 1,
    "features/inventory/analytics/composePricing.ts": 2,
    "features/inventory/analytics/composeProcurement.ts": 1,
    "features/inventory/analytics/composeProduction.ts": 2,
    "features/inventory/analytics/composeSales.ts": 3,
    "features/inventory/analytics/composeStock.ts": 1,
    "features/inventory/analytics/composeSubscription.ts": 1,
    "features/partners/components/AddPartnerModal.tsx": 1,
    "features/partners/components/PartnerParticipationHistory.tsx": 1,
    "features/partners/components/PartnerParticipationPanel.tsx": 1,
    "features/partners/components/partnerAnalyticsScreen.ts": 1,
    "features/partners/entity-view/partnerEntry.entity.tsx": 2,
    "features/treasury/card-statements/CardStatementsClientView.tsx": 1,
    "features/treasury/card-statements/CreditUtilizationRing.tsx": 1,
    "features/treasury/card-statements/UnbilledChargesClientView.tsx": 1,
    "features/treasury/components/pos-session/SummaryTab.tsx": 2,
    "features/treasury/loans/LoanViewDrawer.tsx": 2,
    "lib/utils/export-report.ts": 1,
}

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
                const count = (readFileSync(file, "utf8").match(PERCENT_TOFIXED) ?? []).length
                if (count > (BASELINE[rel] ?? 0)) over.push(`${rel}: ${count} (base ${BASELINE[rel] ?? 0})`)
            }
        }
        expect(over, "Usa formatPercent de @/lib/money en vez de toFixed(n) + '%'").toEqual([])
    })
})
