"use client"

import type { ReactNode } from "react"
import { FileText, Receipt } from "lucide-react"
import { Banner, FormStack, Metric, MetricStrip, Section, StatusBadge } from "@/components/shared"
import { formatDate } from "@/components/entity-view"
import { EntityDrawer } from "@/features/_shared"
import { useTerminalSyncRun } from "../hooks/useTerminalSync"
import { TerminalSyncRunSalesView } from "./TerminalSyncRunSalesView"
import {
    TERMINAL_SYNC_TRIGGER_LABELS,
    formatTerminalSyncDuration,
    terminalSyncRunStatus,
} from "../entity-view/terminalSyncRun.entity"
import type { TerminalSyncRun } from "../types"

export interface TerminalSyncRunDrawerProps {
    id: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
}

/**
 * Ficha de solo lectura de una importación de ventas TUU (`treasury.terminalsyncrun`), cargada por id.
 * Se refresca sola mientras la ejecución está en curso (el hook hace el polling).
 */
export function TerminalSyncRunDrawer({ id, open, onOpenChange }: TerminalSyncRunDrawerProps) {
    const { run, isLoading, isError } = useTerminalSyncRun(id)

    return (
        <EntityDrawer
            archetype="record"
            label="treasury.terminalsyncrun"
            record={run ?? (id ? { id } : null)}
            open={open}
            onOpenChange={onOpenChange}
            isLoading={isLoading || (!run && !isError)}
            error={isError ? new Error("Revisa tu conexión e intenta nuevamente.") : undefined}
            // The subtitle places the import: provider and requested range.
            identityOptions={{
                overrideSubtitle: run
                    ? `${run.provider_name} · ${formatDate(run.start_date)} – ${formatDate(run.end_date)}`
                    : undefined,
            }}
        >
            <EntityDrawer.Tabs
                tabs={[
                    { value: "resumen", label: "Resumen", icon: FileText, content: run ? <TerminalSyncRunSummaryBody run={run} /> : null },
                    { value: "detalle", label: "Detalle", icon: Receipt, content: run ? <TerminalSyncRunSalesView run={run} /> : null },
                ]}
            />
        </EntityDrawer>
    )
}

function TerminalSyncRunSummaryBody({ run }: { run: TerminalSyncRun }) {
    const status = terminalSyncRunStatus(run.status)

    return (
        <FormStack level="sections">
            <MetricStrip label="Conteos de la importación" singleRow>
                <Metric label="Traídas" value={run.fetched_count} />
                <Metric label="Nuevas" value={run.created_count} />
                <Metric label="Actualizadas" value={run.updated_count} />
            </MetricStrip>

            <Section title="Importación">
                <Stat title="Estado" value={<StatusBadge status={status.status} label={status.label} intent={status.intent} size="sm" />} />
                <Stat title="Proveedor" value={run.provider_name} plain />
                <Stat title="Rango" value={`${formatDate(run.start_date)} – ${formatDate(run.end_date)}`} plain />
                <Stat title="Origen" value={TERMINAL_SYNC_TRIGGER_LABELS[run.trigger]} plain />
                <Stat title="Usuario" value={run.triggered_by_name} plain />
            </Section>

            <Section title="Ejecución">
                <Stat title="Inicio" value={formatDate(run.started_at, true)} plain />
                <Stat title="Fin" value={run.finished_at ? formatDate(run.finished_at, true) : null} plain />
                <Stat title="Duración" value={formatTerminalSyncDuration(run.started_at, run.finished_at)} />
                <Stat title="Intentos" value={run.attempts} />
            </Section>

            {run.error_message && (
                <Banner tone="destructive" live="alert" title="La importación falló">
                    {run.error_message}
                </Banner>
            )}
            {run.warnings.length > 0 && (
                <Banner tone="warning" title={run.warnings.length === 1 ? "Aviso" : `${run.warnings.length} avisos`}>
                    <ul className="list-disc space-y-1 pl-4">
                        {run.warnings.map((warning, i) => (
                            <li key={`${i}-${warning}`}>{warning}</li>
                        ))}
                    </ul>
                </Banner>
            )}
        </FormStack>
    )
}

/** Key–value row; empty values show a dash so every field stays visible. */
function Stat({ title, value, plain }: { title: string; value: ReactNode; plain?: boolean }) {
    const empty = value === null || value === undefined || value === ""
    return <Section.Row variant="stat" title={title} value={empty ? "—" : value} plain={plain} />
}

export default TerminalSyncRunDrawer
