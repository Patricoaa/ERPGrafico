/**
 * Clasificación del registro `ENTITY_DRAWERS` (ADR-0170 fase 8), compartida por las pruebas de
 * contrato del marco y del cuerpo (ADR-0172). `entity` renderiza `EntityDrawer`, `document` una ficha
 * documental y `exception` es un motivo escrito de por qué no.
 */
export type Entry =
    | { kind: "entity"; file: string }
    | { kind: "document"; file: string }
    | { kind: "exception"; reason: string }

export const E = (file: string): Entry => ({ kind: "entity", file })
export const D = (file: string): Entry => ({ kind: "document", file })
export const X = (reason: string): Entry => ({ kind: "exception", reason })

const PRODUCT = "features/inventory/components/ProductDrawer.tsx"
const ACCOUNT = "features/finance/components/AccountDrawer.tsx"
const POS_TERMINAL = "features/sales/components/PosTerminalDrawer.tsx"

export const CLASSIFICATION: Record<string, Entry> = {
    // catalog / master / record (EntityDrawer)
    "contacts.contact": E("features/contacts/components/ContactDrawer.tsx"),
    "contacts.partner": E("features/partners/components/PartnerDrawer.tsx"),
    "treasury.treasuryaccount": E("features/treasury/components/TreasuryAccountDrawer.tsx"),
    "inventory.product": E(PRODUCT),
    "inventory.subscription": E("features/purchasing/components/SubscriptionDrawer.tsx"),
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
    "treasury.terminalsettlement": E("features/treasury/components/TerminalSettlementDrawer.tsx"),
    "treasury.terminalsettlementadjustment": E("features/treasury/components/TerminalSettlementAdjustmentDrawer.tsx"),
    "treasury.terminalsyncrun": E("features/treasury/components/TerminalSyncRunDrawer.tsx"),
    "treasury.treasurymovement": E("features/treasury/components/CashMovementDrawer.tsx"),
    "treasury.terminalbatch": E("features/treasury/components/TerminalBatchDrawer.tsx"),
    "inventory.stockmove": E("features/inventory/components/StockMoveDrawer.tsx"),
    "tax.fiscalmatch": E("features/tax/components/FiscalMatchDrawer.tsx"),
    // documents (DocumentSheet / DocumentDrawerShell)
    // View = document sheet (DocumentDrawerShell); draft create/edit lives in JournalEntryEditDrawer.tsx (auto-checked as entity).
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
    "contacts.profitdistributionresolution": D("features/partners/components/ProfitDistributionDrawer.tsx"),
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

/**
 * Origen del documento: `system` = lo generan otros flujos (pagos, sincronizaciones) y nunca se edita,
 * así que corresponde al arquetipo `record` (ADR-0172 §5). Ausente = `user`.
 */
export const DOCUMENT_ORIGIN: Record<string, "user" | "system"> = {
}
