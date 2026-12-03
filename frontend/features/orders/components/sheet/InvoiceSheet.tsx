"use client"

import { useEffect, useMemo, useState } from "react"
import { FileText, Link2 } from "lucide-react"
import { useGlobalModals } from "@/components/providers/GlobalModalProvider"
import {
    DocumentActionsMenu,
    DocumentDrawerShell,
    DocumentBackAction,
    DocumentLifecycle,
    StatusBadge,
    type DocumentActionItem,
    type DocumentSheetTab,
} from "@/components/shared"
import { formatCurrency } from "@/lib/money"
import { EntitySidebar } from "@/features/comments"
import { useDrawerIdentity } from "@/features/_shared"
import {
    DocumentPreviewModal,
    DocumentRelationsTab,
    resolveRegistryActions,
    useDocumentOutput,
    useDocumentRelations, relationsTotal,
    useInvalidateDocuments,
    type DocumentDomain,
    type ResolvedDocumentAction,
} from "@/features/documents"
import { saleOrderActions } from "@/features/sales"
import { purchaseOrderActions } from "@/features/purchasing"
import { WorkOrderWizard } from "@/features/production"
import { useInvoiceDocument } from "../../hooks/useCommercialDocument"
import { useOrderActionEngine } from "../../hooks/useOrderActionEngine"
import { useOrderRelatedActions } from "../../hooks/useOrderRelatedActions"
import { getInvoiceLifecycle } from "../../utils/lifecycle"
import { CATEGORY_DOMAIN, INVOICE_ACTIONS, NOTE_ACTIONS, PRIMARY_PRIORITY } from "../../utils/orderSheetActions"
import type { Order, OrderLine } from "../../types"
import { InvoiceSummaryTab } from "./InvoiceSummaryTab"

export interface InvoiceSheetProps {
    id: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
    /** Sin Drawer: cuerpo incrustado (POS, notas C/D). */
    embedded?: boolean
    posSessionId?: number | null
    onActionSuccess?: () => void
    /** Muestra «Volver» en el header y lo invoca (POS: vuelve a la lista del mismo drawer). */
    onBack?: () => void
}

const LABEL = "billing.invoice"


/**
 * Ficha documental de factura/nota (ADR-0083). Reemplaza el Order Hub en "modo nota" y el
 * InvoiceDrawer: ciclo (origen, emisión/folio, logística, pago), acciones en la cabecera
 * y tabs Resumen · Relaciones.
 */
export function InvoiceSheet({ id, open, onOpenChange, embedded = false, posSessionId = null, onActionSuccess, onBack }: InvoiceSheetProps) {
    const { invoice, permissions, isLoading: loading, isError, refetch: fetchOrderDetails } = useInvoiceDocument(id, open || embedded)
    const isSale = invoice ? (invoice.is_sale_document === true || !!invoice.sale_order) : true
    const isNote = invoice?.dte_type === "NOTA_CREDITO" || invoice?.dte_type === "NOTA_DEBITO"
    const { data: relations } = useDocumentRelations(LABEL, invoice?.id ?? null)
    const invalidateDocuments = useInvalidateDocuments()

    const [tab, setTab] = useState("summary")
    const [domain, setDomain] = useState<DocumentDomain | null>(null)
    const [creatingWorkOrderLine, setCreatingWorkOrderLine] = useState<OrderLine | null>(null)

    const handleSuccess = () => {
        void fetchOrderDetails()
        void invalidateDocuments()
        onActionSuccess?.()
    }

    const engine = useOrderActionEngine({ order: invoice, posSessionId, onActionSuccess: handleSuccess })
    const related = useOrderRelatedActions({ order: invoice, isSale, permissions, onSuccess: handleSuccess })

    // Copia interna en PDF desde la salida documental (ADR-0169); el documento tributario es el DTE.
    const invoiceId = invoice?.id
    const outputRef = useMemo(() => (invoiceId ? { label: LABEL, id: invoiceId } : null), [invoiceId])
    const output = useDocumentOutput(outputRef)
    const displayId = invoice?.display_id ?? invoice?.number
    const identity = useDrawerIdentity(LABEL, "view", invoice, { overrideTitle: displayId ?? "Factura" })

    const { setEntityDisplay } = useGlobalModals()
    useEffect(() => {
        if (invoice?.id && displayId) setEntityDisplay(LABEL, invoice.id, String(displayId))
    }, [invoice?.id, displayId, setEntityDisplay])

    // NC/ND del registro buscan la factura entre `invoices`: la propia factura es su base.
    const actionDoc = useMemo(() => (invoice && !isNote ? { ...invoice, invoices: [invoice] } : invoice), [invoice, isNote])
    const resolved = useMemo(() => {
        const registry = isSale ? saleOrderActions : purchaseOrderActions
        const allowed = isNote ? NOTE_ACTIONS : INVOICE_ACTIONS
        return resolveRegistryActions(registry, actionDoc, permissions, (actionId) => !allowed.has(actionId))
    }, [isSale, isNote, actionDoc, permissions])

    const toItem = ({ action, disabled, disabledReason }: ResolvedDocumentAction<Order>): DocumentActionItem => ({
        id: action.id,
        label: action.label,
        icon: action.icon,
        disabled,
        disabledReason,
        onClick: () => (action.onClick && invoice ? action.onClick(invoice) : engine.run(action.id)),
    })

    const primary = PRIMARY_PRIORITY.map((pid) => resolved.find((r) => r.action.id === pid && !r.disabled)).find(Boolean) ?? null
    const sectionActions = useMemo(() => {
        const result: Partial<Record<DocumentDomain, DocumentActionItem[]>> = {}
        for (const r of resolved) {
            const d = CATEGORY_DOMAIN[r.category]
            if (d) (result[d] ??= []).push(toItem(r))
        }
        return result
        // toItem depende de invoice/engine, ya cubiertos por resolved
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [resolved])

    const lifecycleSteps = invoice ? getInvoiceLifecycle(invoice) : null
    const lines: OrderLine[] = invoice?.lines ?? invoice?.items ?? []

    const openRelationsAt = (stepId: string) => {
        setDomain(["origin", "billing", "logistics", "treasury"].includes(stepId) ? (stepId as DocumentDomain) : null)
        setTab("relations")
    }

    const tabs: DocumentSheetTab[] = invoice ? [
        {
            value: "summary",
            label: "Resumen",
            icon: FileText,
            content: (
                <InvoiceSummaryTab
                    invoice={invoice}
                    onCreateWorkOrder={isSale && invoice.status !== "CANCELLED" ? (line) => setCreatingWorkOrderLine(line) : undefined}
                />
            ),
        },
        {
            value: "relations", label: "Relaciones", icon: Link2, badge: relationsTotal(relations),
            content: (
                <DocumentRelationsTab
                    label={LABEL}
                    id={invoice.id}
                    sectionActions={sectionActions}
                    rowActions={related.rowActions}
                    domain={domain}
                    onDomainChange={setDomain}
                />
            ),
        },
    ] : []

    return (
        <>
            {invoice && <DocumentPreviewModal {...output.previewState} title={String(displayId ?? "")} />}

            <DocumentDrawerShell
                open={open}
                onOpenChange={onOpenChange}
                embedded={embedded}
                title={identity.title}
                subtitle={identity.subtitle}
                icon={identity.icon}
                headerActions={(
                    <>
                        {onBack && <DocumentBackAction label="Volver a la lista" onClick={onBack} />}
                        {invoice?.status && <StatusBadge status={invoice.status} label={typeof invoice.status_display === "string" ? invoice.status_display : undefined} variant="badge" />}
                        {invoice && (
                            <DocumentActionsMenu
                                primary={primary ? toItem(primary) : null}
                                actions={[...resolved.map(toItem), ...related.invoiceActions({ id: invoice.id, status: invoice.status })]}
                                output={{ onPreview: output.preview, onDownload: output.download, onPrint: output.print }}
                            />
                        )}
                    </>
                )}
                isLoading={loading || (!invoice && !isError)}
                error={isError ? new Error("No se pudo cargar la factura") : undefined}
                loadingLabel="Cargando factura"
                lifecycle={lifecycleSteps && (
                    <DocumentLifecycle
                        steps={lifecycleSteps}
                        onStepClick={openRelationsAt}
                        activeStepId={tab === "relations" ? domain : null}
                    />
                )}
                tabs={tabs}
                tab={tab}
                onTabChange={setTab}
                sidebar={invoice && !embedded ? <EntitySidebar entityType="invoice" entityId={invoice.id} /> : undefined}
            />

            {engine.host}
            {related.host}

            {creatingWorkOrderLine && invoice && (
                <WorkOrderWizard
                    open={!!creatingWorkOrderLine}
                    onOpenChange={(isOpen) => {
                        if (!isOpen) setCreatingWorkOrderLine(null)
                    }}
                    mode={{
                        kind: "create",
                        defaultOtType: invoice.sale_order ? "LINKED" : "NONE",
                        defaultProductId: !invoice.sale_order
                            ? String(creatingWorkOrderLine.product ?? creatingWorkOrderLine.product_id ?? "")
                            : undefined,
                        initialData: {
                            sale_order: (typeof invoice.sale_order === "number" || typeof invoice.sale_order === "string")
                                ? invoice.sale_order
                                : (invoice.sale_order as { id?: number | string })?.id,
                            sale_line: creatingWorkOrderLine.id,
                            product: {
                                id: Number(creatingWorkOrderLine.product ?? creatingWorkOrderLine.product_id),
                                name: creatingWorkOrderLine.product_name ?? creatingWorkOrderLine.description ?? "",
                            },
                        },
                    }}
                    onSuccess={() => {
                        setCreatingWorkOrderLine(null)
                        handleSuccess()
                    }}
                />
            )}
        </>
    )
}
