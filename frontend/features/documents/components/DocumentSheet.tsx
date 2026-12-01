"use client"

import { useEffect, useMemo, useState, type ReactNode } from "react"
import { FileText, Link2, type LucideIcon } from "lucide-react"
import { useGlobalModals } from "@/components/providers/GlobalModalProvider"
import {
    DocumentActionsMenu,
    DocumentDrawerShell,
    DocumentFieldGrid,
    DocumentLifecycle,
    StatusBadge,
    type DocumentActionItem,
    type DocumentField,
    type DocumentSheetTab,
    type LifecycleStep,
    Section,
} from "@/components/shared"
import { EntitySidebar } from "@/features/comments"
import { useDrawerIdentity } from "@/features/_shared"
import { useDocumentOutput } from "../hooks/useDocumentOutput"
import { useDocumentRelations } from "../hooks/useDocumentRelations"
import { relationsTotal } from "../utils/relationsTotal"
import type { DocumentDomain, DocumentLink } from "../types"
import { DocumentPreviewModal } from "./DocumentPreviewModal"
import { DocumentRelationsTab } from "./DocumentRelationsTab"

type AuditEntityType = Parameters<typeof EntitySidebar>[0]["entityType"]

export interface DocumentSheetSection {
    /** Sin título, la sección no lleva cabecera (p. ej. una fila de `MetricStrip` al inicio). */
    title?: string
    icon?: LucideIcon
    /** Acciones de la sección (p. ej. «Agregar»), a la derecha de su cabecera. */
    actions?: ReactNode
    content: ReactNode
}

export interface DocumentSheetProps {
    /** Label del registro (`app.model`): identidad, relaciones y "volver". */
    label: string
    open: boolean
    onOpenChange: (open: boolean) => void
    /** Documento cargado (null mientras carga). */
    document: { id: number; display_id?: string | null } | null
    isLoading?: boolean
    error?: unknown
    loadingLabel?: string
    /** Título explícito; por defecto, `display_id` del documento. */
    title?: string
    /** Estado del documento (StatusBadge en la cabecera) para fichas sin franja de ciclo. */
    status?: string | null
    /** Etiqueta del estado según el modelo (`status_display`); sin ella, la del mapa global. */
    statusLabel?: string | null
    /** Contexto en una fila (≤4 campos imprescindibles, alineados a la izquierda). */
    context: DocumentField[]
    /** Secciones propias del tipo bajo el contexto (líneas, partidas, detalle…). */
    sections?: DocumentSheetSection[]
    lifecycle?: LifecycleStep[]
    primaryAction?: DocumentActionItem | null
    actions?: DocumentActionItem[]
    /**
     * El documento tiene PDF en la salida documental (ADR-0169): el menú ofrece Vista previa ·
     * Descargar PDF · Imprimir con el `label` y el id de la ficha.
     */
    printable?: boolean
    /** @deprecated Impresión del navegador; usar `printable` (ADR-0169). */
    onPrint?: () => void
    /** Acciones por área del tab Relaciones / sobre cada relacionado. */
    sectionActions?: Partial<Record<DocumentDomain, DocumentActionItem[]>>
    rowActions?: (link: DocumentLink) => DocumentActionItem[]
    /** Tabs propios del tipo, después de Resumen y antes de Relaciones. */
    extraTabs?: DocumentSheetTab[]
    /** Tipo del historial de auditoría (EntitySidebar: comentarios + actividad); sin él no hay sidebar. */
    auditType?: AuditEntityType
    embedded?: boolean
    /** Tamaño inicial del drawer. Por defecto `formDrawerWidth("master", true)` (90%). Pasar "100%" para pantalla completa. */
    drawerSize?: string
    /** Pie fijo del drawer con las acciones principales del estado actual (p. ej. borradores editables). */
    footer?: ReactNode
}

/**
 * Ficha documental estándar (ADR-0083, component-document-sheet.md): cabecera con menú de
 * acciones (incluye imprimir), ciclo opcional, tabs Resumen (contexto en una fila + secciones
 * del tipo) · [propios] · Relaciones, y sidebar de actividad. Fija el número del documento en
 * la pila de `openEntity` ("Volver a …"). La usan las fichas simples (U5); OV/OC/facturas
 * usan su propia composición con el mismo shell.
 */
export function DocumentSheet({
    label, open, onOpenChange, document, isLoading, error, loadingLabel, title, status, statusLabel,
    context, sections = [], lifecycle, primaryAction, actions = [], printable = false, onPrint,
    sectionActions, rowActions, extraTabs = [], auditType, embedded = false, drawerSize, footer,
}: DocumentSheetProps) {
    const displayId = title ?? document?.display_id ?? undefined
    const identity = useDrawerIdentity(label, "view", document, displayId ? { overrideTitle: displayId } : undefined)
    const { data: relations } = useDocumentRelations(label, document?.id ?? null)
    const [tab, setTab] = useState("summary")
    const [domain, setDomain] = useState<DocumentDomain | null>(null)

    const { setEntityDisplay } = useGlobalModals()
    useEffect(() => {
        if (document?.id && displayId) setEntityDisplay(label, document.id, displayId)
    }, [label, document?.id, displayId, setEntityDisplay])

    const tabs: DocumentSheetTab[] = document ? [
        {
            value: "summary", label: "Resumen", icon: FileText,
            content: (
                <div className="space-y-8">
                    {context.length > 0 && <section aria-label="Contexto"><DocumentFieldGrid fields={context} /></section>}
                    {sections.map((section, index) => (
                        <section key={section.title ?? index} className="space-y-4" aria-label={section.title}>
                            {section.title && <Section.Header spaced title={section.title} icon={section.icon} actions={section.actions} />}
                            {section.content}
                        </section>
                    ))}
                </div>
            ),
        },
        ...extraTabs,
        {
            value: "relations", label: "Relaciones", icon: Link2, badge: relationsTotal(relations),
            content: (
                <DocumentRelationsTab
                    label={label}
                    id={document.id}
                    sectionActions={sectionActions}
                    rowActions={rowActions}
                    domain={domain}
                    onDomainChange={setDomain}
                />
            ),
        },
    ] : []

    const documentId = document?.id
    const outputRef = useMemo(() => (printable && documentId ? { label, id: documentId } : null), [printable, documentId, label])
    const output = useDocumentOutput(outputRef)
    const outputActions = outputRef ? { onPreview: output.preview, onDownload: output.download, onPrint: output.print } : undefined

    const hasMenu = !!primaryAction || actions.length > 0 || !!outputActions || !!onPrint

    return (
        <>
        <DocumentDrawerShell
            open={open}
            onOpenChange={onOpenChange}
            embedded={embedded}
            title={identity.title}
            subtitle={identity.subtitle}
            icon={identity.icon}
            headerActions={document ? (
                <>
                    {status && <StatusBadge status={status} label={statusLabel ?? undefined} variant="badge" />}
                    {hasMenu && <DocumentActionsMenu primary={primaryAction} actions={actions} output={outputActions} onPrint={outputActions ? undefined : onPrint} />}
                </>
            ) : undefined}
            isLoading={isLoading || (!document && !error)}
            error={error}
            loadingLabel={loadingLabel}
            lifecycle={lifecycle && lifecycle.length > 0 ? (
                <DocumentLifecycle
                    steps={lifecycle}
                    onStepClick={(stepId) => { setDomain(stepId as DocumentDomain); setTab("relations") }}
                    activeStepId={tab === "relations" ? domain : null}
                />
            ) : undefined}
            tabs={tabs}
            tab={tab}
            onTabChange={setTab}
            sidebar={document && auditType && !embedded ? <EntitySidebar entityType={auditType} entityId={document.id} /> : undefined}
            drawerSize={drawerSize}
            footer={document ? footer : undefined}
        />
        {outputRef && <DocumentPreviewModal {...output.previewState} title={displayId ?? ""} />}
        </>
    )
}

/** Celdas DataCell se centran por defecto; en el contexto de la ficha van a la izquierda. */
export const SHEET_LEFT = "w-auto justify-start text-left"
