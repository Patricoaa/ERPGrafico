"use client"

import { useState, useEffect, useMemo } from "react"
import type { JournalEntryInitialData } from "@/types/forms"
import { FileText, Link2, Plus } from "lucide-react"
import { format } from "date-fns"
import { toDate } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
    useDrawerIdentity,
    type DrawerMode,
} from "@/features/_shared"
import { Chip, IconButton, StatusBadge, DocumentDrawerShell, DocumentActionsMenu, DocumentFieldGrid, type DocumentActionItem, type DocumentField, type DocumentSheetTab, Section, FormStack } from "@/components/shared"
import { EntitySidebar } from "@/features/comments"
import { DocumentPreviewModal, DocumentRefLink, useDocumentOutput } from "@/features/documents"
import { useGlobalModals } from "@/components/providers/GlobalModalProvider"
import {
    DocumentRelationsTab,
    resolveRegistryActions,
    useDocumentRelations,
    useInvalidateDocuments,
    type DocumentDomain,
    type DocumentLink,
    type ResolvedDocumentAction,
} from "@/features/documents"
import {
    useJournalEntry,
    usePostJournalEntry,
    useReverseJournalEntry,
    useDeleteJournalEntry,
    type JournalEntry,
} from "@/features/accounting/hooks/useJournalEntries"
import { Collection, useEntityCollection } from "@/components/entity-view"
import { journalEntryLineEntity, journalEntryLineSheetViews } from "../entity-view/journalEntryLine.entity"
import { journalEntryActions } from "@/features/accounting/journalEntryActions"
import { JournalEntryFormDrawer } from "./JournalEntryFormDrawer"

const LABEL = "accounting.journalentry"
const AUDIT_TYPE = "journal_entry"

// ---------------------------------------------------------------------------
// Public interface
// ---------------------------------------------------------------------------

export interface JournalEntryDrawerProps {
    auditSidebar?: React.ReactNode
    accounts?: Record<string, unknown>[]
    onSuccess?: () => void
    initialData?: JournalEntryInitialData
    triggerText?: string
    triggerVariant?: "default" | "circular"
    open?: boolean
    onOpenChange?: (open: boolean) => void
    onLoadingChange?: (loading: boolean) => void
    mode?: DrawerMode
    journalEntryId?: number
    side?: "left" | "right"
}

// ---------------------------------------------------------------------------
// Internal: view mode (was JournalEntrySheet)
// ---------------------------------------------------------------------------

interface ViewContentProps {
    id: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
    onActionSuccess?: () => void
    embedded?: boolean
    side?: "left" | "right"
}

function JournalEntryViewContent({
    id,
    open,
    onOpenChange,
    onActionSuccess,
    embedded = false,
    side = "left",
}: ViewContentProps) {
    const { data: journalEntry, isLoading: loading, isError, refetch: fetchEntryDetails } = useJournalEntry(id ?? undefined)
    const { data: relations } = useDocumentRelations(LABEL, id)
    const invalidateDocuments = useInvalidateDocuments()

    const [tab, setTab] = useState("summary")
    const [domain, setDomain] = useState<DocumentDomain | null>(null)

    const handleSuccess = () => {
        void fetchEntryDetails()
        void invalidateDocuments()
        onActionSuccess?.()
    }

    const { postEntry } = usePostJournalEntry({ onSuccess: handleSuccess })
    const { reverseEntry } = useReverseJournalEntry({ onSuccess: handleSuccess })
    const { deleteEntry } = useDeleteJournalEntry({ onSuccess: handleSuccess })

    // PDF desde la salida documental (ADR-0169)
    const outputId = journalEntry?.id
    const outputRef = useMemo(() => (outputId ? { label: LABEL, id: outputId } : null), [outputId])
    const output = useDocumentOutput(outputRef)
    const displayId = journalEntry?.display_id ?? journalEntry?.number
    const identity = useDrawerIdentity(LABEL, "view", journalEntry, {
        overrideTitle: displayId ?? "Asiento Contable",
    })

    const { setEntityDisplay } = useGlobalModals()
    useEffect(() => {
        if (journalEntry?.id && displayId) setEntityDisplay(LABEL, journalEntry.id, String(displayId))
    }, [journalEntry?.id, displayId, setEntityDisplay])

    const resolved = resolveRegistryActions(journalEntryActions, journalEntry, [], (actionId) => {
        if (actionId === "post-entry") return journalEntry?.status !== "DRAFT"
        if (actionId === "reverse-entry") return journalEntry?.status !== "POSTED"
        if (actionId === "delete-entry") return journalEntry?.status !== "DRAFT"
        return false
    })

    const toItem = ({ action, disabled, disabledReason }: ResolvedDocumentAction<JournalEntry>): DocumentActionItem => ({
        id: action.id,
        label: action.label,
        icon: action.icon,
        disabled,
        disabledReason,
        onClick: () => {
            if (!journalEntry) return
            if (action.id === "post-entry") postEntry(journalEntry.id)
            else if (action.id === "reverse-entry") reverseEntry(journalEntry.id)
            else if (action.id === "delete-entry") deleteEntry(journalEntry.id)
        },
    })

    const primary = resolved.find((r) => r.action.id === "post-entry" && !r.disabled) ?? null
    const secondary = resolved.filter((r) => r.action.id !== "post-entry" && r.action.id !== "delete-entry")
    const destructive = resolved.find((r) => r.action.id === "delete-entry") ?? null


    const tabs: DocumentSheetTab[] = journalEntry
        ? [
              {
                  value: "summary",
                  label: "Resumen",
                  icon: FileText,
                  content: <JournalEntrySummaryTab entry={journalEntry} />,
              },
              {
                  value: "relations",
                  label: "Relaciones",
                  icon: Link2,
                  badge: relations?.relations.length,
                  content: (
                      <DocumentRelationsTab
                          label={LABEL}
                          id={journalEntry.id}
                          sectionActions={getSectionActions(resolved, journalEntry.id, postEntry)}
                          rowActions={getRowActions()}
                          domain={domain}
                          onDomainChange={setDomain}
                      />
                  ),
              },
          ]
        : []

    return (
        <>

            <DocumentDrawerShell
                open={open}
                onOpenChange={onOpenChange}
                embedded={embedded}
                side={side}
                title={identity.title}
                subtitle={identity.subtitle}
                icon={identity.icon}
                headerActions={
                    journalEntry && (
                        <DocumentActionsMenu
                            primary={primary ? toItem(primary) : null}
                            actions={[...secondary.map(toItem), ...(destructive ? [toItem(destructive)] : [])]}
                            output={{ onPreview: output.preview, onDownload: output.download, onPrint: output.print }}
                        />
                    )
                }
                isLoading={loading || (!journalEntry && !isError)}
                error={isError ? new Error("No se pudo cargar el asiento") : undefined}
                loadingLabel="Cargando asiento contable"
                tabs={tabs}
                tab={tab}
                onTabChange={setTab}
                sidebar={journalEntry && !embedded ? <EntitySidebar entityType={AUDIT_TYPE} entityId={journalEntry.id} /> : undefined}
            />
            {outputRef && <DocumentPreviewModal {...output.previewState} title={String(displayId ?? "")} />}
        </>
    )
}

function JournalEntrySummaryTab({ entry }: { entry: JournalEntry }) {
    const lines = entry.items ?? []

    const contextFields: DocumentField[] = [
        {
            label: "Estado",
            value: <StatusBadge status={entry.status} size="sm" variant="badge" />,
        },
        {
            label: "Tipo",
            value: (
                <Chip size="xs" intent={entry.is_manual ? "neutral" : entry.reversal_of ? "warning" : "info"}>
                    {entry.is_manual ? "Manual" : entry.reversal_of ? "Reversión" : "Automático"}
                </Chip>
            ),
        },
        {
            label: "Fecha",
            value: entry.date ? format(toDate(entry.date), "dd/MM/yyyy") : "—",
        },
        {
            label: "Glosa",
            value: entry.description || "—",
        },
        ...(entry.reversal_of
            ? [
                  {
                      label: "Reversión de",
                      value: (
                          <DocumentRefLink label="accounting.journalentry" id={entry.reversal_of.id} display={entry.reversal_of.display_id} />
                      ),
                  },
              ]
            : []),
    ]

    const collection = useEntityCollection(journalEntryLineEntity, { rows: lines }, { pagination: { mode: "none" } })

    return (
        <FormStack level="sections">
            <section aria-label="Contexto">
                <DocumentFieldGrid fields={contextFields} className="w-auto justify-start text-left" />
            </section>

            <section className="space-y-4">
                <Section.Header spaced title="Líneas del Asiento" icon={FileText} />
                <Collection.Root collection={collection}>
                    <Collection.View
                        table={journalEntryLineSheetViews.table}
                        emptyTitle="Sin líneas"
                        emptyDescription="El asiento no tiene líneas."
                    />
                </Collection.Root>
            </section>
        </FormStack>
    )
}

function getSectionActions(
    resolved: ResolvedDocumentAction<JournalEntry>[],
    entryId: number,
    postEntry: (id: number) => Promise<void>,
): Partial<Record<DocumentDomain, DocumentActionItem[]>> {
    const result: Partial<Record<DocumentDomain, DocumentActionItem[]>> = {}
    for (const r of resolved) {
        const domain = r.category as DocumentDomain
        if (domain) {
            ;(result[domain] ??= []).push({
                id: r.action.id,
                label: r.action.label,
                icon: r.action.icon,
                disabled: r.disabled,
                disabledReason: r.disabledReason,
                onClick: () => {
                    if (r.action.id === "post-entry") postEntry(entryId)
                },
            })
        }
    }
    return result
}

function getRowActions(): (link: DocumentLink) => DocumentActionItem[] {
    return () => []
}

// ---------------------------------------------------------------------------
// Exported: unified drawer
// ---------------------------------------------------------------------------

export function JournalEntryDrawer({
    onSuccess,
    initialData,
    triggerText = "Nuevo Asiento",
    triggerVariant = "default",
    open: openProp,
    onOpenChange,
    onLoadingChange,
    mode: modeProp,
    journalEntryId,
    side = "left",
}: JournalEntryDrawerProps) {
    const [openState, setOpenState] = useState(false)
    const open = openProp !== undefined ? openProp : openState
    const setOpen = onOpenChange ?? setOpenState

    const entityId = (journalEntryId ?? initialData?.id) ?? null

    // The detail also carries `edit_lock` (list rows do not), so it is fetched even with `initialData`.
    const { data: fetchedEntry, isLoading: isFetching } = useJournalEntry(entityId ?? undefined)

    useEffect(() => {
        if (onLoadingChange) onLoadingChange(isFetching)
    }, [isFetching, onLoadingChange])

    const effectiveInitialData = initialData ?? (fetchedEntry as JournalEntryInitialData | undefined)
    const mode: DrawerMode = modeProp ?? (effectiveInitialData ? 'edit' : 'create')
    const showTrigger = openProp === undefined && mode !== 'view' && (!effectiveInitialData || triggerVariant === "circular")

    return (
        <>
            {showTrigger && (
                <div onClick={() => setOpenState(true)}>
                    {triggerVariant === "circular" ? (
                        <IconButton circular title="Nuevo Asiento" className="h-control-sm w-8 bg-primary text-primary-foreground hover:bg-primary/90">
                            <Plus className="h-4 w-4" />
                        </IconButton>
                    ) : (
                        <Button variant="default">
                            {triggerText}
                        </Button>
                    )}
                </div>
            )}

            {mode === 'view' ? (
                <JournalEntryViewContent
                    id={entityId}
                    open={open}
                    onOpenChange={setOpen}
                    onActionSuccess={onSuccess}
                    side={side}
                />
            ) : (
                <JournalEntryFormDrawer
                    open={open}
                    onOpenChange={setOpen}
                    initialData={effectiveInitialData}
                    record={fetchedEntry}
                    recordPending={!!entityId && isFetching}
                    mode={mode}
                    entityId={entityId ?? undefined}
                    onSuccess={onSuccess}
                    onLoadingChange={onLoadingChange}
                />
            )}
        </>
    )
}
