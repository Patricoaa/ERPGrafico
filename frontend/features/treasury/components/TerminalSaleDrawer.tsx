"use client"

import { useState, type ReactNode } from "react"
import { FileText } from "lucide-react"
import { FormStack, Metric, MetricStrip, MoneyDisplay, Section, StatusBadge } from "@/components/shared"
import { Collection, formatDate, useEntityCollection } from "@/components/entity-view"
import { EntityDrawer, relationsTab } from "@/features/_shared"
import { useTerminalSale } from "../hooks/useTerminalSales"
import type { TerminalSaleDetail } from "../types"
import {
    formatDteType,
    terminalSaleItemEntity,
    terminalSaleItemViews,
    terminalSaleMatchStatus,
    terminalSalePaymentType,
    terminalSaleReconciliationEntity,
    terminalSaleReconciliationViews,
    terminalSaleSettlement,
    terminalSaleStatus,
    toTerminalSaleItemRows,
    toTerminalSaleReconciliationRows,
} from "../entity-view/terminalSale.entity"

export interface TerminalSaleDrawerProps {
    id: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
}

const SOURCE_LABELS: Record<string, string> = { BRANCH: "Reporte de sucursal", GENERAL: "Reporte general" }

/**
 * Ficha de solo lectura de una venta TUU sincronizada (`treasury.terminalsale`), cargada por id.
 * "Detalle": montos, estado (venta, cuadre y abono), datos de la venta, ítems, abonos y, plegados,
 * los identificadores técnicos con la copia cruda de los reportes. "Relaciones": cuadre, cobro e
 * importaciones (`DocumentRelationsTab`), único acceso a sus fichas.
 */
export function TerminalSaleDrawer({ id, open, onOpenChange }: TerminalSaleDrawerProps) {
    const { sale, isLoading, isError } = useTerminalSale(id)

    return (
        <EntityDrawer
            archetype="record"
            label="treasury.terminalsale"
            record={sale ?? (id ? { id } : null)}
            open={open}
            onOpenChange={onOpenChange}
            isLoading={isLoading || (!sale && !isError)}
            error={isError ? new Error("Revisa tu conexión e intenta nuevamente.") : undefined}
            // The subtitle places the sale: provider, device and moment.
            identityOptions={{
                overrideSubtitle: sale
                    ? `${sale.provider_name} · ${sale.device_name ?? sale.serial_number} · ${formatDate(sale.transaction_at, true)}`
                    : undefined,
            }}
        >
            <EntityDrawer.Tabs
                tabs={[
                    { value: "detail", label: "Detalle", icon: FileText, content: sale ? <TerminalSaleDetailBody sale={sale} /> : null },
                    relationsTab("treasury.terminalsale", id),
                ]}
            />
        </EntityDrawer>
    )
}

function TerminalSaleDetailBody({ sale }: { sale: TerminalSaleDetail }) {
    const [technicalOpen, setTechnicalOpen] = useState(false)
    const commission = sale.commission_amount === null ? null : -Math.abs(Number(sale.commission_amount))
    const paymentType = terminalSalePaymentType(sale.payment_type)
    const status = terminalSaleStatus(sale.status)
    const match = terminalSaleMatchStatus(sale.fiscal_match)
    const money = (amount: string | number | null) =>
        amount === null ? null : <MoneyDisplay amount={amount} currency={sale.currency} />

    return (
        <FormStack level="sections">
            <MetricStrip label="Montos de la venta" singleRow>
                <Metric label="Total" value={money(sale.total_amount)} />
                <Metric label="Comisión" value={money(commission)} />
                <Metric label="Neto" value={money(sale.net_amount)} />
            </MetricStrip>

            <Section title="Estado">
                <Stat title="Venta" value={<StatusBadge status={status.status} label={status.label} intent={status.intent} size="sm" />} />
                <Stat title="Cuadre" value={<StatusBadge status={match.status} label={match.label} intent={match.intent} size="sm" />} />
                <Stat title="Fecha de abono" value={terminalSaleSettlement(sale.settlement_date)} plain />
            </Section>

            <Section title="Venta">
                <Stat title="Documento" value={formatDteType(sale.document_type, sale.document_type_label)} plain />
                <Stat title="Tipo de pago" value={<StatusBadge status={paymentType.status} label={paymentType.label} intent={paymentType.intent} size="sm" />} />
                <Stat title="Marca" value={sale.card_brand} plain />
                <Stat title="Emisor" value={sale.card_issuer} plain />
                <Stat title="Tipo de cuotas" value={sale.installment_type} plain />
                <Stat title="Cuotas" value={sale.installment_count} />
            </Section>

            <Section title="Montos y abono">
                <Stat title="Venta" value={money(sale.sale_amount)} />
                <Stat title="Propina" value={money(sale.tip_amount)} />
                <Stat title="Vuelto (cashback)" value={money(sale.cashback_amount)} />
                <Stat title="ID abono" value={sale.settlement_id} />
                <Stat title="Monto abonado" strong value={money(sale.settlement_amount)} />
            </Section>

            <TerminalSaleItems items={sale.items} />
            <TerminalSaleReconciliations reconciliations={sale.reconciliations} />

            <Section title="Datos técnicos">
                <Section.Row
                    title="Identificadores y copia cruda de TUU"
                    expand={{
                        label: technicalOpen ? "Ocultar" : "Mostrar",
                        expanded: technicalOpen,
                        onToggle: () => setTechnicalOpen((v) => !v),
                        content: <TerminalSaleTechnicalData sale={sale} />,
                    }}
                />
            </Section>
        </FormStack>
    )
}

function TerminalSaleTechnicalData({ sale }: { sale: TerminalSaleDetail }) {
    return (
        <>
            <ul className="divide-y divide-border">
                <Stat title="ID venta" value={sale.sale_id} />
                <Stat title="N° secuencia" value={sale.sequence_number} />
                <Stat title="N° de serie" value={sale.serial_number} />
                <Stat title="Sucursal" value={sale.location_id} />
                <Stat title="BIN" value={sale.card_bin} />
                <Stat title="Origen de la tarjeta" value={sale.card_origin} plain />
                <Stat title="Adquirente" value={sale.acquirer_id} />
                <Stat title="Tipo DTE (ERP)" value={sale.dte_type} />
                <Stat title="Instancia" value={sale.instance} />
                <Stat title="Estado original" value={sale.raw_status} />
                <Stat title="Clave natural" value={sale.natural_key} />
                <Stat title="Fuentes" value={sale.sources.map((s) => SOURCE_LABELS[s] ?? s).join(" · ")} plain />
            </ul>
            <pre className="mt-2 max-h-96 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-2xs text-muted-foreground whitespace-pre">
                {JSON.stringify(sale.raw, null, 2)}
            </pre>
        </>
    )
}

/** Key–value row; empty values show a dash so every field of the sale stays visible. */
function Stat({ title, value, plain, strong }: { title: string; value: ReactNode; plain?: boolean; strong?: boolean }) {
    const empty = value === null || value === undefined || value === ""
    return <Section.Row variant="stat" title={title} value={empty ? "—" : value} plain={plain} strong={strong} />
}

function TerminalSaleItems({ items }: { items: Record<string, unknown>[] }) {
    const collection = useEntityCollection(terminalSaleItemEntity, { rows: toTerminalSaleItemRows(items) }, { pagination: { mode: "none" } })
    return (
        <Section.Scope>
            <Section.Header title="Ítems" />
            <Collection.Root collection={collection} label="Ítems de la venta">
                <Collection.View table={terminalSaleItemViews.table} emptyTitle="Sin ítems" emptyDescription="TUU no informó ítems para esta venta." />
            </Collection.Root>
        </Section.Scope>
    )
}

function TerminalSaleReconciliations({ reconciliations }: { reconciliations: Record<string, unknown>[] }) {
    const collection = useEntityCollection(
        terminalSaleReconciliationEntity,
        { rows: toTerminalSaleReconciliationRows(reconciliations) },
        { pagination: { mode: "none" } },
    )
    return (
        <Section.Scope>
            <Section.Header title="Abonos (conciliaciones)" />
            <Collection.Root collection={collection} label="Abonos de la venta">
                <Collection.View table={terminalSaleReconciliationViews.table} emptyTitle="Sin abonos" emptyDescription="La venta aún no tiene abonos informados." />
            </Collection.Root>
        </Section.Scope>
    )
}

export default TerminalSaleDrawer
