import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it, vi } from "vitest"

vi.mock("next/dynamic", () => ({ default: () => () => null }))
import { ENTITY_DRAWERS } from "../entity-drawers"

/**
 * ADR-0170 phase 8: every `ENTITY_DRAWERS` entry is classified. `entity` renders `EntityDrawer`,
 * `document` renders a document sheet (`DocumentSheet` / `DocumentDrawerShell`), and `exception`
 * is a documented reason it does not (wizards, operation forms, legacy, pending migration).
 * A new registry entry fails this test until it is classified, so the frame cannot erode silently.
 */
type Entry =
    | { kind: "entity"; file: string }
    | { kind: "document"; file: string }
    | { kind: "exception"; reason: string }

const E = (file: string): Entry => ({ kind: "entity", file })
const D = (file: string): Entry => ({ kind: "document", file })
const X = (reason: string): Entry => ({ kind: "exception", reason })

const PRODUCT = "features/inventory/components/ProductDrawer.tsx"
const ACCOUNT = "features/finance/components/AccountDrawer.tsx"
const POS_TERMINAL = "features/sales/components/PosTerminalDrawer.tsx"

const CLASSIFICATION: Record<string, Entry> = {
    // catalog / master / record (EntityDrawer)
    "contacts.contact": E("features/contacts/components/ContactDrawer.tsx"),
    "contacts.partner": E("features/partners/components/PartnerDrawer.tsx"),
    "treasury.treasuryaccount": E("features/treasury/components/TreasuryAccountDrawer.tsx"),
    "inventory.product": E(PRODUCT),
    "inventory.subscription": E(PRODUCT),
    "inventory.pricingrule": E(PRODUCT),
    "inventory.category": E("features/inventory/components/CategoryDrawer.tsx"),
    "inventory.warehouse": E("features/inventory/components/WarehouseDrawer.tsx"),
    "inventory.uom": E("features/inventory/components/UoMDrawer.tsx"),
    "inventory.uomcategory": E("features/inventory/components/UoMCategoryDrawer.tsx"),
    "inventory.attribute": E("features/inventory/components/AttributeDrawer.tsx"),
    "hr.employee": E("features/hr/components/EmployeeDrawer.tsx"),
    "hr.absence": E("features/hr/components/AbsenceDrawer.tsx"),
    "hr.payrollconcept": E("features/settings/components/PayrollConceptDrawer.tsx"),
    "core.user": E("features/users/components/UserDrawer.tsx"),
    "accounting.account": E(ACCOUNT),
    "treasury.terminal": E(POS_TERMINAL),
    "treasury.posterminal": E(POS_TERMINAL),
    "treasury.terminalprovider": E("features/treasury/components/ProviderDrawer.tsx"),
    "treasury.terminaldevice": E("features/treasury/components/DeviceDrawer.tsx"),
    "treasury.bank": E("features/treasury/components/BankDrawer.tsx"),
    "treasury.paymentmethod": E("features/treasury/components/PaymentMethodDrawer.tsx"),
    "settings.group": E("features/users/components/GroupDrawer.tsx"),
    "production.bom": E("features/production/components/BOMDrawer.tsx"),
    "accounting.rcvdocument": E("features/accounting/components/rcv/RcvDocumentDrawer.tsx"),
    "treasury.terminalsale": E("features/treasury/components/TerminalSaleDrawer.tsx"),
    "treasury.terminalsyncrun": E("features/treasury/components/TerminalSyncRunDrawer.tsx"),
    "tax.fiscalmatch": E("features/tax/components/FiscalMatchDrawer.tsx"),
    // documents (DocumentSheet / DocumentDrawerShell)
    // View = document sheet (DocumentDrawerShell); draft create/edit = EntityDrawer master in the same file.
    "accounting.journalentry": D("features/accounting/components/JournalEntryDrawer.tsx"),
    "purchasing.purchasereceipt": D("features/purchasing/components/PurchaseReceiptDrawer.tsx"),
    "purchasing.purchasereturn": D("features/purchasing/components/PurchaseReturnDrawer.tsx"),
    "treasury.check": D("features/treasury/checks/CheckDrawer.tsx"),
    "sales.saleorder": D("features/orders/components/sheet/OrderSheet.tsx"),
    "purchasing.purchaseorder": D("features/orders/components/sheet/OrderSheet.tsx"),
    "billing.invoice": D("features/orders/components/sheet/InvoiceSheet.tsx"),
    "sales.saledelivery": D("features/sales/components/SaleDeliveryDrawer.tsx"),
    "sales.salereturn": D("features/sales/components/SaleReturnDrawer.tsx"),
    "inventory.inventorydocument": D("features/inventory/components/InventoryDocumentDrawer.tsx"),
    "treasury.treasurymovement": D("features/treasury/components/CashMovementDrawer.tsx"),
    "treasury.terminalbatch": D("features/treasury/components/TerminalBatchDrawer.tsx"),
    "contacts.profitdistributionresolution": D("features/partners/components/ProfitDistributionDrawer.tsx"),
    "inventory.stockmove": D("features/inventory/components/StockMoveDrawer.tsx"),
    "finance.payment": D("features/treasury/components/PaymentSheet.tsx"),
    "treasury.bankstatement": D("features/treasury/components/BankStatementSheet.tsx"),
    "treasury.possession": D("features/treasury/components/POSSessionSheet.tsx"),
    "tax.accountingperiod": D("features/tax/components/AccountingPeriodSheet.tsx"),
    "tax.f29declaration": D("features/tax/components/F29DeclarationSheet.tsx"),
    // exceptions
    "production.workorder": X("wizard (ADR-0143)"),
    "tax.taxperiod": X("wizard (ADR-0143)"),
    "hr.payroll": D("features/hr/components/payrolls/PayrollDetailDrawer.tsx"),
    "inventory.inventorycount": D("features/inventory/components/InventoryCountDetailDrawer.tsx"),
    "treasury.bankloan": D("features/treasury/loans/LoanViewDrawer.tsx"),
    "accounting.budget": X("matrix editor (accounts × 12 months): operation surface, not a record sheet"),
    "treasury.creditcardstatement": E("features/treasury/card-statements/StatementDetailDrawer.tsx"),
    "pos.session": X("embedded POS mode (spec §2)"),
    "hr.employeemovement": E("features/hr/components/EmployeeMovementDrawer.tsx"),
    "accounting.rcvimport": E("features/accounting/components/rcv/RcvImportDrawer.tsx"),
}

// The file must RENDER a frame element (not merely mention one in a comment or import), so a drawer
// cannot satisfy the contract while still mounting its own `<Drawer>`.
const FRAME_JSX = /<(EntityDrawer|DocumentDrawerShell|DocumentSheet|OrderSheet|InvoiceSheet|PaymentSheet|BankStatementSheet|POSSessionSheet|AccountingPeriodSheet|F29DeclarationSheet)[\s>/]/
const HAND_MADE_DRAWER = /<Drawer[\s>]/

describe("ENTITY_DRAWERS — marco único (ADR-0170 fase 8)", () => {
    it("clasifica exactamente las entradas del registro", () => {
        expect(Object.keys(CLASSIFICATION).sort()).toEqual(Object.keys(ENTITY_DRAWERS).sort())
    })

    it.each(Object.entries(CLASSIFICATION).filter(([, e]) => e.kind !== "exception"))("%s renderiza el marco", (_label, entry) => {
        if (entry.kind === "exception") return
        const source = readFileSync(join(process.cwd(), entry.file), "utf8")
        expect(source).toMatch(FRAME_JSX)
    })

    it.each(Object.entries(CLASSIFICATION).filter(([, e]) => e.kind !== "exception"))("%s no monta un <Drawer> a mano", (_label, entry) => {
        if (entry.kind === "exception") return
        const source = readFileSync(join(process.cwd(), entry.file), "utf8")
        // A skeleton `<Drawer>` while an id-resolver loads is the only tolerated use; it never owns the form.
        const mounts = source.match(new RegExp(HAND_MADE_DRAWER, "g")) ?? []
        expect(mounts.length).toBeLessThanOrEqual(source.includes("isLoading") || source.includes("skeleton") ? 1 : 0)
    })
})
