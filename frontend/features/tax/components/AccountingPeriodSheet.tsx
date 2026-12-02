"use client"

import { useEffect, useState, useMemo } from "react"
import { FileText, Link2 } from "lucide-react"
import { useGlobalModals } from "@/components/providers/GlobalModalProvider"
import {
    DocumentDrawerShell,
    DocumentActionsMenu,
    DocumentLifecycle,
    DocumentFieldGrid,
    StatusBadge,
    type DocumentField,
    type DocumentSheetTab,
    type LifecycleStep,
} from "@/components/shared"
import { EntitySidebar } from "@/features/comments"
import { useDrawerIdentity } from "@/features/_shared"
import {
    DocumentPreviewModal,
    useDocumentOutput,
} from "@/features/documents"
import { useTaxPeriod } from "@/features/tax/hooks/useTaxQueries"
import type { TaxPeriodDetail } from "@/features/tax/types"
import { format } from "date-fns"
import { toDate } from "@/lib/utils"

const LABEL = "tax.accountingperiod"
const AUDIT_TYPE = "tax_period" as const

/**
 * Ficha documental de Período Contable (ADR-0083, component-document-sheet.md).
 * Modo VISTA: usa DocumentDrawerShell con tabs Resumen · Relaciones,
 * ciclo de vida, actions menu y EntitySidebar (comentarios + actividad).
 */
export interface AccountingPeriodSheetProps {
    id: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
    embedded?: boolean
    onActionSuccess?: () => void
}

export function AccountingPeriodSheet({ id, open, onOpenChange, embedded = false }: AccountingPeriodSheetProps) {
    const { taxPeriod: period, isLoading: loading, isError } = useTaxPeriod(id ?? undefined)

    const [tab, setTab] = useState("summary")

    // PDF desde la salida documental (ADR-0169)
    const outputId = period?.id
    const outputRef = useMemo(() => (outputId ? { label: LABEL, id: outputId } : null), [outputId])
    const output = useDocumentOutput(outputRef)
    const displayId = `Período ${period?.month_display || period?.id || id}`
    const identity = useDrawerIdentity(LABEL, "view", period, { overrideTitle: displayId })

    const { setEntityDisplay } = useGlobalModals()
    useEffect(() => {
        if (period?.id && displayId) setEntityDisplay(LABEL, period.id, String(displayId))
    }, [period?.id, displayId, setEntityDisplay])

    const lifecycleSteps = period ? getAccountingPeriodLifecycle(period) : null

    const tabs: DocumentSheetTab[] = period ? [
        { value: "summary", label: "Resumen", icon: FileText, content: <AccountingPeriodSummaryTab period={period} /> },
        {
            value: "relations", label: "Relaciones", icon: Link2, hidden: true, // backend/tax/relations.py no existe: sin proveedor de relaciones
            content: null,
        },
    ] : []

    return (
        <>

            <DocumentDrawerShell
                open={open}
                onOpenChange={onOpenChange}
                embedded={embedded}
                title={identity.title}
                subtitle={identity.subtitle}
                icon={identity.icon}
                headerActions={period && (
                    <DocumentActionsMenu
                        output={{ onPreview: output.preview, onDownload: output.download, onPrint: output.print }}
                    />
                )}
                isLoading={loading || (!period && !isError)}
                error={isError ? new Error("No se pudo cargar el período") : undefined}
                loadingLabel="Cargando período contable"
                lifecycle={lifecycleSteps && (
                    <DocumentLifecycle
                        steps={lifecycleSteps}
                    />
                )}
                tabs={tabs}
                tab={tab}
                onTabChange={setTab}
                sidebar={period && !embedded ? <EntitySidebar entityType={AUDIT_TYPE} entityId={period.id} /> : undefined}
            />
            {outputRef && <DocumentPreviewModal {...output.previewState} title={String(displayId)} />}
        </>
    )
}

function AccountingPeriodSummaryTab({ period }: { period: TaxPeriodDetail }) {
    const contextFields: DocumentField[] = [
        {
            label: "Mes",
            value: period.month_display,
        },
        {
            label: "Año",
            value: period.year,
        },
        {
            label: "Estado",
            value: <StatusBadge status={period.status} variant="badge" />,
        },
        {
            label: "Período Tributario",
            value: period.tax_period_display || "—",
        },
        {
            label: "Fecha Inicio",
            value: period.start_date ? format(toDate(period.start_date), "dd/MM/yyyy") : "—",
        },
        {
            label: "Fecha Fin",
            value: period.end_date ? format(toDate(period.end_date), "dd/MM/yyyy") : "—",
        },
    ]

    return (
        <div className="space-y-8">
            <section aria-label="Contexto">
                <DocumentFieldGrid fields={contextFields} className="w-auto justify-start text-left" />
            </section>
        </div>
    )
}

function getAccountingPeriodLifecycle(period: TaxPeriodDetail): LifecycleStep[] {
    const steps: LifecycleStep[] = [
        { id: "origin", label: "Origen", icon: FileText, status: "success" },
    ]

    if (period.status === "CLOSED") {
        steps.push({ id: "closed", label: "Cerrado", icon: FileText, status: "success" })
    } else if (period.status === "OPEN") {
        steps.push({ id: "closed", label: "Cerrar", icon: FileText, status: "active" })
    } else {
        steps.push({ id: "closed", label: "Cerrar", icon: FileText, status: "neutral" })
    }

    return steps
}
