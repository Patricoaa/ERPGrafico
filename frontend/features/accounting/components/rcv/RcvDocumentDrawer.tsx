"use client"

import { useMemo, useState, type ReactNode } from "react"
import { FileText } from "lucide-react"
import { FormStack, Metric, MetricStrip, MoneyDisplay, Section, StatusBadge } from "@/components/shared"
import { formatDate } from "@/components/entity-view"
import { EntityDrawer, relationsTab } from "@/features/_shared"
import { fiscalMatchRefValue } from "@/lib/fiscal-match"
import { useRcvDocument } from "../../hooks/useRcvDocuments"
import { formatRcvDteType, rcvAcknowledgementStatus } from "../../entity-view/rcvDocument.entity"
import { formatRcvPeriod } from "../../entity-view/rcvImport.entity"
import type { RcvDirection, RcvDocumentDetail } from "../../types"

export interface RcvDocumentDrawerProps {
    id: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
}

const DIRECTION_LABELS: Record<RcvDirection, string> = { PURCHASES: "Compra", SALES: "Venta" }

/** "202610" (período del SII) → "Octubre 2026"; otro formato se muestra tal cual. */
function formatRcvPeriodCode(period: string): string {
    const match = /^(\d{4})(\d{2})$/.exec(period)
    return match ? formatRcvPeriod(Number(match[1]), Number(match[2])) : period
}

/**
 * Ficha de solo lectura de un documento del RCV (`accounting.rcvdocument`), cargada por id.
 * "Relaciones" lleva a su cuadre y a las importaciones que lo trajeron (único acceso a esas fichas).
 */
export function RcvDocumentDrawer({ id, open, onOpenChange }: RcvDocumentDrawerProps) {
    const { document: doc, isLoading, isError } = useRcvDocument(id)

    return (
        <EntityDrawer
            archetype="record"
            label="accounting.rcvdocument"
            record={doc ?? (id ? { id } : null)}
            open={open}
            onOpenChange={onOpenChange}
            isLoading={isLoading || (!doc && !isError)}
            error={isError ? new Error("Revisa tu conexión e intenta nuevamente.") : undefined}
            // The subtitle places the document: type and folio, counterparty and direction.
            identityOptions={{
                overrideSubtitle: doc
                    ? `${doc.dte_type_label || `DTE ${doc.dte_type}`} ${doc.folio} · ${doc.counterparty_name} · ${DIRECTION_LABELS[doc.direction]}`
                    : undefined,
            }}
        >
            <EntityDrawer.Tabs
                tabs={[
                    { value: "detail", label: "Detalle", icon: FileText, content: doc ? <RcvDocumentDetailBody doc={doc} /> : null },
                    relationsTab("accounting.rcvdocument", id),
                ]}
            />
        </EntityDrawer>
    )
}

function RcvDocumentDetailBody({ doc }: { doc: RcvDocumentDetail }) {
    const [technicalOpen, setTechnicalOpen] = useState(false)
    const purchases = doc.direction === "PURCHASES"
    const ack = rcvAcknowledgementStatus(doc.acknowledgement)
    const match = fiscalMatchRefValue(doc.fiscal_match)
    const money = (amount: string) => <MoneyDisplay amount={amount} currency="CLP" />

    return (
        <FormStack level="sections">
            <MetricStrip label="Montos del documento" singleRow>
                <Metric label="Neto" value={money(doc.net_amount)} />
                <Metric label="IVA" value={money(purchases ? doc.vat_recoverable : doc.vat_amount)} />
                <Metric label="Total" value={money(doc.total_amount)} />
            </MetricStrip>

            <Section title="Estado">
                <Stat title="Cuadre" value={<StatusBadge status={match.status} label={match.label} intent={match.intent} size="sm" />} />
                <Stat
                    title="Acuse de recibo"
                    value={ack && <StatusBadge status={ack.status} label={ack.label} intent={ack.intent} size="sm" />}
                />
                <Stat title="Estado SII" value={doc.status} plain />
                {doc.is_missing && (
                    <Stat title="No vino en la última importación" value={<StatusBadge status="missing" label="Faltante" intent="warning" size="sm" />} />
                )}
            </Section>

            <Section title="Documento">
                <Stat title="Tipo de documento" value={formatRcvDteType(doc.dte_type, doc.dte_type_label)} plain />
                <Stat title="Folio" value={doc.folio} />
                <Stat title={purchases ? "RUT proveedor" : "RUT cliente"} value={doc.counterparty_rut} />
                <Stat title={purchases ? "Proveedor" : "Cliente"} value={doc.counterparty_name} plain />
                <Stat title="Período" value={formatRcvPeriodCode(doc.period)} plain />
                <Stat title="Emisión" value={doc.issue_date ? formatDate(doc.issue_date) : null} plain />
                <Stat title="Recepción SII" value={doc.received_at ? formatDate(doc.received_at, true) : null} plain />
                <Stat title="Acuse" value={doc.acknowledged_at ? formatDate(doc.acknowledged_at, true) : null} plain />
                <Stat
                    title="Referencia"
                    value={doc.reference_folio ? `${doc.reference_dte_type ?? ""} ${doc.reference_folio}`.trim() : null}
                    plain
                />
            </Section>

            <Section title="Otros montos">
                <Stat title="Exento" value={money(doc.exempt_amount)} />
                <Stat title="IVA no recuperable" value={money(doc.vat_non_recoverable)} />
                <Stat title="Otros impuestos" value={money(doc.other_taxes_total)} />
            </Section>

            <Section title="Datos técnicos">
                <Section.Row
                    title="Identificadores y registro crudo del SII"
                    expand={{
                        label: technicalOpen ? "Ocultar" : "Mostrar",
                        expanded: technicalOpen,
                        onToggle: () => setTechnicalOpen((v) => !v),
                        content: technicalOpen && <RcvDocumentTechnicalData doc={doc} />,
                    }}
                />
            </Section>
        </FormStack>
    )
}

/** Mounted only while open: the raw record can be large to serialize. */
function RcvDocumentTechnicalData({ doc }: { doc: RcvDocumentDetail }) {
    const rawText = useMemo(() => JSON.stringify(doc.raw, null, 2), [doc.raw])

    return (
        <div className="flex flex-col gap-3">
            <ul className="divide-y divide-border">
                <Stat title="RUT empresa" value={doc.company_rut} />
                <Stat title="Indicador de servicio" value={doc.service_indicator} plain />
                <Stat title="Tipo de operación" value={doc.operation_type} plain />
            </ul>
            <pre className="max-h-96 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-2xs text-muted-foreground whitespace-pre">
                {rawText}
            </pre>
        </div>
    )
}

/** Key–value row; empty values show a dash so every field stays visible. */
function Stat({ title, value, plain, strong }: { title: string; value: ReactNode; plain?: boolean; strong?: boolean }) {
    const empty = value === null || value === undefined || value === "" || value === false
    return <Section.Row variant="stat" title={title} value={empty ? "—" : value} plain={plain} strong={strong} />
}

export default RcvDocumentDrawer
