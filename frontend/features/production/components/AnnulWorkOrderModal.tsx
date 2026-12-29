"use client"

import { ActionConfirmModal, Banner, Skeleton, StatusBadge } from "@/components/shared"
import { getDomainConceptCode, getDomainConceptTitle } from "@/lib/entity-registry"
import { useWorkOrderAnnulImpact } from "../hooks/useWorkOrderAnnulImpact"
import type { WorkOrderAnnulImpact } from "../types"

interface AnnulWorkOrderModalProps {
    /** OT por anular; `null` cierra el diálogo. */
    orderId: number | null
    onClose: () => void
    onConfirm: (reason: string) => Promise<unknown>
}

/** Confirmación única de anular una OT: muestra qué más cambia, o por qué no se puede. */
export function AnnulWorkOrderModal({ orderId, onClose, onConfirm }: AnnulWorkOrderModalProps) {
    const { data: impact, isLoading, isError } = useWorkOrderAnnulImpact(orderId)
    const blocked = !!impact?.blocked_reason

    return (
        <ActionConfirmModal
            open={orderId !== null}
            onOpenChange={(open) => { if (!open) onClose() }}
            title={`Anular ${getDomainConceptTitle("ot")}`}
            variant="destructive"
            confirmText={`Anular ${getDomainConceptCode("ot")}`}
            cancelText="Volver"
            onConfirm={async (reason) => { await onConfirm(reason ?? "") }}
            disabled={isLoading || blocked}
            requireReason={!blocked}
            reasonLabel="Motivo de anulación"
            reasonPlaceholder="Explique por qué se anula esta OT..."
            description={
                !impact && !isError ? (
                    <div className="space-y-2" role="status" aria-label="Revisando qué afecta la anulación">
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-4 w-1/2" />
                    </div>
                ) : !impact ? (
                    <Banner tone="warning" title="No se pudo revisar qué afecta esta anulación">
                        Si continúa, también se cancelarán las órdenes de compra vinculadas a la OT.
                    </Banner>
                ) : impact.blocked_reason ? (
                    <Banner tone="warning" title="Esta OT no se puede anular">{impact.blocked_reason}</Banner>
                ) : (
                    <AnnulImpact impact={impact} />
                )
            }
        />
    )
}

function AnnulImpact({ impact }: { impact: WorkOrderAnnulImpact }) {
    const orders = impact.purchase_orders_affected
    const tasks = impact.open_tasks_count
    const confirmed = orders.some((po) => po.status === "CONFIRMED")
    return (
        <div className="space-y-3">
            <p>La OT quedará anulada y no podrá procesarse más.</p>
            {orders.length > 0 && (
                <div className="space-y-1.5">
                    <p className="font-medium text-foreground">
                        {orders.length === 1 ? "También se cancelará esta orden de compra:" : `También se cancelarán estas ${orders.length} órdenes de compra:`}
                    </p>
                    <ul className="space-y-1">
                        {orders.map((po) => (
                            <li key={po.id} className="flex items-center justify-between gap-2">
                                <span className="font-mono text-foreground">{po.display_id}</span>
                                <StatusBadge status={po.status} size="sm" />
                            </li>
                        ))}
                    </ul>
                    {confirmed && <p>En las confirmadas se anularán también sus recepciones, facturas y pagos.</p>}
                </div>
            )}
            {tasks > 0 && (
                <p>{tasks === 1 ? "Se cerrará 1 tarea pendiente." : `Se cerrarán ${tasks} tareas pendientes.`}</p>
            )}
            {orders.length === 0 && tasks === 0 && <p>No tiene órdenes de compra ni tareas pendientes asociadas.</p>}
        </div>
    )
}
