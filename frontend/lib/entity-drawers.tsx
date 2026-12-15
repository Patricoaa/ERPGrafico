"use client"

import type React from "react"
import dynamic from "next/dynamic"
import { SkeletonShell } from "@/components/ui/skeleton-shell"
import { useQueryClient } from "@tanstack/react-query"
import { useRecordById } from "@/hooks/useRecordById"
import type { ProductCategory, AppGroup } from "@/types/entities"
import type { Contact } from "@/features/contacts"
import type { Account } from "@/features/accounting"
import type { TreasuryAccount, Terminal, PaymentTerminalProvider, PaymentTerminalDevice, Bank, PaymentMethod } from "@/features/treasury"
import type { UoM, Attribute } from "@/features/inventory"
import type { UoMCategory } from "@/features/inventory/hooks/useUoMs"
import type {
    ProductInitialData,
    WarehouseInitialData,
    UserInitialData,
    PaymentInitialData,
    JournalEntryInitialData,
} from "@/types/forms"
import type { Employee, Absence, EmployeeMovement, PayrollConcept } from "@/types/hr"
import type { Subscription } from "@/features/purchasing"
import { getDomainConceptTitle } from "@/lib/entity-registry"

/** Lo que una regla de precio necesita para abrir su producto (ADR-0164). */
interface PricingRuleRecord {
    id: number
    product?: number | string | { id: number } | null
}

/**
 * Standard props every entity drawer receives from the global opener.
 * Per-entity adapters in ENTITY_DRAWERS map these to component-specific shapes.
 */
export interface EntityDrawerProps {
    id: number
    open: boolean
    onOpenChange: (open: boolean) => void
    /** Optional pre-fetched data to avoid round-trip when caller already has it */
    data?: unknown
    onSuccess?: () => void
    /**
     * Optional segmenter (filtro/segmentador) rendered at the bottom of the drawer.
     * Each entity drawer may optionally render this slot for data-segmentation controls.
     */
    segmenter?: React.ReactNode
    /** Vista inicial pedida por el enlace (`?view=`, ADR-0168); la ficha que no la conoce la ignora. */
    view?: string
}

const skeleton = (label: string) => <SkeletonShell isLoading={true} ariaLabel={`Cargando ${label}`} />

/**
 * Drawer de registro (ADR-0152): usa la fila si el llamador la trae (`data`) y, si solo hay id
 * (enlace profundo, relaciones), carga el registro de `endpoint` antes de montar el formulario.
 */
function RecordDrawer<T>({ endpoint, id, data, label, refetch = false, children }: {
    endpoint: string
    id: number
    data: unknown
    label: string
    /** ADR-0170: always load the detail (it carries `edit_lock`), using the row as placeholder. */
    refetch?: boolean
    children: (record: T, pending: boolean) => React.ReactNode
}) {
    const { record, isError, isPlaceholderData } = useRecordById<T>(
        endpoint,
        refetch || !data ? id : null,
        refetch && data ? { placeholderData: data as T } : undefined,
    )
    const resolved = refetch ? record ?? (data as T | undefined) : (data as T | undefined) ?? record
    if (resolved) return <>{children(resolved, refetch && (isPlaceholderData || !record))}</>
    return isError ? null : skeleton(label)
}

function PayrollDrawerEntry({ id, open, onOpenChange }: { id: number; open: boolean; onOpenChange: (open: boolean) => void }) {
    const queryClient = useQueryClient()
    return (
        <PayrollDetailDrawer
            open={open}
            onOpenChange={onOpenChange}
            payrollId={id}
            onUpdate={() => { void queryClient.invalidateQueries({ queryKey: ["hr", "payrolls"] }) }}
        />
    )
}

/** OT como pestaña (ADR-0152): guardar no cierra la pestaña, solo refresca la lista. */
function WorkOrderDrawerEntry({ id, open, onOpenChange }: { id: number; open: boolean; onOpenChange: (open: boolean) => void }) {
    const queryClient = useQueryClient()
    return (
        <WorkOrderWizard
            mode={{ kind: "manage", orderId: id }}
            open={open}
            onOpenChange={onOpenChange}
            onSuccess={() => { void queryClient.invalidateQueries({ queryKey: ["work-orders"] }) }}
        />
    )
}

function InventoryCountDrawerEntry({ id, open, onOpenChange }: { id: number; open: boolean; onOpenChange: (open: boolean) => void }) {
    const queryClient = useQueryClient()
    return (
        <InventoryCountDetailDrawer
            countId={id}
            open={open}
            onOpenChange={onOpenChange}
            onApplied={() => { void queryClient.invalidateQueries({ queryKey: ["inventory", "counts"] }) }}
        />
    )
}

const ContactDrawer = dynamic(() => import("@/features/contacts/components/ContactDrawer"), {
    ssr: false,
    loading: () => skeleton("contacto"),
})

const TreasuryAccountDrawer = dynamic(
    () => import("@/features/treasury/components/TreasuryAccountDrawer").then((m) => m.TreasuryAccountDrawer),
    { ssr: false, loading: () => skeleton("cuenta de tesorería") }
)

const WorkOrderWizard = dynamic(
    () => import("@/features/production").then((m) => m.WorkOrderWizard),
    { ssr: false, loading: () => skeleton(getDomainConceptTitle('ot').toLowerCase()) }
)

const JournalEntryDrawer = dynamic(
    () => import("@/features/accounting").then((m) => m.JournalEntryDrawer),
    { ssr: false, loading: () => skeleton("asiento contable") }
)

const UoMCategoryDrawer = dynamic(
    () => import("@/features/inventory").then((m) => m.UoMCategoryDrawer),
    { ssr: false, loading: () => skeleton("categoría de unidades") }
)

const InventoryCountDetailDrawer = dynamic(
    () => import("@/features/inventory").then((m) => m.InventoryCountDetailDrawer),
    { ssr: false, loading: () => skeleton("conteo de inventario") }
)

const LoanRecordDrawer = dynamic(
    () => import("@/features/treasury").then((m) => m.LoanRecordDrawer),
    { ssr: false, loading: () => skeleton("crédito") }
)

const DeclarationRecordWizard = dynamic(
    () => import("@/features/tax").then((m) => m.DeclarationRecordWizard),
    { ssr: false, loading: () => skeleton("declaración F29") }
)

const BankDrawer = dynamic(
    () => import("@/features/treasury").then((m) => m.BankDrawer),
    { ssr: false, loading: () => skeleton("banco") }
)

const PaymentMethodDrawer = dynamic(
    () => import("@/features/treasury").then((m) => m.PaymentMethodDrawer),
    { ssr: false, loading: () => skeleton("método de pago") }
)

const SubscriptionDrawer = dynamic(
    () => import("@/features/purchasing").then((m) => m.SubscriptionDrawer),
    { ssr: false, loading: () => skeleton("suscripción") }
)

const BOMRecordDrawer = dynamic(
    () => import("@/features/production").then((m) => m.BOMRecordDrawer),
    { ssr: false, loading: () => skeleton("lista de materiales") }
)

const BudgetRecordEditor = dynamic(
    () => import("@/features/finance").then((m) => m.BudgetRecordEditor),
    { ssr: false, loading: () => skeleton("presupuesto") }
)

const ProductByIdDrawer = dynamic(
    () => import("@/features/inventory").then((m) => m.ProductByIdDrawer),
    { ssr: false, loading: () => skeleton("producto") }
)

const ProductDrawer = dynamic(
    () => import("@/features/inventory").then((m) => m.ProductDrawer),
    { ssr: false, loading: () => skeleton("producto") }
)

const CategoryDrawer = dynamic(
    () => import("@/features/inventory").then((m) => m.CategoryDrawer),
    { ssr: false, loading: () => skeleton("categoría") }
)

const WarehouseDrawer = dynamic(
    () => import("@/features/inventory").then((m) => m.WarehouseDrawer),
    { ssr: false, loading: () => skeleton("bodega") }
)

const UoMDrawer = dynamic(
    () => import("@/features/inventory").then((m) => m.UoMDrawer),
    { ssr: false, loading: () => skeleton("unidad de medida") }
)

const AttributeDrawer = dynamic(
    () => import("@/features/inventory").then((m) => m.AttributeDrawer),
    { ssr: false, loading: () => skeleton("atributo") }
)

const EmployeeDrawer = dynamic(
    () => import("@/features/hr").then((m) => m.EmployeeDrawer),
    { ssr: false, loading: () => skeleton("empleado") }
)

const AccountRecordDrawer = dynamic(
    () => import("@/features/accounting").then((m) => m.AccountRecordDrawer),
    { ssr: false, loading: () => skeleton("cuenta contable") }
)

const PayrollDetailDrawer = dynamic(
    () => import("@/features/hr").then((m) => m.PayrollDetailDrawer),
    { ssr: false, loading: () => skeleton("liquidación") }
)

const UserDrawer = dynamic(
    () => import("@/features/users").then((m) => m.UserDrawer),
    { ssr: false, loading: () => skeleton("usuario") }
)

const PosTerminalDrawer = dynamic(
    () => import("@/features/sales").then((m) => m.PosTerminalDrawer),
    { ssr: false, loading: () => skeleton("caja") }
)

const ProviderDrawer = dynamic(
    () => import("@/features/treasury").then((m) => m.ProviderDrawer),
    { ssr: false, loading: () => skeleton("proveedor de pago") }
)

const SalesOrdersDrawer = dynamic(
    () => import("@/features/pos").then((m) => m.SalesOrdersDrawer),
    { ssr: false, loading: () => skeleton("sesión POS") }
)

const AbsenceDrawer = dynamic(
    () => import("@/features/hr").then((m) => m.AbsenceDrawer),
    { ssr: false, loading: () => skeleton("inasistencia") }
)

const PayrollConceptDrawer = dynamic(
    () => import("@/features/settings").then((m) => m.PayrollConceptDrawer),
    { ssr: false, loading: () => skeleton("concepto") }
)
const EmployeeMovementDrawer = dynamic(
    () => import("@/features/hr").then((m) => m.EmployeeMovementDrawer),
    { ssr: false, loading: () => skeleton("movimiento") }
)

const DeviceDrawer = dynamic(
    () => import("@/features/treasury").then((m) => m.DeviceDrawer),
    { ssr: false, loading: () => skeleton("terminal de cobro") }
)

const PaymentDrawer = dynamic(
    () => import("@/features/treasury").then((m) => m.PaymentDrawer),
    { ssr: false, loading: () => skeleton("pago") }
)

const OrderSheet = dynamic(
    () => import("@/features/orders").then((m) => m.OrderSheet),
    { ssr: false, loading: () => skeleton(getDomainConceptTitle('ov').toLowerCase()) }
)

const InvoiceSheet = dynamic(
    () => import("@/features/orders").then((m) => m.InvoiceSheet),
    { ssr: false, loading: () => skeleton("factura") }
)

const InventoryDocumentDrawer = dynamic(
    () => import("@/features/inventory/components/InventoryDocumentDrawer").then((m) => m.InventoryDocumentDrawer),
    { ssr: false, loading: () => skeleton("documento de inventario") }
)

const CashMovementDrawer = dynamic(
    () => import("@/features/treasury/components/CashMovementDrawer").then((m) => m.CashMovementDrawer),
    { ssr: false, loading: () => skeleton("movimiento de tesorería") }
)

const TerminalBatchDrawer = dynamic(
    () => import("@/features/treasury/components/TerminalBatchDrawer").then((m) => m.TerminalBatchDrawer),
    { ssr: false, loading: () => skeleton("lote de terminal de cobro") }
)

const RcvDocumentDrawer = dynamic(
    () => import("@/features/accounting").then((m) => m.RcvDocumentDrawer),
    { ssr: false, loading: () => skeleton("documento RCV") }
)

const RcvImportDrawer = dynamic(
    () => import("@/features/accounting").then((m) => m.RcvImportDrawer),
    { ssr: false, loading: () => skeleton("importación RCV") }
)

const FiscalMatchDrawer = dynamic(
    () => import("@/features/tax").then((m) => m.FiscalMatchDrawer),
    { ssr: false, loading: () => skeleton("cuadre") }
)

const TerminalSaleDrawer = dynamic(
    () => import("@/features/treasury").then((m) => m.TerminalSaleDrawer),
    { ssr: false, loading: () => skeleton("venta de terminal de cobro") }
)

const TerminalSettlementDrawer = dynamic(
    () => import("@/features/treasury").then((m) => m.TerminalSettlementDrawer),
    { ssr: false, loading: () => skeleton("abono de terminal de cobro") }
)

const TerminalSettlementAdjustmentDrawer = dynamic(
    () => import("@/features/treasury").then((m) => m.TerminalSettlementAdjustmentDrawer),
    { ssr: false, loading: () => skeleton("ajuste de abono") }
)

const TerminalSyncRunDrawer = dynamic(
    () => import("@/features/treasury").then((m) => m.TerminalSyncRunDrawer),
    { ssr: false, loading: () => skeleton("importación de ventas TUU") }
)

const CheckDrawer = dynamic(
    () => import("@/features/treasury").then((m) => m.CheckDrawer),
    { ssr: false, loading: () => skeleton("cheque") }
)

const PartnerDrawer = dynamic(
    () => import("@/features/partners").then((m) => m.PartnerDrawer),
    { ssr: false, loading: () => skeleton("socio") }
)

const ProfitDistributionDrawer = dynamic(
    () => import("@/features/partners").then((m) => m.ProfitDistributionDrawer),
    { ssr: false, loading: () => skeleton("distribución de resultados") }
)

const StockMoveDrawer = dynamic(
    () => import("@/features/inventory/components/StockMoveDrawer").then((m) => m.StockMoveDrawer),
    { ssr: false, loading: () => skeleton("movimiento de stock") }
)

const GroupDrawer = dynamic(
    () => import("@/features/users").then((m) => m.GroupDrawer),
    { ssr: false, loading: () => skeleton("grupo") }
)

// Obsolete drawers removed


const PurchaseCheckoutWizard = dynamic(
    () => import("@/features/purchasing").then((m) => m.PurchaseCheckoutWizard),
    { ssr: false, loading: () => skeleton("orden de compra") }
)

const PurchaseReceiptDrawer = dynamic(
    () => import("@/features/purchasing/components/PurchaseReceiptDrawer").then((m) => m.PurchaseReceiptDrawer),
    { ssr: false, loading: () => skeleton("recepción") }
)

const SaleDeliveryDrawer = dynamic(
    () => import("@/features/sales/components/SaleDeliveryDrawer").then((m) => m.SaleDeliveryDrawer),
    { ssr: false, loading: () => skeleton("despacho") }
)

const SaleReturnDrawer = dynamic(
    () => import("@/features/sales/components/SaleReturnDrawer").then((m) => m.SaleReturnDrawer),
    { ssr: false, loading: () => skeleton("devolución de venta") }
)

const PurchaseReturnDrawer = dynamic(
    () => import("@/features/purchasing/components/PurchaseReturnDrawer").then((m) => m.PurchaseReturnDrawer),
    { ssr: false, loading: () => skeleton("devolución de compra") }
)

const StatementDetailDrawer = dynamic(
    () => import("@/features/treasury").then((m) => m.StatementDetailDrawer),
    { ssr: false, loading: () => skeleton("estado de cuenta") }
)

const BankStatementDrawer = dynamic(
    () => import("@/features/treasury/components/BankStatementDrawer").then((m) => m.BankStatementDrawer),
    { ssr: false, loading: () => skeleton("cartola bancaria") }
)

export const POSSessionDrawer = dynamic(
    () => import("@/features/treasury/components/POSSessionDrawer").then((m) => m.POSSessionDrawer),
    { ssr: false, loading: () => skeleton("sesión POS") }
)

const F29DeclarationDrawer = dynamic(
    () => import("@/features/tax/components/F29DeclarationDrawer").then((m) => m.F29DeclarationDrawer),
    { ssr: false, loading: () => skeleton("declaración F29") }
)

const AccountingPeriodDrawer = dynamic(
    () => import("@/features/tax/components/AccountingPeriodDrawer").then((m) => m.AccountingPeriodDrawer),
    { ssr: false, loading: () => skeleton("período contable") }
)

/**
 * Per-entity drawer renderers. Keyed by entity registry label.
 * Add a new entry here when you want an entity to open in-context
 * instead of navigating to its detail page.
 *
 * The label MUST match an entry in ENTITY_REGISTRY (lib/entity-registry.ts).
 * Consulte the registry for canonical identity fields (icon, title, URLs).
 *
 * Drawers marked with (*) require full entity data via the `data` prop.
 * EntityBadge always satisfies this automatically (it passes the table row data).
 * For programmatic openEntity() calls without data, the form opens with minimal state.
 */
export const ENTITY_DRAWERS: Record<string, (props: EntityDrawerProps) => React.ReactNode> = {
    // ── Contacts ──────────────────────────────────────────────────────────────
    "contacts.contact": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<Contact> endpoint="/contacts" id={id} data={data} label="contacto" refetch>
            {(record, pending) => <ContactDrawer open={open} onOpenChange={onOpenChange} contact={record} recordPending={pending} onSuccess={() => onSuccess?.()} />}
        </RecordDrawer>
    ),

    // ── Treasury ──────────────────────────────────────────────────────────────
    "treasury.treasuryaccount": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<TreasuryAccount> endpoint="/treasury/accounts" id={id} data={data} label="cuenta de tesorería" refetch>
            {(record, pending) => <TreasuryAccountDrawer open={open} onOpenChange={onOpenChange} account={record} recordPending={pending} onSuccess={() => onSuccess?.()} />}
        </RecordDrawer>
    ),

    // ── Production ────────────────────────────────────────────────────────────
    "production.workorder": ({ id, open, onOpenChange }) => <WorkOrderDrawerEntry id={id} open={open} onOpenChange={onOpenChange} />,

    // ── Accounting ────────────────────────────────────────────────────────────
    // Con data → vista con datos completos; solo con id (relaciones, /d/) → vista cargada por id.
    // Sin data ni id → creación.
    "accounting.journalentry": ({ id, open, onOpenChange, data, onSuccess }) => (
        <JournalEntryDrawer
            mode={data || id ? 'view' : 'create'}
            journalEntryId={data ? undefined : id || undefined}
            open={open}
            onOpenChange={onOpenChange}
            initialData={data as JournalEntryInitialData}
            // En vista, onSuccess se dispara tras publicar/reversar desde la ficha, que sigue abierta (como en la página).
            onSuccess={data || id ? undefined : () => onSuccess?.()}
        />
    ),

    // ── Inventory ─────────────────────────────────────────────────────────────
    // Con id siempre carga el detalle: la fila del listado (o de un EntityBadge) no trae `pricing`,
    // LdM ni atributos, y el formulario los inicializaría vacíos (p. ej. un precio abierto se
    // vería como Fijo 0). Sin id → creación.
    "inventory.product": ({ id, open, onOpenChange, data, onSuccess }) => (
        id ? (
            <ProductByIdDrawer id={id} open={open} onOpenChange={onOpenChange} onSuccess={() => onSuccess?.()} />
        ) : (
            <ProductDrawer
                open={open}
                onOpenChange={onOpenChange}
                initialData={data as ProductInitialData}
                onSuccess={() => onSuccess?.()}
            />
        )
    ),
    // Categoría, almacén, UdM, atributo y regla de precio: con la fila abren directo; solo con id cargan
    // el registro (ADR-0152). Siempre en edición, igual que al abrirlos desde su lista.
    "inventory.category": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<ProductCategory> endpoint="/inventory/categories" id={id} data={data} label="categoría" refetch>
            {(record, pending) => <CategoryDrawer open={open} onOpenChange={onOpenChange} initialData={record} recordPending={pending} onSuccess={() => onSuccess?.()} />}
        </RecordDrawer>
    ),
    "inventory.warehouse": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<WarehouseInitialData> endpoint="/inventory/warehouses" id={id} data={data} label="almacén" refetch>
            {(record, pending) => <WarehouseDrawer open={open} onOpenChange={onOpenChange} initialData={record} recordPending={pending} onSuccess={() => onSuccess?.()} />}
        </RecordDrawer>
    ),
    "inventory.uom": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<Partial<UoM>> endpoint="/inventory/uoms" id={id} data={data} label="unidad de medida" refetch>
            {(record, pending) => <UoMDrawer open={open} onOpenChange={onOpenChange} initialData={record} recordPending={pending} onSuccess={() => onSuccess?.()} />}
        </RecordDrawer>
    ),
    "inventory.attribute": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<Partial<Attribute>> endpoint="/inventory/attributes" id={id} data={data} label="atributo" refetch>
            {(record, pending) => <AttributeDrawer open={open} onOpenChange={onOpenChange} initialData={record} recordPending={pending} onSuccess={() => onSuccess?.()} />}
        </RecordDrawer>
    ),
    "treasury.bankloan": ({ id, open, onOpenChange }) => <LoanRecordDrawer id={id} open={open} onOpenChange={onOpenChange} />,
    "tax.taxperiod": ({ id, open, onOpenChange, onSuccess }) => (
        <DeclarationRecordWizard id={id} open={open} onOpenChange={onOpenChange} onSuccess={onSuccess} />
    ),
    "treasury.bank": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<Bank> endpoint="/treasury/banks" id={id} data={data} label="banco" refetch>
            {(record, pending) => <BankDrawer open={open} onOpenChange={onOpenChange} bank={record} recordPending={pending} onSuccess={() => onSuccess?.()} />}
        </RecordDrawer>
    ),
    "treasury.paymentmethod": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<PaymentMethod> endpoint="/treasury/payment-methods" id={id} data={data} label="método de pago" refetch>
            {(record, pending) => <PaymentMethodDrawer open={open} onOpenChange={onOpenChange} method={record} recordPending={pending} onSuccess={() => onSuccess?.()} />}
        </RecordDrawer>
    ),
    "inventory.subscription": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<Subscription> endpoint="/inventory/subscriptions" id={id} data={data} label="suscripción" refetch>
            {(record, pending) => <SubscriptionDrawer open={open} onOpenChange={onOpenChange} subscription={record} recordPending={pending} onSaved={() => onSuccess?.()} />}
        </RecordDrawer>
    ),
    "production.bom": ({ id, open, onOpenChange, onSuccess }) => (
        <BOMRecordDrawer id={id} open={open} onOpenChange={onOpenChange} onSuccess={onSuccess} />
    ),
    "accounting.budget": ({ id, data, open, onOpenChange, view }) => (
        <BudgetRecordEditor id={id} data={data} open={open} onOpenChange={onOpenChange} view={view} />
    ),
    "inventory.uomcategory": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<UoMCategory> endpoint="/inventory/uom-categories" id={id} data={data} label="categoría de unidades" refetch>
            {(record, pending) => <UoMCategoryDrawer open={open} onOpenChange={onOpenChange} initialData={record} recordPending={pending} onSuccess={() => onSuccess?.()} />}
        </RecordDrawer>
    ),
    // El detalle del conteo dispara onApplied tras aplicarlo sin cerrarse: refresca la lista, no cierra la pestaña.
    "inventory.inventorycount": ({ id, open, onOpenChange }) => <InventoryCountDrawerEntry id={id} open={open} onOpenChange={onOpenChange} />,
    // ADR-0164: no hay vista ni drawer de reglas; una regla (enlace de comentario o auditoría) abre
    // el producto al que pertenece, donde se edita su precio.
    "inventory.pricingrule": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<PricingRuleRecord> endpoint="/inventory/pricing-rules" id={id} data={data} label="regla de precio">
            {(record) => {
                const productId = typeof record.product === "object" && record.product ? record.product.id : Number(record.product)
                return productId
                    ? <ProductByIdDrawer id={productId} open={open} onOpenChange={onOpenChange} onSuccess={() => onSuccess?.()} />
                    : null
            }}
        </RecordDrawer>
    ),

    // ── HR ────────────────────────────────────────────────────────────────────
    // * requires full employee data — EntityBadge always provides it
    "hr.employee": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<Employee> endpoint="/hr/employees" id={id} data={data} label="empleado" refetch>
            {(record, pending) => <EmployeeDrawer open={open} onOpenChange={onOpenChange} employee={record} recordPending={pending} onSaved={() => onSuccess?.()} />}
        </RecordDrawer>
    ),
    // El detalle dispara onUpdate tras confirmar/pagar/anular sin cerrarse: refresca la lista, no cierra la pestaña.
    "hr.payroll": ({ id, open, onOpenChange }) => <PayrollDrawerEntry id={id} open={open} onOpenChange={onOpenChange} />,

    // ── Accounting ────────────────────────────────────────────────────────────
    // * the account detail is loaded by id (RecordDrawer) — EntityBadge always provides it
    "accounting.account": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<Account> endpoint="/accounting/accounts" id={id} data={data} label="cuenta contable" refetch>
            {(record, pending) => <AccountRecordDrawer account={record} recordPending={pending} open={open} onOpenChange={onOpenChange} onSuccess={onSuccess} />}
        </RecordDrawer>
    ),

    // ── Users ─────────────────────────────────────────────────────────────────
    // * requires full user data — EntityBadge always provides it
    "core.user": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<UserInitialData> endpoint="/core/users" id={id} data={data} label="usuario" refetch>
            {(record, pending) => <UserDrawer open={open} onOpenChange={onOpenChange} initialData={record} recordPending={pending} onSuccess={() => onSuccess?.()} />}
        </RecordDrawer>
    ),

    // ── Treasury hardware ─────────────────────────────────────────────────────
    // Cajas POS: se abren por id (el detalle trae `edit_lock`); `treasury.posterminal` es la etiqueta documental
    // del modelo y `treasury.terminal` la que usan las insignias y la lista.
    "treasury.terminal": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<Terminal> endpoint="/treasury/pos-terminals" id={id} data={data} label="caja POS" refetch>
            {(record, pending) => <PosTerminalDrawer open={open} onOpenChange={onOpenChange} terminal={record} recordPending={pending} onSuccess={() => onSuccess?.()} />}
        </RecordDrawer>
    ),
    "treasury.posterminal": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<Terminal> endpoint="/treasury/pos-terminals" id={id} data={data} label="caja POS" refetch>
            {(record, pending) => <PosTerminalDrawer open={open} onOpenChange={onOpenChange} terminal={record} recordPending={pending} onSuccess={() => onSuccess?.()} />}
        </RecordDrawer>
    ),
    "treasury.terminalprovider": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<PaymentTerminalProvider> endpoint="/treasury/terminal-providers" id={id} data={data} label="proveedor de terminal" refetch>
            {(record, pending) => <ProviderDrawer open={open} onOpenChange={onOpenChange} provider={record} recordPending={pending} onSuccess={() => onSuccess?.()} />}
        </RecordDrawer>
    ),

    // ── POS ───────────────────────────────────────────────────────────────────
    "pos.session": ({ id, open, onOpenChange }) => (
        <SalesOrdersDrawer
            open={open}
            onOpenChange={onOpenChange}
            posSessionId={id}
        />
    ),

    // ── HR extended ───────────────────────────────────────────────────────────
    // * requires full absence data — EntityBadge always provides it
    "hr.absence": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<Absence> endpoint="/hr/absences" id={id} data={data} label="inasistencia" refetch>
            {(record, pending) => <AbsenceDrawer open={open} onOpenChange={onOpenChange} absence={record} recordPending={pending} onSaved={() => onSuccess?.()} />}
        </RecordDrawer>
    ),
    // * requires full concept data — EntityBadge always provides it
    "hr.payrollconcept": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<PayrollConcept> endpoint="/hr/concepts" id={id} data={data} label="concepto" refetch>
            {(record, pending) => <PayrollConceptDrawer open={open} onOpenChange={onOpenChange} concept={record} recordPending={pending} onSuccess={() => onSuccess?.()} />}
        </RecordDrawer>
    ),
    // * requires full movement data — EntityBadge always provides it
    "hr.employeemovement": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<EmployeeMovement> endpoint="/hr/employee-movements" id={id} data={data} label="movimiento" refetch>
            {(record, pending) => <EmployeeMovementDrawer open={open} onOpenChange={onOpenChange} movement={record} recordPending={pending} onSaved={() => onSuccess?.()} />}
        </RecordDrawer>
    ),

    // ── Treasury hardware extended ────────────────────────────────────────────
    // * requires full device data — EntityBadge always provides it
    "treasury.terminaldevice": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<PaymentTerminalDevice> endpoint="/treasury/terminal-devices" id={id} data={data} label="terminal de cobro" refetch>
            {(record, pending) => <DeviceDrawer open={open} onOpenChange={onOpenChange} device={record} recordPending={pending} onSuccess={() => onSuccess?.()} />}
        </RecordDrawer>
    ),

    // ── Finance ───────────────────────────────────────────────────────────────
    // * requires full payment data — EntityBadge always provides it
    // Con data o id → vista (el id sin data venía abriendo el formulario de creación)
    "finance.payment": ({ id, open, onOpenChange, data, onSuccess }) => (
        <PaymentDrawer
            mode={data || id ? 'view' : 'create'}
            id={data ? undefined : id || undefined}
            open={open}
            onOpenChange={onOpenChange}
            initialData={data as PaymentInitialData}
            onSuccess={() => onSuccess?.()}
        />
    ),

    // ── Users ─────────────────────────────────────────────────────────────────
    // Key must match ENTITY_REGISTRY / backend label (`settings.group`).
    "settings.group": ({ id, open, onOpenChange, data, onSuccess }) => (
        <RecordDrawer<AppGroup> endpoint="/core/groups" id={id} data={data} label="grupo" refetch>
            {(record, pending) => <GroupDrawer open={open} onOpenChange={onOpenChange} initialData={record} recordPending={pending} onSuccess={() => onSuccess?.()} />}
        </RecordDrawer>
    ),

    // ── Purchasing (read-only detail drawers) ────────────────────────────────
    "purchasing.purchasereceipt": ({ id, open, onOpenChange }) => (
        <PurchaseReceiptDrawer
            id={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),
    "purchasing.purchasereturn": ({ id, open, onOpenChange }) => (
        <PurchaseReturnDrawer
            returnId={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),

    // ── Treasury (read-only detail drawers) ──────────────────────────────────
    "treasury.check": ({ id, open, onOpenChange }) => (
        <CheckDrawer
            id={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),
    "treasury.creditcardstatement": ({ id, open, onOpenChange }) => <StatementDetailDrawer statementId={id} open={open} onOpenChange={onOpenChange} />,
    "treasury.bankstatement": ({ id, open, onOpenChange }) => (
        <BankStatementDrawer
            statementId={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),
    "treasury.possession": ({ id, open, onOpenChange }) => (
        <POSSessionDrawer
            id={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),

    // ── Tax (read-only detail drawers) ───────────────────────────────────────
    "tax.f29declaration": ({ id, open, onOpenChange }) => (
        <F29DeclarationDrawer
            declarationId={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),
    "tax.accountingperiod": ({ id, open, onOpenChange }) => (
        <AccountingPeriodDrawer
            periodId={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),

    // ── Transaction Drawers (Phase 2 — dual-mode view/edit) ─────────────────
    // Ficha documental (ADR-0083) — reemplaza el Order Hub como ficha de la OV.
    // Las acciones no cierran la ficha: no se pasa onSuccess (cerraría la pila).
    "sales.saleorder": ({ id, open, onOpenChange }) => (
        <OrderSheet
            id={id}
            kind="sale"
            open={open}
            onOpenChange={onOpenChange}
        />
    ),
    // Fichas documentales (ADR-0083): sin onSuccess, las acciones no cierran la pila.
    "purchasing.purchaseorder": ({ id, open, onOpenChange, onSuccess }) => (
        id ? (
            <OrderSheet
                id={id}
                kind="purchase"
                open={open}
                onOpenChange={onOpenChange}
            />
        ) : (
            <PurchaseCheckoutWizard
                open={open}
                onOpenChange={onOpenChange}
                order={null}
                orderLines={[]}
                total={0}
                onComplete={() => onSuccess?.()}
            />
        )
    ),
    "billing.invoice": ({ id, open, onOpenChange }) => (
        <InvoiceSheet
            id={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),
    "sales.saledelivery": ({ id, open, onOpenChange }) => (
        <SaleDeliveryDrawer
            id={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),
    "sales.salereturn": ({ id, open, onOpenChange }) => (
        <SaleReturnDrawer
            id={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),
    "inventory.inventorydocument": ({ id, open, onOpenChange }) => (
        <InventoryDocumentDrawer
            documentId={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),
    "treasury.treasurymovement": ({ id, open, onOpenChange }) => (
        <CashMovementDrawer
            id={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),
    "treasury.terminalbatch": ({ id, open, onOpenChange }) => (
        <TerminalBatchDrawer
            id={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),
    "accounting.rcvdocument": ({ id, open, onOpenChange }) => (
        <RcvDocumentDrawer
            id={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),
    "accounting.rcvimport": ({ id, open, onOpenChange }) => (
        <RcvImportDrawer
            id={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),
    "treasury.terminalsale": ({ id, open, onOpenChange }) => (
        <TerminalSaleDrawer
            id={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),
    "treasury.terminalsettlement": ({ id, open, onOpenChange }) => (
        <TerminalSettlementDrawer
            id={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),
    "treasury.terminalsettlementadjustment": ({ id, open, onOpenChange }) => (
        <TerminalSettlementAdjustmentDrawer
            id={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),
    "tax.fiscalmatch": ({ id, open, onOpenChange }) => (
        <FiscalMatchDrawer
            id={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),
    "treasury.terminalsyncrun": ({ id, open, onOpenChange }) => (
        <TerminalSyncRunDrawer
            id={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),
    "contacts.partner": ({ id, open, onOpenChange, onSuccess }) => (
        <PartnerDrawer id={id} open={open} onOpenChange={onOpenChange} onSuccess={onSuccess} />
    ),
    "contacts.profitdistributionresolution": ({ id, open, onOpenChange }) => (
        <ProfitDistributionDrawer
            id={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),
    "inventory.stockmove": ({ id, open, onOpenChange }) => (
        <StockMoveDrawer
            id={id}
            open={open}
            onOpenChange={onOpenChange}
        />
    ),
}

export function hasEntityDrawer(label: string | undefined | null): boolean {
    return !!label && label in ENTITY_DRAWERS
}
