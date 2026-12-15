"use client"

import { useState, type ReactNode } from "react"
import { Ban, Check, FileText, RotateCcw } from "lucide-react"
import { ActionConfirmModal, FormStack, Metric, MetricStrip, MoneyDisplay, Section, StatusBadge } from "@/components/shared"
import { Collection, formatDate, useEntityCollection } from "@/components/entity-view"
import { EntityDrawer, relationsTab } from "@/features/_shared"
import { useAuth } from "@/contexts/AuthContext"
import { useTerminalSettlement, useTerminalSettlementMutations } from "../hooks/useTerminalSettlements"
import type { TerminalSettlementDetail } from "../types"
import {
    TERMINAL_SETTLEMENT_SOURCE_LABELS,
    terminalSalePayoutEntity,
    terminalSalePayoutViews,
    terminalSettlementCompleteness,
    terminalSettlementStatus,
} from "../entity-view/terminalSettlement.entity"
import { ConfirmTerminalSettlementModal } from "./ConfirmTerminalSettlementModal"

export interface TerminalSettlementDrawerProps {
    id: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
}

/**
 * Ficha de un abono de terminal (`treasury.terminalsettlement`, ADR-0224). "Detalle": montos, estado,
 * avisos y los pagos de venta que lo componen. "Relaciones": ventas, movimiento bancario y asiento.
 * Confirmar (borrador completo) es la acción principal; anular va en el menú (un automático en
 * borrador no se anula: se recalcula solo).
 */
const INVOICED_REASON = "El abono ya está en una factura de comisiones: anule esa factura antes"

export function TerminalSettlementDrawer({ id, open, onOpenChange }: TerminalSettlementDrawerProps) {
    const { settlement, isLoading, isError } = useTerminalSettlement(id)
    const { cancelSettlement, isCancelling, reopenSettlement, isReopening } = useTerminalSettlementMutations()
    const { can } = useAuth()
    const [confirmOpen, setConfirmOpen] = useState(false)
    const [cancelOpen, setCancelOpen] = useState(false)
    const [reopenOpen, setReopenOpen] = useState(false)

    const canConfirm = can("treasury.confirm_terminalsettlement")
    const canCancel = can("treasury.cancel_terminalsettlement")
    const canReopen = can("treasury.reopen_terminalsettlement")
    const isDraft = settlement?.status === "DRAFT"
    const cancellable = settlement?.status === "CONFIRMED" || (isDraft && settlement?.source === "MANUAL")
    const invoiced = Boolean(settlement?.supplier_invoice)

    const primaryAction = settlement && isDraft ? {
        id: "confirm",
        label: "Confirmar abono",
        icon: Check,
        onClick: () => setConfirmOpen(true),
        disabled: !canConfirm || !settlement.is_complete,
        disabledReason: !canConfirm
            ? "No tienes permiso para confirmar abonos"
            : "Faltan comisiones de algunas ventas: espere la próxima importación",
    } : null
    const reopenAction = settlement?.status === "CONFIRMED" ? [{
        id: "reopen",
        label: "Reabrir abono",
        icon: RotateCcw,
        onClick: () => setReopenOpen(true),
        disabled: !canReopen || isReopening || settlement.movement_reconciled || invoiced,
        disabledReason: !canReopen
            ? "No tienes permiso para reabrir abonos"
            : invoiced
                ? INVOICED_REASON
                : "El ingreso está conciliado con la cartola: deshaga la conciliación primero",
    }] : []
    const cancelAction = settlement && cancellable ? [{
        id: "cancel",
        label: "Anular abono",
        icon: Ban,
        destructive: true,
        onClick: () => setCancelOpen(true),
        disabled: !canCancel || isCancelling || invoiced,
        disabledReason: invoiced ? INVOICED_REASON : "No tienes permiso para anular abonos",
    }] : []
    const actions = [...reopenAction, ...cancelAction]

    return (
        <>
            <EntityDrawer
                archetype="record"
                label="treasury.terminalsettlement"
                record={settlement ?? (id ? { id } : null)}
                open={open}
                onOpenChange={onOpenChange}
                isLoading={isLoading || (!settlement && !isError)}
                error={isError ? new Error("Revisa tu conexión e intenta nuevamente.") : undefined}
                status={settlement ? { value: settlement.status, label: terminalSettlementStatus(settlement.status).label } : undefined}
                primaryAction={primaryAction}
                actions={actions}
                identityOptions={{
                    overrideSubtitle: settlement
                        ? `${settlement.provider_name} · ${formatDate(settlement.settlement_date)}${settlement.external_id ? ` · ID ${settlement.external_id}` : ""}`
                        : undefined,
                }}
            >
                <EntityDrawer.Tabs
                    tabs={[
                        { value: "detail", label: "Detalle", icon: FileText, content: settlement ? <TerminalSettlementDetailBody settlement={settlement} /> : null },
                        relationsTab("treasury.terminalsettlement", id),
                    ]}
                />
            </EntityDrawer>

            {settlement && isDraft && (
                <ConfirmTerminalSettlementModal settlement={settlement} open={confirmOpen} onOpenChange={setConfirmOpen} />
            )}
            {settlement && (
                <ActionConfirmModal
                    open={reopenOpen}
                    onOpenChange={setReopenOpen}
                    title={`Reabrir abono ${settlement.display_id}`}
                    description="Se anula el ingreso al banco y se revierte el asiento. El abono vuelve a borrador, se recalcula con lo que informa TUU (pagos tardíos, ventas anuladas) y hay que confirmarlo de nuevo."
                    variant="warning"
                    confirmText="Reabrir abono"
                    requireReason
                    onConfirm={async (reason) => {
                        setReopenOpen(false)
                        try {
                            await reopenSettlement({ id: settlement.id, reason: reason ?? "" })
                        } catch {
                            // The hook toasts the error.
                        }
                    }}
                />
            )}
            {settlement && (
                <ActionConfirmModal
                    open={cancelOpen}
                    onOpenChange={setCancelOpen}
                    title={`Anular abono ${settlement.display_id}`}
                    description={settlement.status === "CONFIRMED"
                        ? "Se anulará el ingreso al banco y se revertirá el asiento. Las ventas quedan libres: si es automático, se vuelve a armar con la próxima importación."
                        : "Se descartará el abono manual y sus ventas quedarán libres."}
                    variant="destructive"
                    confirmText="Anular abono"
                    requireReason={settlement.status === "CONFIRMED"}
                    onConfirm={async (reason) => {
                        setCancelOpen(false)
                        try {
                            await cancelSettlement({ id: settlement.id, reason: reason ?? "" })
                        } catch {
                            // The hook toasts the error.
                        }
                    }}
                />
            )}
        </>
    )
}

function TerminalSettlementDetailBody({ settlement }: { settlement: TerminalSettlementDetail }) {
    const status = terminalSettlementStatus(settlement.status)
    const completeness = terminalSettlementCompleteness(settlement)
    const missing = settlement.payouts.filter((p) => p.commission === null).length

    return (
        <FormStack level="sections">
            <MetricStrip label="Montos del abono" singleRow>
                <Metric label="Bruto" value={<MoneyDisplay amount={settlement.gross_amount} />} />
                <Metric label="Comisión" value={<MoneyDisplay amount={-Math.abs(Number(settlement.commission_amount))} />} />
                <Metric label="Depósito" value={<MoneyDisplay amount={settlement.net_amount} />} />
            </MetricStrip>

            <Section title="Estado">
                <Stat title="Abono" value={<StatusBadge status={status.status} label={status.label} intent={status.intent} size="sm" />} />
                {settlement.status === "DRAFT" && (
                    <Stat title="Datos" value={<StatusBadge status={completeness.status} label={completeness.label} intent={completeness.intent} size="sm" />} />
                )}
                <Stat title="Origen" value={TERMINAL_SETTLEMENT_SOURCE_LABELS[settlement.source]} plain />
                <Stat title="Ventas" value={settlement.sales_count} />
                {settlement.confirmed_at && (
                    <Stat title="Confirmado" value={`${formatDate(settlement.confirmed_at, true)}${settlement.confirmed_by_name ? ` · ${settlement.confirmed_by_name}` : ""}`} plain />
                )}
                {settlement.payment_method_name && <Stat title="Método de depósito" value={settlement.payment_method_name} plain />}
                {settlement.status === "CONFIRMED" && (
                    <Stat
                        title="Factura de comisiones"
                        value={settlement.supplier_invoice_number ? `Folio ${settlement.supplier_invoice_number}` : "Sin facturar"}
                        plain
                    />
                )}
                {settlement.cancelled_at && (
                    <Stat title="Anulado" value={`${formatDate(settlement.cancelled_at, true)}${settlement.cancelled_by_name ? ` · ${settlement.cancelled_by_name}` : ""}`} plain />
                )}
                {missing > 0 && (
                    <Section.Note>
                        {missing === 1 ? "A una venta" : `A ${missing} ventas`} le falta la comisión: el abono no se puede confirmar hasta que la informe TUU.
                    </Section.Note>
                )}
                {settlement.open_adjustments > 0 && (
                    <Section.Note>
                        {settlement.open_adjustments === 1 ? "Tiene una incidencia abierta" : `Tiene ${settlement.open_adjustments} incidencias abiertas`} en la mesa de ajustes (pagos tardíos o ventas anuladas tras abonar). Véalas en la pestaña Relaciones.
                    </Section.Note>
                )}
                {settlement.has_installments && (
                    <Section.Note>Incluye cuotas: la comisión de cada venta se reparte entre sus cuotas.</Section.Note>
                )}
            </Section>

            <Section title="Comisión">
                <Stat title="Neta" value={<MoneyDisplay amount={settlement.commission_net} />} />
                <Stat title="IVA" value={<MoneyDisplay amount={settlement.commission_vat} />} />
                <Stat title="Total descontado" strong value={<MoneyDisplay amount={settlement.commission_amount} />} />
            </Section>

            {settlement.notes && (
                <Section title="Notas">
                    <Stat title="Notas" value={settlement.notes} plain />
                </Section>
            )}

            <TerminalSettlementPayouts settlement={settlement} />
        </FormStack>
    )
}

function Stat({ title, value, plain, strong }: { title: string; value: ReactNode; plain?: boolean; strong?: boolean }) {
    const empty = value === null || value === undefined || value === ""
    return <Section.Row variant="stat" title={title} value={empty ? "—" : value} plain={plain} strong={strong} />
}

function TerminalSettlementPayouts({ settlement }: { settlement: TerminalSettlementDetail }) {
    const collection = useEntityCollection(terminalSalePayoutEntity, { rows: settlement.payouts }, { pagination: { mode: "none" } })
    return (
        <Section.Scope>
            <Section.Header title="Pagos de venta" />
            <Collection.Root collection={collection} label="Pagos del abono">
                <Collection.View table={terminalSalePayoutViews.table} emptyTitle="Sin pagos" emptyDescription="El abono no tiene pagos de venta." />
            </Collection.Root>
        </Section.Scope>
    )
}

export default TerminalSettlementDrawer
