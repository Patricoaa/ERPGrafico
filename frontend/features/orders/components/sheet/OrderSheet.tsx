"use client"

import { useEffect, useMemo, useState } from "react"
import { Ban, CheckCircle2, Edit, FileText, Link2, Trash2 } from "lucide-react"
import { useGlobalModals } from "@/components/providers/GlobalModalProvider"
import { Button } from "@/components/ui/button"
import {
    ActionConfirmModal,
    DocumentActionsMenu,
    DocumentDrawerShell,
    DocumentBackAction,
    DocumentLifecycle,
    type DocumentActionItem,
    type DocumentSheetTab,
} from "@/components/shared"
import { formatCurrency } from "@/lib/money"
import { getDomainConceptTitle } from "@/lib/entity-registry"
import { EntitySidebar } from "@/features/comments"
import { PrintableLayout, useDrawerIdentity, usePrintableDrawer } from "@/features/_shared"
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
import { purchaseOrderActions, PurchaseCheckoutWizard } from "@/features/purchasing"
import { WorkOrderWizard } from "@/features/production"
import { useOrderDocument } from "../../hooks/useCommercialDocument"
import { useCancelOrderFlow } from "../../hooks/useCancelOrderFlow"
import { useOrderActionEngine } from "../../hooks/useOrderActionEngine"
import { useOrderRelatedActions } from "../../hooks/useOrderRelatedActions"
import { useConfirmPurchaseOrder } from "../../hooks/useOrdersMutations"
import { getOrderLifecycle } from "../../utils/lifecycle"
import { planOrderSheetActions, SHEET_EXCLUDED_ACTIONS } from "../../utils/orderSheetActions"
import type { Order, OrderLine } from "../../types"
import { OrderSummaryTab } from "./OrderSummaryTab"

export interface OrderSheetProps {
    id: number | null
    kind: "sale" | "purchase"
    open: boolean
    onOpenChange: (open: boolean) => void
    /** Sin Drawer: cuerpo incrustado (POS, decisión U-5 del plan). */
    embedded?: boolean
    /** Pagos registrados desde el POS quedan en su sesión. */
    posSessionId?: number | null
    onActionSuccess?: () => void
    /** Muestra «Volver» en el header y lo invoca (POS: vuelve a la lista del mismo drawer). */
    onBack?: () => void
}

const LABEL = { sale: "sales.saleorder", purchase: "purchasing.purchaseorder" } as const
const AUDIT_TYPE = { sale: "sale_order", purchase: "purchase_order" } as const
const LIFECYCLE_DOMAINS = new Set<string>(["origin", "billing", "production", "logistics", "treasury"])

/**
 * Ficha documental de OV/OC (ADR-0083). Reemplaza el Order Hub: ciclo, acciones y relaciones
 * viven dentro de la ficha. Cabecera con menú único de acciones (incluye imprimir), franja de
 * ciclo y tabs Resumen (contexto + productos) · Relaciones. Referencia para las demás fichas.
 */
export function OrderSheet({ id, kind, open, onOpenChange, embedded = false, posSessionId = null, onActionSuccess, onBack }: OrderSheetProps) {
    const label = LABEL[kind]
    const isSale = kind === "sale"

    const { order, permissions, isLoading: loading, isError, refetch: fetchOrderDetails } = useOrderDocument(id, kind, open || embedded)
    const { data: relations } = useDocumentRelations(label, order?.id ?? null)
    const invalidateDocuments = useInvalidateDocuments()

    const [tab, setTab] = useState("summary")
    const [domain, setDomain] = useState<DocumentDomain | null>(null)
    const [creatingWorkOrderLine, setCreatingWorkOrderLine] = useState<OrderLine | null>(null)
    const [editingPurchaseOrder, setEditingPurchaseOrder] = useState(false)

    const handleSuccess = () => {
        void fetchOrderDetails()
        void invalidateDocuments()
        onActionSuccess?.()
    }

    const engine = useOrderActionEngine({ order, posSessionId, onActionSuccess: handleSuccess })
    const related = useOrderRelatedActions({ order, isSale, permissions, onSuccess: handleSuccess })
    const { requestCancel, modalProps: cancelModalProps, isAnnulBlocked, annulBlockedReason } = useCancelOrderFlow(
        kind, { onSuccess: handleSuccess, orderId: order?.id },
    )

    const { confirmPurchaseOrder, isConfirmingPurchaseOrder } = useConfirmPurchaseOrder()

    // OV: PDF desde la salida documental (ADR-0169). OC: impresión de 80mm hasta su migración (fase 3).
    const { printRef, handlePrint } = usePrintableDrawer()
    const orderId = order?.id
    const outputRef = useMemo(() => (isSale && orderId ? { label, id: orderId } : null), [isSale, orderId, label])
    const output = useDocumentOutput(outputRef)
    const displayId = order?.display_id ?? order?.number
    const identity = useDrawerIdentity(label, "view", order, {
        overrideTitle: displayId ?? (isSale ? getDomainConceptTitle('ov') : "Orden de Compra"),
    })

    // "Volver a OV-000183" en los documentos que se abran encima (pila de openEntity)
    const { setEntityDisplay } = useGlobalModals()
    useEffect(() => {
        if (order?.id && displayId) setEntityDisplay(label, order.id, String(displayId))
    }, [label, order?.id, displayId, setEntityDisplay])

    const plan = useMemo(() => {
        const registry = isSale ? saleOrderActions : purchaseOrderActions
        return planOrderSheetActions(resolveRegistryActions(registry, order, permissions, (actionId) => SHEET_EXCLUDED_ACTIONS.has(actionId)))
    }, [isSale, order, permissions])

    const toItem = ({ action, disabled, disabledReason }: ResolvedDocumentAction<Order>): DocumentActionItem => ({
        id: action.id,
        label: action.label,
        icon: action.icon,
        disabled,
        disabledReason,
        onClick: () => (action.onClick && order ? action.onClick(order) : engine.run(action.id)),
    })

    const managementActions: DocumentActionItem[] = []
    if (order) {
        const cancelPerm = isSale ? "sales.cancel_saleorder" : "purchasing.cancel_purchaseorder"
        const annulPerm = isSale ? "sales.annul_saleorder" : "purchasing.annul_purchaseorder"
        if (order.status === "DRAFT" && permissions.includes(cancelPerm)) {
            managementActions.push({ id: "cancel-order", label: "Cancelar orden", icon: Trash2, destructive: true, onClick: () => requestCancel(order.id) })
        } else if (order.status !== "CANCELLED" && order.status !== "DRAFT" && permissions.includes(annulPerm)) {
            managementActions.push({
                id: "annul-order", label: "Anular orden", icon: Ban, destructive: true,
                disabled: isAnnulBlocked, disabledReason: annulBlockedReason || undefined,
                onClick: () => requestCancel(order.id),
            })
        }
    }
    if (order?.status === "DRAFT" && !isSale) {
        managementActions.unshift({ id: "edit-order", label: "Editar orden", icon: Edit, onClick: () => setEditingPurchaseOrder(true) })
    }

    const draftPurchaseFooter = order?.status === "DRAFT" && !isSale ? (
        <div className="flex gap-2 justify-end">
            <Button
                variant="outline"
                size="sm"
                onClick={() => setEditingPurchaseOrder(true)}
            >
                <Edit className="mr-2 h-4 w-4" />
                Editar orden
            </Button>
            {permissions.includes("purchasing.confirm_purchaseorder") && (
                <Button
                    size="sm"
                    disabled={isConfirmingPurchaseOrder}
                    onClick={() => void confirmPurchaseOrder(order.id).then(handleSuccess)}
                >
                    <CheckCircle2 className="mr-2 h-4 w-4" />
                    Confirmar Orden
                </Button>
            )}
        </div>
    ) : undefined

    const sectionActions = useMemo(() => {
        const result: Partial<Record<DocumentDomain, DocumentActionItem[]>> = {}
        for (const [d, items] of Object.entries(plan.byDomain) as [DocumentDomain, ResolvedDocumentAction<Order>[]][]) {
            result[d] = items.map(toItem)
        }
        return result
        // toItem depende de order/engine, ya cubiertos por plan
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [plan])

    const lifecycleSteps = order ? getOrderLifecycle(order, kind) : null
    const lines: OrderLine[] = order?.lines ?? order?.items ?? []

    const openRelationsAt = (stepId: string) => {
        setDomain(LIFECYCLE_DOMAINS.has(stepId) ? (stepId as DocumentDomain) : null)
        setTab("relations")
    }

    const tabs: DocumentSheetTab[] = order ? [
        {
            value: "summary",
            label: "Resumen",
            icon: FileText,
            content: (
                <OrderSummaryTab
                    order={order}
                    kind={kind}
                    onCreateWorkOrder={isSale && order.status !== "CANCELLED" ? (line) => setCreatingWorkOrderLine(line) : undefined}
                />
            ),
        },
        {
            value: "relations", label: "Relaciones", icon: Link2, badge: relationsTotal(relations),
            content: (
                <DocumentRelationsTab
                    label={label}
                    id={order.id}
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
            {order && !isSale && (
                <PrintableLayout
                    ref={printRef}
                    title="Orden de Compra"
                    displayId={order.display_id ?? order.number}
                    subtitle={order.supplier_name}
                >
                    {lines.map((line, idx) => (
                        <div key={line.id ?? idx} className="flex justify-between text-3xs">
                            <span className="flex-1">{line.description || line.product_name}</span>
                            <span className="w-12 text-right">{Math.round(Number(line.quantity))}</span>
                            <span className="w-16 text-right">{formatCurrency(Number(line.unit_price ?? line.price_unit ?? 0))}</span>
                        </div>
                    ))}
                    <div className="flex justify-between font-bold border-t mt-2 pt-1 text-xs">
                        <span>Total</span>
                        <span>{formatCurrency(Number(order.total))}</span>
                    </div>
                </PrintableLayout>
            )}
            {isSale && order && <DocumentPreviewModal {...output.previewState} title={String(displayId ?? "")} />}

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
                        {order && (
                            <DocumentActionsMenu
                                primary={plan.primary ? toItem(plan.primary) : null}
                                actions={[...plan.secondary.map(toItem), ...plan.overflow.map(toItem), ...managementActions]}
                                output={isSale ? { onPreview: output.preview, onDownload: output.download, onPrint: output.print } : undefined}
                                onPrint={isSale ? undefined : handlePrint}
                            />
                        )}
                    </>
                )}
                footer={draftPurchaseFooter}
                isLoading={loading || (!order && !isError)}
                error={isError ? new Error("No se pudo cargar la orden") : undefined}
                loadingLabel={isSale ? `Cargando ${getDomainConceptTitle('ov').toLowerCase()}` : "Cargando orden de compra"}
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
                sidebar={order && !embedded ? <EntitySidebar entityType={AUDIT_TYPE[kind]} entityId={order.id} /> : undefined}
            />

            {engine.host}
            {related.host}
            <ActionConfirmModal {...cancelModalProps} />

            {editingPurchaseOrder && order && (
                <PurchaseCheckoutWizard
                    open={editingPurchaseOrder}
                    onOpenChange={(isOpen) => { if (!isOpen) setEditingPurchaseOrder(false) }}
                    orderId={order.id}
                    order={null}
                    orderLines={[]}
                    total={0}
                    onComplete={() => {
                        setEditingPurchaseOrder(false)
                        handleSuccess()
                    }}
                />
            )}

            {creatingWorkOrderLine && order && (
                <WorkOrderWizard
                    open={!!creatingWorkOrderLine}
                    onOpenChange={(isOpen) => {
                        if (!isOpen) setCreatingWorkOrderLine(null)
                    }}
                    mode={{
                        kind: "create",
                        defaultOtType: "LINKED",
                        initialData: {
                            sale_order: order.id,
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
