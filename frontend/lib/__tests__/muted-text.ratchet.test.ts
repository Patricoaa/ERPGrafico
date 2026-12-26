import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * Secondary text keeps the `text-muted-foreground` token at full strength (P2-12). The token is already
 * the secondary tone; thinning it with an opacity (`text-muted-foreground/60`) takes a label from 9:1
 * to ~2.2:1 on a light surface, below the 4.5:1 minimum. Opacities from /0 to /89 are debt: the BASELINE
 * lists the files that still carry them (2026-12-24 audit); a file never gets more and a new file gets none.
 * When a file is migrated, lower or remove its entry. Decorative icons and borders do not use `text-`.
 */
const DIM_MUTED = /(?<![\w-])(?:[a-z-]+:)*text-muted-foreground\/(?:[0-9]|[1-8][0-9])\b/g

const BASELINE: Record<string, number> = {
    "app/login/page.tsx": 1,
    "components/entity-view/surfaces/Collection.tsx": 3,
    "components/selectors/AdvancedSaleOrderSelector.tsx": 1,
    "components/selectors/AttachmentSourceSelector.tsx": 2,
    "components/selectors/ProductGridPicker/CategoryDropdown.tsx": 1,
    "components/selectors/ProductGridPicker/ProductCard.tsx": 4,
    "components/selectors/ProductSelector.tsx": 2,
    "components/selectors/UoMSelector.tsx": 4,
    "components/shared/ApprovalRequestBanner.tsx": 1,
    "components/shared/AttachmentList.tsx": 1,
    "components/shared/BaseModal.tsx": 1,
    "components/shared/ChoiceCard.tsx": 4,
    "components/shared/CollapsibleSection.tsx": 2,
    "components/shared/DataTableCells.tsx": 4,
    "components/shared/DatePicker.tsx": 1,
    "components/shared/DteEmitLaterSwitch.tsx": 1,
    "components/shared/EmptyState.tsx": 1,
    "components/shared/EntityCard.tsx": 6,
    "components/shared/FormLineItemsTable.tsx": 2,
    "components/shared/FormSelectionGroup.tsx": 1,
    "components/shared/LabeledCheckbox.tsx": 1,
    "components/shared/LabeledContainer.tsx": 2,
    "components/shared/LabeledInput.tsx": 3,
    "components/shared/LabeledSelect.tsx": 3,
    "components/shared/LabeledSwitch.tsx": 2,
    "components/shared/MultiSelectTagInput.tsx": 4,
    "components/shared/MultiTagInput.tsx": 2,
    "components/shared/PrintableReceipt.tsx": 5,
    "components/shared/RelatedDocumentsTable.tsx": 4,
    "components/shared/SearchBar.tsx": 4,
    "components/shared/Section/SectionHeader.tsx": 1,
    "components/shared/SectionHeader.tsx": 1,
    "components/shared/SelectorTrigger.tsx": 2,
    "components/shared/WizardStepsSidebar.tsx": 4,
    "components/shared/manufacturing/ManufacturingSpecsPanel.tsx": 5,
    "components/ui/error-boundary.tsx": 1,
    "features/accounting/components/AccountingLinesTable.tsx": 1,
    "features/accounting/entity-view/ledgerDate.kind.tsx": 1,
    "features/audit/components/ActivitySidebar.tsx": 8,
    "features/audit/components/AuditTimeline.tsx": 6,
    "features/comments/components/CommentItem.tsx": 3,
    "features/comments/components/CommentsPanel.tsx": 2,
    "features/finance/bank-reconciliation/components/ReconciliationIntelligencePanel.tsx": 1,
    "features/finance/bank-reconciliation/components/StatementDetailPanel.tsx": 1,
    "features/finance/bank-reconciliation/components/StatementImportModal.tsx": 1,
    "features/finance/components/AccountingEquationCard.tsx": 3,
    "features/inventory/components/AttributeValuesSummary.tsx": 1,
    "features/inventory/components/CategoryDrawer.tsx": 1,
    "features/inventory/components/CostCalculatorModal.tsx": 2,
    "features/inventory/components/product/ProductManufacturingTab.tsx": 1,
    "features/inventory/entity-view/category.entity.tsx": 1,
    "features/notes/components/sidebars/NoteItemsSummary.tsx": 4,
    "features/partners/entity-view/partner.entity.tsx": 1,
    "features/pos/components/Cart.tsx": 1,
    "features/pos/components/POSReport.tsx": 2,
    "features/production/components/BOMDrawer.tsx": 4,
    "features/production/components/BOMLineSubstitutesSection.tsx": 1,
    "features/production/components/MobileStageDrawer.tsx": 4,
    "features/production/components/WizardRightSidebar.tsx": 3,
    "features/profile/components/ProfileSidePanel.tsx": 2,
    "features/purchasing/components/checkout/PurchaseOrderSummaryCard.tsx": 4,
    "features/sales/components/checkout/OrderSummaryCard.tsx": 7,
    "features/tax/components/DeclarationWizard.tsx": 10,
    "features/treasury/components/BankAccountsSection.tsx": 1,
    "features/treasury/components/BankPositionSection.tsx": 1,
    "features/treasury/components/PaymentMethodSelector.tsx": 1,
    "features/treasury/entity-view/movementPath.tsx": 1,
    "features/workflow/components/TaskEvidenceControl.tsx": 1,
    "features/workflow/components/TaskInbox.tsx": 23,
    "features/workflow/components/TaskInboxModal.tsx": 1,
    "lib/movement-icons.ts": 1,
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

describe("texto secundario sin opacidad (P2-12)", () => {
    it("ningún archivo suma `text-muted-foreground/<90` por encima de su línea base", () => {
        const over: string[] = []
        for (const root of ROOTS) {
            for (const file of sources(join(ROOT, root))) {
                const rel = relative(ROOT, file).split("\\").join("/")
                const count = (readFileSync(file, "utf8").match(DIM_MUTED) ?? []).length
                if (count > (BASELINE[rel] ?? 0)) over.push(`${rel}: ${count} (base ${BASELINE[rel] ?? 0})`)
            }
        }
        expect(over, "Usa `text-muted-foreground` sin opacidad para el texto secundario").toEqual([])
    })
})
