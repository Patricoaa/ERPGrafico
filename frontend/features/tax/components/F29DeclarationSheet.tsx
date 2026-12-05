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
import { useF29Detail } from "@/features/tax/hooks/useTaxQueries"
import type { F29Detail } from "@/features/tax/types"
import { format } from "date-fns"
import { toDate } from "@/lib/utils"

const LABEL = "tax.f29declaration"
const AUDIT_TYPE = "f29_declaration" as const

/**
 * Ficha documental de Declaración F29 (ADR-0083, component-document-sheet.md).
 * Modo VISTA: usa DocumentDrawerShell con tabs Resumen · Relaciones,
 * ciclo de vida, actions menu y EntitySidebar (comentarios + actividad).
 */
export interface F29DeclarationSheetProps {
    id: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
    embedded?: boolean
    onActionSuccess?: () => void
}

export function F29DeclarationSheet({ id, open, onOpenChange, embedded = false }: F29DeclarationSheetProps) {
    const { f29Detail: declaration, isLoading: loading, isError } = useF29Detail(id ?? undefined)

    const [tab, setTab] = useState("summary")

    // PDF desde la salida documental (ADR-0169)
    const outputId = declaration?.id
    const outputRef = useMemo(() => (outputId ? { label: LABEL, id: outputId } : null), [outputId])
    const output = useDocumentOutput(outputRef)
    const displayId = `Declaración F29 — ${declaration?.period_display || id}`
    const identity = useDrawerIdentity(LABEL, "view", declaration, { overrideTitle: displayId })

    const { setEntityDisplay } = useGlobalModals()
    useEffect(() => {
        if (declaration?.id && displayId) setEntityDisplay(LABEL, declaration.id, String(displayId))
    }, [declaration?.id, displayId, setEntityDisplay])

    const lifecycleSteps = declaration ? getF29Lifecycle(declaration) : null

    const tabs: DocumentSheetTab[] = declaration ? [
        { value: "summary", label: "Resumen", icon: FileText, content: <F29SummaryTab declaration={declaration} /> },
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
                headerActions={declaration && (
                    <DocumentActionsMenu
                        output={{ onPreview: output.preview, onDownload: output.download, onPrint: output.print }}
                    />
                )}
                isLoading={loading || (!declaration && !isError)}
                error={isError ? new Error("No se pudo cargar la declaración") : undefined}
                loadingLabel="Cargando declaración F29"
                lifecycle={lifecycleSteps && (
                    <DocumentLifecycle
                        steps={lifecycleSteps}
                    />
                )}
                tabs={tabs}
                tab={tab}
                onTabChange={setTab}
                sidebar={declaration && !embedded ? <EntitySidebar entityType={AUDIT_TYPE} entityId={declaration.id} /> : undefined}
            />
            {outputRef && <DocumentPreviewModal {...output.previewState} title={String(displayId)} />}
        </>
    )
}

function F29SummaryTab({ declaration }: { declaration: F29Detail }) {
    const contextFields: DocumentField[] = [
        {
            label: "Período",
            value: declaration.period_display,
        },
        {
            label: "Estado",
            value: <StatusBadge status={declaration.is_registered ? "POSTED" : "DRAFT"} variant="badge" />,
        },
        {
            label: "Fecha de Registro",
            value: declaration.declaration_date ? format(toDate(declaration.declaration_date), "dd/MM/yyyy") : "—",
        },
        {
            label: "Asiento Contable",
            value: declaration.journal_entry_display || declaration.journal_entry || "—",
        },
        {
            label: "Declarado por",
            value: declaration.declared_by || "—",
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

function getF29Lifecycle(declaration: F29Detail): LifecycleStep[] {
    const steps: LifecycleStep[] = [
        { id: "origin", label: "Origen", icon: FileText, status: "success" },
    ]

    if (declaration.is_registered) {
        steps.push({ id: "registered", label: "Registrada", icon: FileText, status: "success" })
    } else {
        steps.push({ id: "registered", label: "Registrar", icon: FileText, status: "neutral" })
    }

    if (declaration.journal_entry) {
        steps.push({ id: "posted", label: "Asiento Generado", icon: FileText, status: "success" })
    } else if (declaration.is_registered && !declaration.no_movement) {
        steps.push({ id: "posted", label: "Generar Asiento", icon: FileText, status: "neutral" })
    } else {
        steps.push({ id: "posted", label: "Generar Asiento", icon: FileText, status: "not_applicable" })
    }

    return steps
}
