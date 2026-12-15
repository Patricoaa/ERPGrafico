"use client"

import { useMemo, useState, type ReactNode } from "react"
import { FileText, Receipt } from "lucide-react"
import { Banner, FormStack, Metric, MetricStrip, Section, StatusBadge } from "@/components/shared"
import { Collection, formatDate, useEntityCollection } from "@/components/entity-view"
import { EntityDrawer } from "@/features/_shared"
import { useRcvImport } from "../../hooks/useRcvImports"
import {
    RCV_DIRECTION_LABELS,
    RCV_TRIGGER_LABELS,
    formatRcvDuration,
    formatRcvPeriod,
    rcvImportAttemptEntity,
    rcvImportAttemptViews,
    rcvImportStatus,
    rcvImportSummaryEntity,
    rcvImportSummaryViews,
} from "../../entity-view/rcvImport.entity"
import { RcvImportDocumentsView } from "./RcvImportDocumentsView"
import type { RcvImportAttempt, RcvImportDetail, RcvImportSummary } from "../../types"

export interface RcvImportDrawerProps {
    id: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
}

/**
 * Ficha de solo lectura de una importación del RCV (`accounting.rcvimport`), cargada por id.
 * Se refresca sola mientras la importación está en cola o corriendo (el hook hace el polling).
 */
export function RcvImportDrawer({ id, open, onOpenChange }: RcvImportDrawerProps) {
    const { rcvImport, isLoading, isError } = useRcvImport(id)

    return (
        <EntityDrawer
            archetype="record"
            label="accounting.rcvimport"
            record={rcvImport ?? (id ? { id } : null)}
            open={open}
            onOpenChange={onOpenChange}
            isLoading={isLoading || (!rcvImport && !isError)}
            error={isError ? new Error("Revisa tu conexión e intenta nuevamente.") : undefined}
            // The subtitle places the import: direction and period.
            identityOptions={{
                overrideSubtitle: rcvImport
                    ? `${RCV_DIRECTION_LABELS[rcvImport.direction]} · ${formatRcvPeriod(rcvImport.year, rcvImport.month)}`
                    : undefined,
            }}
        >
            <EntityDrawer.Tabs
                tabs={[
                    { value: "resumen", label: "Resumen", icon: FileText, content: rcvImport ? <RcvImportSummaryBody rcvImport={rcvImport} /> : null },
                    { value: "detalle", label: "Detalle", icon: Receipt, content: rcvImport ? <RcvImportDocumentsView rcvImport={rcvImport} /> : null },
                ]}
            />
        </EntityDrawer>
    )
}

function RcvImportSummaryBody({ rcvImport }: { rcvImport: RcvImportDetail }) {
    const [technicalOpen, setTechnicalOpen] = useState(false)
    const status = rcvImportStatus(rcvImport)

    return (
        <FormStack level="sections">
            {rcvImport.error_message && (
                <Banner tone="destructive" live="alert" title="La importación falló">
                    {rcvImport.error_message}
                </Banner>
            )}
            {rcvImport.warnings.length > 0 && (
                <Banner tone="warning" title={rcvImport.warnings.length === 1 ? "Aviso" : `${rcvImport.warnings.length} avisos`}>
                    <ul className="list-disc space-y-1 pl-4">
                        {rcvImport.warnings.map((warning, i) => (
                            <li key={`${i}-${warning}`}>{warning}</li>
                        ))}
                    </ul>
                </Banner>
            )}

            <MetricStrip label="Conteos de la importación" singleRow>
                <Metric label="Recibidos" value={rcvImport.received_count} />
                <Metric label="Nuevos" value={rcvImport.created_count} />
                <Metric label="Actualizados" value={rcvImport.updated_count} />
                <Metric label="Faltantes" value={rcvImport.missing_count} />
            </MetricStrip>

            <RcvImportSummaries summaries={rcvImport.summaries} />

            <Section title="Importación">
                <Stat title="Estado" value={<StatusBadge status={status.status} label={status.label} intent={status.intent} size="sm" />} />
                <Stat title="Origen" value={RCV_TRIGGER_LABELS[rcvImport.trigger]} plain />
                <Stat title="Usuario" value={rcvImport.triggered_by_name} plain />
                <Stat title="Contactos creados" value={rcvImport.contacts_created_count} />
            </Section>

            <Section title="Consulta">
                <Stat title="Período" value={formatRcvPeriod(rcvImport.year, rcvImport.month)} plain />
                <Stat title="Dirección" value={RCV_DIRECTION_LABELS[rcvImport.direction]} plain />
            </Section>

            <Section title="Datos técnicos">
                <Section.Row
                    title="Tiempos, intentos y respuesta del SII"
                    expand={{
                        label: technicalOpen ? "Ocultar" : "Mostrar",
                        expanded: technicalOpen,
                        onToggle: () => setTechnicalOpen((v) => !v),
                        content: technicalOpen && <RcvImportTechnicalData rcvImport={rcvImport} />,
                    }}
                />
            </Section>
        </FormStack>
    )
}

/** Mounted only while open: the raw response can be large to serialize. */
function RcvImportTechnicalData({ rcvImport }: { rcvImport: RcvImportDetail }) {
    const rawText = useMemo(() => JSON.stringify(rcvImport.raw_response, null, 2), [rcvImport.raw_response])

    return (
        <div className="flex flex-col gap-3">
            <ul className="divide-y divide-border">
                <Stat title="Inicio" value={rcvImport.started_at ? formatDate(rcvImport.started_at, true) : null} plain />
                <Stat title="Fin" value={rcvImport.finished_at ? formatDate(rcvImport.finished_at, true) : null} plain />
                <Stat title="Duración" value={formatRcvDuration(rcvImport.started_at, rcvImport.finished_at)} />
                <Stat title="API key" value={rcvImport.masked_key} />
            </ul>
            <RcvImportAttempts attempts={rcvImport.attempts} />
            <pre className="max-h-96 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-2xs text-muted-foreground whitespace-pre">
                {rawText}
            </pre>
        </div>
    )
}

/** Key–value row; empty values show a dash so every field stays visible. */
function Stat({ title, value, plain }: { title: string; value: ReactNode; plain?: boolean }) {
    const empty = value === null || value === undefined || value === ""
    return <Section.Row variant="stat" title={title} value={empty ? "—" : value} plain={plain} />
}

function RcvImportSummaries({ summaries }: { summaries: RcvImportSummary[] }) {
    const collection = useEntityCollection(rcvImportSummaryEntity, { rows: summaries }, { pagination: { mode: "none" } })
    return (
        <Section.Scope>
            <Section.Header title="Resumen del SII" />
            <Collection.Root collection={collection} label="Resumen del SII">
                <Collection.View table={rcvImportSummaryViews.table} emptyTitle="Sin resumen" emptyDescription="El SII no informó un resumen para esta importación." />
            </Collection.Root>
        </Section.Scope>
    )
}

function RcvImportAttempts({ attempts }: { attempts: RcvImportAttempt[] }) {
    const collection = useEntityCollection(rcvImportAttemptEntity, { rows: attempts }, { pagination: { mode: "none" } })
    return (
        <Section.Scope>
            <Section.Header title="Intentos" />
            <Collection.Root collection={collection} label="Intentos de la importación">
                <Collection.View table={rcvImportAttemptViews.table} emptyTitle="Sin intentos" emptyDescription="Aún no se hizo ninguna consulta al SII." />
            </Collection.Root>
        </Section.Scope>
    )
}

export default RcvImportDrawer
