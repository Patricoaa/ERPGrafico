"use client"

import { useState, type ReactNode } from "react"
import { Ban, FileText, RotateCcw, Undo2 } from "lucide-react"
import { ActionConfirmModal, FormStack, MoneyDisplay, Section, StatusBadge } from "@/components/shared"
import { formatDate } from "@/components/entity-view"
import { EntityDrawer, relationsTab } from "@/features/_shared"
import { useAuth } from "@/contexts/AuthContext"
import {
    useTerminalSettlementAdjustment, useTerminalSettlementAdjustmentMutations, useTerminalSettlementMutations,
} from "../hooks/useTerminalSettlements"
import type { TerminalSettlementAdjustment } from "../types"
import { TERMINAL_ADJUSTMENT_KIND_LABELS, terminalAdjustmentStatus } from "../entity-view/terminalSettlementAdjustment.entity"
import { ResolveReversedSaleModal } from "./ResolveReversedSaleModal"

export interface TerminalSettlementAdjustmentDrawerProps {
    id: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
}

const HOW_TO: Record<TerminalSettlementAdjustment["kind"], string> = {
    LATE_PAYOUT:
        "TUU informó este pago con el ID de un abono ya confirmado. Reabra el abono: se revierte su asiento, se recalcula con el pago y se confirma de nuevo.",
    REVERSED_SALE:
        "La venta se anuló después de que su abono se depositó. TUU la descontará de un depósito posterior: registre en qué abono lo hizo.",
}

/**
 * Ficha de una incidencia de abono (`treasury.terminalsettlementadjustment`, ADR-0224 fase 3).
 * Pago tardío: acción principal «Reabrir abono». Venta anulada: «Registrar descuento».
 * Ambas se pueden descartar con motivo.
 */
export function TerminalSettlementAdjustmentDrawer({ id, open, onOpenChange }: TerminalSettlementAdjustmentDrawerProps) {
    const { adjustment, isLoading, isError } = useTerminalSettlementAdjustment(id)
    const { dismissAdjustment, isDismissing } = useTerminalSettlementAdjustmentMutations()
    const { reopenSettlement, isReopening } = useTerminalSettlementMutations()
    const { can } = useAuth()
    const [resolveOpen, setResolveOpen] = useState(false)
    const [reopenOpen, setReopenOpen] = useState(false)
    const [dismissOpen, setDismissOpen] = useState(false)

    const isOpen = adjustment?.status === "OPEN"
    const canResolve = can("treasury.resolve_terminalsettlementadjustment")
    const canReopen = can("treasury.reopen_terminalsettlement")

    const primaryAction = adjustment && isOpen
        ? adjustment.kind === "LATE_PAYOUT"
            ? {
                id: "reopen",
                label: "Reabrir abono",
                icon: RotateCcw,
                onClick: () => setReopenOpen(true),
                disabled: !canReopen || isReopening || adjustment.settlement_status !== "CONFIRMED",
                disabledReason: !canReopen ? "No tienes permiso para reabrir abonos" : "El abono ya no está confirmado",
            }
            : {
                id: "resolve",
                label: "Registrar descuento",
                icon: Undo2,
                onClick: () => setResolveOpen(true),
                disabled: !canResolve,
                disabledReason: "No tienes permiso para resolver ajustes",
            }
        : null
    const actions = adjustment && isOpen ? [{
        id: "dismiss",
        label: "Descartar ajuste",
        icon: Ban,
        destructive: true,
        onClick: () => setDismissOpen(true),
        disabled: !canResolve || isDismissing,
        disabledReason: "No tienes permiso para resolver ajustes",
    }] : []

    return (
        <>
            <EntityDrawer
                archetype="record"
                label="treasury.terminalsettlementadjustment"
                record={adjustment ?? (id ? { id } : null)}
                open={open}
                onOpenChange={onOpenChange}
                isLoading={isLoading || (!adjustment && !isError)}
                error={isError ? new Error("Revisa tu conexión e intenta nuevamente.") : undefined}
                status={adjustment ? { value: adjustment.status, label: terminalAdjustmentStatus(adjustment.status).label } : undefined}
                primaryAction={primaryAction}
                actions={actions}
                identityOptions={{
                    overrideSubtitle: adjustment
                        ? `${TERMINAL_ADJUSTMENT_KIND_LABELS[adjustment.kind]} · ${adjustment.provider_name}`
                        : undefined,
                }}
            >
                <EntityDrawer.Tabs
                    tabs={[
                        { value: "detail", label: "Detalle", icon: FileText, content: adjustment ? <AdjustmentDetailBody adjustment={adjustment} /> : null },
                        relationsTab("treasury.terminalsettlementadjustment", id),
                    ]}
                />
            </EntityDrawer>

            {adjustment && adjustment.kind === "REVERSED_SALE" && isOpen && (
                <ResolveReversedSaleModal adjustment={adjustment} open={resolveOpen} onOpenChange={setResolveOpen} />
            )}
            {adjustment && (
                <>
                    <ActionConfirmModal
                        open={reopenOpen}
                        onOpenChange={setReopenOpen}
                        title={`Reabrir abono ${adjustment.settlement_display_id}`}
                        description="Se anula el ingreso al banco y se revierte el asiento; el abono vuelve a borrador, se recalcula con lo que informa TUU y hay que confirmarlo de nuevo."
                        variant="warning"
                        confirmText="Reabrir abono"
                        requireReason
                        onConfirm={async (reason) => {
                            setReopenOpen(false)
                            try {
                                await reopenSettlement({ id: adjustment.settlement, reason: reason ?? "" })
                            } catch {
                                // The hook toasts the error.
                            }
                        }}
                    />
                    <ActionConfirmModal
                        open={dismissOpen}
                        onOpenChange={setDismissOpen}
                        title={`Descartar ${adjustment.display_id}`}
                        description="El ajuste se cierra sin contabilidad. Indique por qué."
                        variant="destructive"
                        confirmText="Descartar ajuste"
                        requireReason
                        onConfirm={async (reason) => {
                            setDismissOpen(false)
                            try {
                                await dismissAdjustment({ id: adjustment.id, notes: reason ?? "" })
                            } catch {
                                // The hook toasts the error.
                            }
                        }}
                    />
                </>
            )}
        </>
    )
}

function AdjustmentDetailBody({ adjustment }: { adjustment: TerminalSettlementAdjustment }) {
    const status = terminalAdjustmentStatus(adjustment.status)
    return (
        <FormStack level="sections">
            <Section title="Incidencia">
                <Stat title="Estado" value={<StatusBadge status={status.status} label={status.label} intent={status.intent} size="sm" />} />
                <Stat title="Tipo" value={TERMINAL_ADJUSTMENT_KIND_LABELS[adjustment.kind]} plain />
                <Stat title="Detectado" value={formatDate(adjustment.created_at, true)} plain />
                <Stat title="Monto bruto" strong value={<MoneyDisplay amount={adjustment.amount} />} />
                {adjustment.status === "OPEN" && <Section.Note>{HOW_TO[adjustment.kind]}</Section.Note>}
            </Section>

            <Section title="Abono y venta">
                <Stat title="Abono afectado" value={adjustment.settlement_display_id} plain />
                <Stat title="ID TUU" value={adjustment.settlement_external_id} plain />
                <Stat title="Venta" value={adjustment.sale_display_id} plain />
                <Stat title="Fecha de la venta" value={formatDate(adjustment.transaction_at, true)} plain />
                {adjustment.installment_number > 1 && <Stat title="Cuota" value={adjustment.installment_number} />}
            </Section>

            {adjustment.status !== "OPEN" && (
                <Section title="Resolución">
                    {adjustment.applied_settlement_display_id && (
                        <Stat title="Descontado en" value={adjustment.applied_settlement_display_id} plain />
                    )}
                    {adjustment.applied_amount !== null && (
                        <Stat title="Monto descontado" value={<MoneyDisplay amount={adjustment.applied_amount} />} />
                    )}
                    {adjustment.resolved_at && (
                        <Stat
                            title="Cerrado"
                            value={`${formatDate(adjustment.resolved_at, true)}${adjustment.resolved_by_name ? ` · ${adjustment.resolved_by_name}` : ""}`}
                            plain
                        />
                    )}
                    <Stat title="Notas" value={adjustment.notes} plain />
                </Section>
            )}
        </FormStack>
    )
}

function Stat({ title, value, plain, strong }: { title: string; value: ReactNode; plain?: boolean; strong?: boolean }) {
    const empty = value === null || value === undefined || value === ""
    return <Section.Row variant="stat" title={title} value={empty ? "—" : value} plain={plain} strong={strong} />
}

export default TerminalSettlementAdjustmentDrawer
