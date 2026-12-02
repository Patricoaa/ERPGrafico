import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * Modal policy ratchet (component-modal.md). Operation modals stay modals (no record, so no EntityDrawer);
 * what they share is a verifiable shape, like drawers and client views:
 *   - name ends in `Modal`;
 *   - every `<BaseModal>` declares `icon`;
 *   - a custom `footer` goes through `FormFooter`;
 *   - `size` is explicit and belongs to the modal's form.
 * Every file that mounts `<BaseModal>` must be classified here. The EXCEPTIONS lists are the current debt:
 * they only shrink (a fixed file must leave the list, or the "stale" test fails).
 */
type OperationForm = "decision" | "action" | "import" | "selection" | "lines" | "review"
type Kind = "operation" | "primitive" | "workspace" | "viewer" | "wizard" | "host"
type Entry = { kind: "operation"; form: OperationForm } | { kind: Exclude<Kind, "operation"> }

/** Allowed `size` per operation form. */
const SIZES: Record<OperationForm, readonly string[]> = {
    decision: ["xs"],
    action: ["sm", "md"],
    import: ["sm", "md"],
    selection: ["lg", "xl"],
    lines: ["lg", "xl"],
    review: ["lg"],
}

const CLASSIFICATION: Record<string, Entry> = {
    "components/entity-view/surfaces/Collection.tsx": { kind: "primitive" },
    "components/selectors/AccountSelector.tsx": { kind: "primitive" },
    "components/selectors/ProductGridPicker/VariantSelectorModal.tsx": { kind: "primitive" },
    "components/selectors/ProductSelector.tsx": { kind: "primitive" },
    "components/shared/ActionConfirmModal.tsx": { kind: "primitive" },
    "components/shared/DatePicker.tsx": { kind: "primitive" },
    "components/shared/DocumentCompletionModal.tsx": { kind: "operation", form: "action" },
    "components/shared/GenericWizard.tsx": { kind: "primitive" },
    "components/shared/NumpadModal.tsx": { kind: "primitive" },
    "components/shared/UnsavedChangesDialog.tsx": { kind: "primitive" },
    "components/tools/CostCalculatorModal.tsx": { kind: "viewer" },
    "features/accounting/components/AccountingSettingsModal.tsx": { kind: "workspace" },
    "features/accounting/components/closures/AccountingPeriodCloseChecklist.tsx": { kind: "operation", form: "review" },
    "features/accounting/components/closures/FiscalYearClosingWizard.tsx": { kind: "wizard" },
    "features/accounting/components/rcv/RcvImportModal.tsx": { kind: "operation", form: "import" },
    "features/billing/components/InvoiceRegistrationModal.tsx": { kind: "operation", form: "lines" },
    "features/credits/components/CreditAssignmentModal.tsx": { kind: "operation", form: "action" },
    "features/documents/components/DocumentPreviewModal.tsx": { kind: "viewer" },
    "features/finance/bank-reconciliation/components/AutoMatchProgressModal.tsx": { kind: "viewer" },
    "features/finance/bank-reconciliation/components/ExclusionModal.tsx": { kind: "operation", form: "decision" },
    "features/finance/bank-reconciliation/components/ReconciliationPanel.tsx": { kind: "host" },
    "features/finance/bank-reconciliation/components/SplitAllocationDialog.tsx": { kind: "operation", form: "action" },
    "features/finance/bank-reconciliation/components/StatementImportModal.tsx": { kind: "operation", form: "import" },
    "features/finance/components/BudgetEditor.tsx": { kind: "viewer" },
    "features/finance/components/BudgetExecutionPanel.tsx": { kind: "host" },
    "features/finance/components/BudgetsClientView.tsx": { kind: "host" },
    "features/finance/components/CashFlowTable.tsx": { kind: "host" },
    "features/finance/components/MappingConfigModal.tsx": { kind: "viewer" },
    "features/hr/components/HRSettingsModal.tsx": { kind: "workspace" },
    "features/hr/components/payrolls/PayrollPickerModal.tsx": { kind: "viewer" },
    "features/inventory/components/ArchivingRestrictionsModal.tsx": { kind: "operation", form: "action" },
    "features/inventory/components/BarcodeModal.tsx": { kind: "viewer" },
    "features/inventory/components/InventoryCountClientView.tsx": { kind: "host" },
    "features/inventory/components/InventorySettingsModal.tsx": { kind: "workspace" },
    "features/inventory/components/ProductAnalyticsModal.tsx": { kind: "viewer" },
    "features/inventory/components/ProductDrawer.tsx": { kind: "host" },
    "features/orders/components/AnnulPaymentModal.tsx": { kind: "operation", form: "action" },
    "features/orders/components/NoteLogisticsModal.tsx": { kind: "operation", form: "lines" },
    "features/orders/components/PaymentHistoryModal.tsx": { kind: "viewer" },
    "features/partners/components/AddPartnerModal.tsx": { kind: "operation", form: "action" },
    "features/partners/components/EquityMovementModals.tsx": { kind: "operation", form: "action" },
    "features/pos/components/CartItem.tsx": { kind: "host" },
    "features/pos/components/DraftCartsClientView.tsx": { kind: "host" },
    "features/pos/components/POSClientView.tsx": { kind: "host" },
    "features/pos/components/SalesOrdersModal.tsx": { kind: "viewer" },
    "features/pos/components/SessionCloseModal.tsx": { kind: "workspace" },
    "features/pos/operator/OperatorPickerModal.tsx": { kind: "viewer" },
    "features/production/components/WorkOrderWizard.tsx": { kind: "wizard" },
    "features/profile/components/EmployeePayrollModal.tsx": { kind: "viewer" },
    "features/profile/components/PayrollPaymentsModal.tsx": { kind: "viewer" },
    "features/profile/components/ProfileSettingsModal.tsx": { kind: "workspace" },
    "features/purchasing/components/PurchaseOrderModal.tsx": { kind: "host" },
    "features/purchasing/components/PurchasingSettingsModal.tsx": { kind: "workspace" },
    "features/purchasing/components/ReceiptModal.tsx": { kind: "operation", form: "lines" },
    "features/purchasing/components/SubscriptionHistoryModal.tsx": { kind: "viewer" },
    "features/sales/components/checkout/SalesCheckoutWizardView.tsx": { kind: "wizard" },
    "features/sales/components/DeliveryDrawer.tsx": { kind: "operation", form: "lines" },
    "features/sales/components/SalesSettingsModal.tsx": { kind: "workspace" },
    "features/settings/components/GlobalSettingsModal.tsx": { kind: "workspace" },
    "features/settings/components/HRSettingsView.tsx": { kind: "host" },
    "features/settings/components/RcvApiKeyModal.tsx": { kind: "operation", form: "import" },
    "features/tax/components/DeclarationWizard.tsx": { kind: "wizard" },
    "features/treasury/card-statements/AddChargeModal.tsx": { kind: "operation", form: "action" },
    "features/treasury/card-statements/BillChargesModal.tsx": { kind: "operation", form: "selection" },
    "features/treasury/card-statements/PayStatementModal.tsx": { kind: "operation", form: "action" },
    "features/treasury/checks/CheckDepositModal.tsx": { kind: "operation", form: "action" },
    "features/treasury/components/MonthlyInvoiceModal.tsx": { kind: "operation", form: "action" },
    "features/treasury/components/PaymentMethodSelector.tsx": { kind: "primitive" },
    "features/treasury/components/PaymentModal.tsx": { kind: "operation", form: "action" },
    "features/treasury/components/PaymentReferenceModal.tsx": { kind: "operation", form: "action" },
    "features/treasury/components/TerminalBatchesClientView.tsx": { kind: "host" },
    "features/treasury/components/TerminalBatchSelectionModal.tsx": { kind: "operation", form: "selection" },
    "features/treasury/components/TerminalSyncModal.tsx": { kind: "operation", form: "action" },
    "features/treasury/components/TreasurySettingsModal.tsx": { kind: "workspace" },
    "features/treasury/loans/LoanDetailModal.tsx": { kind: "host" },
    "features/treasury/loans/LoanInstallmentReadonlyModal.tsx": { kind: "viewer" },
    "features/treasury/loans/LoanPayInstallmentModal.tsx": { kind: "operation", form: "action" },
    "features/treasury/loans/LoanViewDrawer.tsx": { kind: "host" },
    "features/treasury/loans/PrepayLoanModal.tsx": { kind: "operation", form: "action" },
    "features/workflow/components/ApprovalPoliciesView.tsx": { kind: "host" },
    "features/workflow/components/TaskInboxModal.tsx": { kind: "viewer" },
}

/** Operation modals whose name does not end in `Modal` (task 2.2). */
const NAME_EXCEPTIONS: Record<string, string> = {
    "features/accounting/components/closures/AccountingPeriodCloseChecklist.tsx": "pendiente 2.2: renombrar",
    "features/finance/bank-reconciliation/components/SplitAllocationDialog.tsx": "pendiente 2.2: renombrar",
    "features/partners/components/EquityMovementModals.tsx": "pendiente 2.2: renombrar",
    "features/sales/components/DeliveryDrawer.tsx": "pendiente 2.2: renombrar"
}
/** Operation modals with a `<BaseModal>` that lacks `icon` (task 2.3). */
const ICON_EXCEPTIONS: Record<string, string> = {
    "components/shared/DocumentCompletionModal.tsx": "pendiente 2.3: declarar icon",
    "features/accounting/components/rcv/RcvImportModal.tsx": "pendiente 2.3: declarar icon",
    "features/credits/components/CreditAssignmentModal.tsx": "pendiente 2.3: declarar icon",
    "features/orders/components/AnnulPaymentModal.tsx": "pendiente 2.3: declarar icon",
    "features/orders/components/NoteLogisticsModal.tsx": "pendiente 2.3: declarar icon",
    "features/partners/components/AddPartnerModal.tsx": "pendiente 2.3: declarar icon",
    "features/partners/components/EquityMovementModals.tsx": "pendiente 2.3: declarar icon",
    "features/treasury/card-statements/AddChargeModal.tsx": "pendiente 2.3: declarar icon",
    "features/treasury/card-statements/BillChargesModal.tsx": "pendiente 2.3: declarar icon",
    "features/treasury/card-statements/PayStatementModal.tsx": "pendiente 2.3: declarar icon",
    "features/treasury/checks/CheckDepositModal.tsx": "pendiente 2.3: declarar icon",
    "features/treasury/components/MonthlyInvoiceModal.tsx": "pendiente 2.3: declarar icon",
    "features/treasury/components/PaymentModal.tsx": "pendiente 2.3: declarar icon",
    "features/treasury/components/TerminalSyncModal.tsx": "pendiente 2.3: declarar icon",
    "features/treasury/loans/LoanPayInstallmentModal.tsx": "pendiente 2.3: declarar icon",
    "features/treasury/loans/PrepayLoanModal.tsx": "pendiente 2.3: declarar icon"
}
/** Operation modals with a custom `footer` that does not use `FormFooter` (task 2.3). */
const FOOTER_EXCEPTIONS: Record<string, string> = {
    "components/shared/DocumentCompletionModal.tsx": "pendiente 2.3: usar FormFooter",
    "features/accounting/components/closures/AccountingPeriodCloseChecklist.tsx": "pendiente 2.3: usar FormFooter",
    "features/finance/bank-reconciliation/components/StatementImportModal.tsx": "pendiente 2.3: usar FormFooter",
    "features/orders/components/AnnulPaymentModal.tsx": "pendiente 2.3: usar FormFooter",
    "features/orders/components/NoteLogisticsModal.tsx": "pendiente 2.3: usar FormFooter",
    "features/partners/components/AddPartnerModal.tsx": "pendiente 2.3: usar FormFooter",
    "features/partners/components/EquityMovementModals.tsx": "pendiente 2.3: usar FormFooter",
    "features/treasury/card-statements/AddChargeModal.tsx": "pendiente 2.3: usar FormFooter",
    "features/treasury/card-statements/BillChargesModal.tsx": "pendiente 2.3: usar FormFooter",
    "features/treasury/card-statements/PayStatementModal.tsx": "pendiente 2.3: usar FormFooter",
    "features/treasury/components/PaymentReferenceModal.tsx": "pendiente 2.3: usar FormFooter"
}
/** Operation modals with no explicit `size` or one outside their form's sizes (task 2.4). */
const SIZE_EXCEPTIONS: Record<string, string> = {
    "features/finance/bank-reconciliation/components/SplitAllocationDialog.tsx": "pendiente 2.4: tamaño según la forma",
    "features/finance/bank-reconciliation/components/StatementImportModal.tsx": "pendiente 2.4: tamaño según la forma",
    "features/orders/components/AnnulPaymentModal.tsx": "pendiente 2.4: tamaño según la forma",
    "features/partners/components/AddPartnerModal.tsx": "pendiente 2.4: tamaño según la forma",
    "features/treasury/components/MonthlyInvoiceModal.tsx": "pendiente 2.4: tamaño según la forma",
    "features/treasury/components/PaymentModal.tsx": "pendiente 2.4: tamaño según la forma",
    "features/treasury/components/PaymentReferenceModal.tsx": "pendiente 2.4: tamaño según la forma",
    "features/treasury/loans/LoanPayInstallmentModal.tsx": "pendiente 2.4: tamaño según la forma",
    "features/treasury/loans/PrepayLoanModal.tsx": "pendiente 2.4: tamaño según la forma"
}

/** Hand-mounted `<Dialog>` / `<AlertDialog>` outside `BaseModal`. */
const DIALOG_ALLOWED: Record<string, string> = {
    "components/shared/BaseModal.tsx": "modal primitive",
    "components/shared/UniversalSearch.tsx": "command palette",
    "features/accounting/hooks/useReopenConfirm.tsx": "pendiente: usar ActionConfirmModal",
    "features/workflow/components/ApprovalPoliciesView.tsx": "pendiente: usar BaseModal",
}
/** `window.confirm` call sites (use `ActionConfirmModal`). */
const NATIVE_CONFIRM_ALLOWED: Record<string, string> = {
    "features/accounting/components/EntriesClientView.tsx": "pendiente: ActionConfirmModal (eliminar, reversar)",
    "features/hr/components/PayrollClientView.tsx": "pendiente: ActionConfirmModal (generar, eliminar borrador)",
}

const ROOT = process.cwd()
const DIRS = ["features", "components", "app"]
const BASE_MODAL = /<BaseModal(?=[\s>])/g
const DIALOG = /<(Alert)?Dialog(?=[\s>])/
const NATIVE_CONFIRM = /(^|[^\w.])confirm\(/m

function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        if (statSync(full).isDirectory()) {
            if (name === "node_modules" || name === ".next" || name === "__tests__") continue
            walk(full, out)
        } else if (name.endsWith(".tsx") && !/\.(test|stories)\.tsx$/.test(name)) {
            out.push(full)
        }
    }
    return out
}

/** Opening tags of every `<BaseModal ...>` in the source (brace-aware, so `=>` and JSX props do not end the tag). */
function baseModalTags(source: string): string[] {
    const tags: string[] = []
    for (const match of source.matchAll(BASE_MODAL)) {
        let depth = 0
        let i = (match.index ?? 0) + match[0].length
        for (; i < source.length; i++) {
            const ch = source[i]
            if (ch === "{") depth++
            else if (ch === "}") depth--
            else if (ch === ">" && depth === 0 && source[i - 1] !== "=") break
        }
        tags.push(source.slice(match.index ?? 0, i))
    }
    return tags
}

const files = DIRS.flatMap((dir) => walk(join(ROOT, dir))).map((file) => ({
    path: relative(ROOT, file),
    source: readFileSync(file, "utf8"),
}))
const modalFiles = files.filter((f) => new RegExp(BASE_MODAL.source).test(f.source))

type Check = (path: string, source: string, entry: Extract<Entry, { kind: "operation" }>) => boolean
const checks: Record<string, { violates: Check; exceptions: Record<string, string> }> = {
    "name ends in Modal": {
        violates: (path) => !/Modal\.tsx$/.test(path),
        exceptions: NAME_EXCEPTIONS,
    },
    "every BaseModal declares icon": {
        violates: (_p, source) => !baseModalTags(source).every((tag) => /\sicon=/.test(tag)),
        exceptions: ICON_EXCEPTIONS,
    },
    "custom footer uses FormFooter": {
        violates: (_p, source) => /\sfooter=/.test(source) && !source.includes("FormFooter"),
        exceptions: FOOTER_EXCEPTIONS,
    },
    "size is explicit and fits the form": {
        violates: (_p, source, entry) =>
            !baseModalTags(source).every((tag) => {
                const size = /\ssize="(\w+)"/.exec(tag)?.[1]
                return size !== undefined && SIZES[entry.form].includes(size)
            }),
        exceptions: SIZE_EXCEPTIONS,
    },
}

describe("modal policy ratchet", () => {
    it("every file that mounts <BaseModal> is classified", () => {
        expect(modalFiles.map((f) => f.path).filter((p) => !(p in CLASSIFICATION)).sort()).toEqual([])
    })

    it("the classification has no stale entries", () => {
        const mounting = new Set(modalFiles.map((f) => f.path))
        expect(Object.keys(CLASSIFICATION).filter((p) => !mounting.has(p)).sort()).toEqual([])
    })

    for (const [rule, { violates, exceptions }] of Object.entries(checks)) {
        const failing = modalFiles.flatMap((f) => {
            const entry = CLASSIFICATION[f.path]
            return entry?.kind === "operation" && violates(f.path, f.source, entry) ? [f.path] : []
        })

        it(`operation modals: ${rule} (outside the exceptions)`, () => {
            expect(failing.filter((p) => !(p in exceptions)).sort()).toEqual([])
        })

        it(`operation modals: ${rule} has no stale exceptions`, () => {
            expect(Object.keys(exceptions).filter((p) => !failing.includes(p)).sort()).toEqual([])
        })
    }

    it("no hand-mounted <Dialog> outside the allowlist", () => {
        const mounting = files.filter((f) => DIALOG.test(f.source)).map((f) => f.path)
        expect(mounting.filter((p) => !(p in DIALOG_ALLOWED)).sort()).toEqual([])
        expect(Object.keys(DIALOG_ALLOWED).filter((p) => !mounting.includes(p)).sort()).toEqual([])
    })

    it("no native confirm() outside the allowlist", () => {
        const calling = files.filter((f) => NATIVE_CONFIRM.test(f.source)).map((f) => f.path)
        expect(calling.filter((p) => !(p in NATIVE_CONFIRM_ALLOWED)).sort()).toEqual([])
        expect(Object.keys(NATIVE_CONFIRM_ALLOWED).filter((p) => !calling.includes(p)).sort()).toEqual([])
    })
})
