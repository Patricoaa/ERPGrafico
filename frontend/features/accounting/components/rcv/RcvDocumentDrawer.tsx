"use client"

import { useMemo, useState, type ReactNode } from "react"
import { FileText } from "lucide-react"
import { FormStack, MoneyDisplay, Section, StatusBadge } from "@/components/shared"
import { formatDate } from "@/components/entity-view"
import { useGlobalModalActions } from "@/components/providers/GlobalModalProvider"
import { Button } from "@/components/ui/button"
import { EntityDrawer } from "@/features/_shared"
import { fiscalMatchRefValue } from "@/lib/fiscal-match"
import { useRcvDocument } from "../../hooks/useRcvDocuments"
import { formatRcvDteType, rcvAcknowledgementStatus } from "../../entity-view/rcvDocument.entity"
import { formatRcvPeriod } from "../../entity-view/rcvImport.entity"
import type { RcvDirection, RcvDocumentDetail, RcvImportRef } from "../../types"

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
 * Incluye el enlace a la importación que lo trajo y la copia cruda del SII ("Datos originales", plegable).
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
            // Named by its source identifiers, not by the registry template.
            identityOptions={{
        overrideTitle: doc ? `${doc.dte_type_label || `DTE ${doc.dte_type}`} ${doc.folio}` : "Documento RCV",
            overrideSubtitle: doc ? `${doc.counterparty_name} · ${DIRECTION_LABELS[doc.direction]}` : undefined,
            }}
        >
            <EntityDrawer.Tabs
                tabs={[{ value: "detail", label: "Detalle", icon: FileText, content: doc ? <RcvDocumentDetailBody doc={doc} /> : null }]}
            />
        </EntityDrawer>
    )
}

function RcvDocumentDetailBody({ doc }: { doc: RcvDocumentDetail }) {
    const [rawOpen, setRawOpen] = useState(false)
    // Solo se serializa al desplegar: la copia cruda puede ser grande.
    const rawText = useMemo(() => (rawOpen ? JSON.stringify(doc.raw, null, 2) : ""), [rawOpen, doc.raw])
    const purchases = doc.direction === "PURCHASES"
    const ack = rcvAcknowledgementStatus(doc.acknowledgement)
    const money = (amount: string) => <MoneyDisplay amount={amount} currency="CLP" />

    return (
        <FormStack level="sections">
            <Section title="Identificación">
                <Stat title="Tipo de documento" value={formatRcvDteType(doc.dte_type, doc.dte_type_label)} plain />
                <Stat title="Folio" value={doc.folio} />
                <Stat title={purchases ? "RUT proveedor" : "RUT cliente"} value={doc.counterparty_rut} />
                <Stat title={purchases ? "Proveedor" : "Cliente"} value={doc.counterparty_name} plain />
                <Stat title="Período" value={formatRcvPeriodCode(doc.period)} plain />
                <Stat title="RUT empresa" value={doc.company_rut} />
            </Section>

            <Section title="Fechas">
                <Stat title="Emisión" value={doc.issue_date ? formatDate(doc.issue_date) : null} plain />
                <Stat title="Recepción SII" value={doc.received_at ? formatDate(doc.received_at, true) : null} plain />
                <Stat title="Acuse" value={doc.acknowledged_at ? formatDate(doc.acknowledged_at, true) : null} plain />
            </Section>

            <Section title="Montos">
                <Stat title="Exento" value={money(doc.exempt_amount)} />
                <Stat title="Neto" value={money(doc.net_amount)} />
                <Stat title="IVA" value={money(purchases ? doc.vat_recoverable : doc.vat_amount)} />
                <Stat title="IVA no recuperable" value={money(doc.vat_non_recoverable)} />
                <Stat title="Otros impuestos" value={money(doc.other_taxes_total)} />
                <Stat title="Total" strong value={money(doc.total_amount)} />
            </Section>

            <Section title="Estado">
                <Stat title="Estado" value={doc.status} plain />
                <Stat
                    title="Acuse de recibo"
                    value={ack && <StatusBadge status={ack.status} label={ack.label} intent={ack.intent} size="sm" />}
                />
                <Stat title="Indicador de servicio" value={doc.service_indicator} plain />
                <Stat
                    title="Referencia"
                    value={doc.reference_folio ? `${doc.reference_dte_type ?? ""} ${doc.reference_folio}`.trim() : null}
                    plain
                />
            </Section>

            <RcvFiscalMatchSection doc={doc} />

            <RcvImportSection doc={doc} />

            <Section title="Datos originales">
                <Section.Row
                    title="Copia cruda del registro del SII"
                    expand={{
                        label: rawOpen ? "Ocultar" : "Mostrar",
                        expanded: rawOpen,
                        onToggle: () => setRawOpen((v) => !v),
                        content: rawOpen && (
                            <pre className="max-h-96 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-2xs text-muted-foreground whitespace-pre">
                                {rawText}
                            </pre>
                        ),
                    }}
                />
            </Section>
        </FormStack>
    )
}

/** Cuadre del documento: estado de su grupo y acceso a la ficha del grupo (ADR-0141). */
function RcvFiscalMatchSection({ doc }: { doc: RcvDocumentDetail }) {
    const { openEntity } = useGlobalModalActions()
    const status = fiscalMatchRefValue(doc.fiscal_match)
    const groupId = doc.fiscal_match?.id

    return (
        <Section title="Cuadre">
            <Section.Row
                title="Cuadre"
                value={<StatusBadge status={status.status} label={status.label} intent={status.intent} size="sm" />}
                actions={
                    groupId !== undefined ? (
                        <Button type="button" size="sm" variant="outline" onClick={() => openEntity("tax.fiscalmatch", groupId)}>
                            Ver cuadre
                        </Button>
                    ) : undefined
                }
            />
        </Section>
    )
}

function RcvImportSection({ doc }: { doc: RcvDocumentDetail }) {
    return (
        <Section title="Importación">
            <Stat title="Primera importación" value={<ImportLink importRef={doc.first_import} />} />
            <Stat title="Última importación" value={<ImportLink importRef={doc.last_import} />} />
            {doc.is_missing && (
                <Stat
                    title="No vino en la última importación"
                    value={
                        <span className="inline-flex items-center gap-2">
                            <StatusBadge status="missing" label="Faltante" intent="warning" size="sm" />
                            <ImportLink importRef={doc.missing_since_import} />
                        </span>
                    }
                />
            )}
        </Section>
    )
}

function ImportLink({ importRef }: { importRef: RcvImportRef | null }) {
    const { openEntity } = useGlobalModalActions()
    if (!importRef) return null
    return (
        <Button type="button" variant="link" className="h-auto p-0" onClick={() => openEntity("accounting.rcvimport", importRef.id)}>
            {`Importación ${formatRcvPeriodCode(importRef.period)}`}
        </Button>
    )
}

/** Key–value row; empty values show a dash so every field stays visible. */
function Stat({ title, value, plain, strong }: { title: string; value: ReactNode; plain?: boolean; strong?: boolean }) {
    const empty = value === null || value === undefined || value === "" || value === false
    return <Section.Row variant="stat" title={title} value={empty ? "—" : value} plain={plain} strong={strong} />
}

export default RcvDocumentDrawer
