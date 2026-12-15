"use client"

import type { ReactNode } from "react"
import { Check, FileText, Receipt } from "lucide-react"
import { FormStack, toDrawerItems, Metric, MetricStrip, MoneyDisplay, Section, StatusBadge } from "@/components/shared"
import { Collection, formatDate, useEntityCollection } from "@/components/entity-view"
import { EntityDrawer, relationsTab } from "@/features/_shared"
import { useTerminalSettlement } from "../hooks/useTerminalSettlements"
import { useTerminalSettlementRecordActions } from "../hooks/useTerminalSettlementRecordActions"
import { terminalSettlementActions } from "../terminalSettlementActions"
import type { TerminalSettlementDetail } from "../types"
import {
    TERMINAL_SETTLEMENT_SOURCE_LABELS,
    terminalSalePayoutEntity,
    terminalSalePayoutViews,
    terminalSettlementCompleteness,
    terminalSettlementStatus,
} from "../entity-view/terminalSettlement.entity"

export interface TerminalSettlementDrawerProps {
    id: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
}

/**
 * Ficha de un abono de terminal (`treasury.terminalsettlement`, ADR-0224). "Detalle": montos, estado
 * y avisos. "Pagos": los pagos de venta que lo componen. "Relaciones": ventas, movimiento bancario y asiento.
 * Confirmar (borrador completo) es la acción principal; anular va en el menú (un automático en
 * borrador no se anula: se recalcula solo).
 */
export function TerminalSettlementDrawer({ id, open, onOpenChange }: TerminalSettlementDrawerProps) {
    const { settlement, isLoading, isError } = useTerminalSettlement(id)
    const { ctx, dialogs } = useTerminalSettlementRecordActions()

    // Same definition as the row's menu (ADR-0171); confirm is the primary action, the rest go to the ⋮.
    const items = settlement ? toDrawerItems(terminalSettlementActions.structured(settlement, ctx)) : []
    const primary = items.find((i) => i.id === "post")
    const primaryAction = primary ? { ...primary, id: "confirm", icon: Check } : null
    const actions = items.filter((i) => i.id !== "post")
    // The bank movement is reconciled: only the detail knows it, so it dims the reopen the list row allows.
    const reopen = actions.find((i) => i.id === "reopen")
    if (reopen && settlement?.movement_reconciled && !reopen.disabled) {
        reopen.disabled = true
        reopen.disabledReason = "El ingreso está conciliado con la cartola: deshaga la conciliación primero"
    }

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
                        { value: "payouts", label: "Pagos", icon: Receipt, content: settlement ? <TerminalSettlementPayouts settlement={settlement} /> : null },
                        relationsTab("treasury.terminalsettlement", id),
                    ]}
                />
            </EntityDrawer>

            {dialogs}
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
        <Collection.Root collection={collection} label="Pagos del abono">
            <Collection.View table={terminalSalePayoutViews.table} emptyTitle="Sin pagos" emptyDescription="El abono no tiene pagos de venta." />
        </Collection.Root>
    )
}

export default TerminalSettlementDrawer
