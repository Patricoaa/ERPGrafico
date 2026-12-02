"use client"

import { showApiError } from "@/lib/errors"
import { useState, useEffect, useId, useMemo, useRef } from "react"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { useForm, type Control, type FieldValues } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import type { JournalEntryInitialData } from "@/types/forms"
import * as z from "zod"
import { FileText, Link2, Plus, Pencil, type LucideIcon } from "lucide-react"
import { format } from "date-fns"
import Link from "next/link"
import { toDate } from "@/lib/utils"
import { Form, FormField, FormMessage } from "@/components/ui/form"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { accountingApi } from "@/features/accounting/api/accountingApi"
import { useAccounts } from "@/features/accounting/hooks/useAccounts"
import { useServerDate } from "@/hooks/useServerDate"
import {
    EntityDrawer,
    useDrawerIdentity,
    type DrawerMode,
} from "@/features/_shared"
import {
    Chip,
    LabeledInput,
    IconButton,
    PeriodValidationDateInput,
    DrawerLayout,
    AccountingLinesTable,
    SkeletonShell,
    StatusBadge,
    DocumentDrawerShell,
    DocumentActionsMenu,
    DocumentFieldGrid,
    type DocumentActionItem,
    type DocumentField,
    type DocumentSheetTab,
    Section,
} from "@/components/shared"
import { EntitySidebar } from "@/features/comments"
import { DocumentPreviewModal, DocumentRefLink, DocumentRelationsButton, useDocumentOutput, type DocumentRef } from "@/features/documents"
import { useGlobalModals, useGlobalModalActions } from "@/components/providers/GlobalModalProvider"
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
import { journalEntryLineEntity, journalEntryLineSheetViews } from "@/features/accounting"
import { journalEntryActions } from "@/features/accounting/journalEntryActions"

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------

const journalItemSchema = z.object({
    id: z.number().optional(),
    account: z.string().min(1, "Cuenta requerida"),
    partner: z.string().optional(),
    label: z.string().optional(),
    debit: z.number().min(0),
    credit: z.number().min(0),
})

const journalEntrySchema = z
    .object({
        date: z.date(),
        description: z.string().min(3, "La descripción debe tener al menos 3 caracteres"),
        items: z.array(journalItemSchema).min(2, "El asiento debe tener al menos 2 líneas"),
    })
    .refine(
        (data) => {
            const totalDebit = data.items.reduce((sum, item) => sum + (item.debit || 0), 0)
            const totalCredit = data.items.reduce((sum, item) => sum + (item.credit || 0), 0)
            return Math.abs(totalDebit - totalCredit) < 0.01
        },
        { message: "El asiento no está cuadrado (Debe != Haber)", path: ["items"] },
    )

type JournalEntryFormValues = z.infer<typeof journalEntrySchema>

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
    inline?: boolean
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

    const { postEntry, isPostingEntry } = usePostJournalEntry({ onSuccess: handleSuccess })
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
            if (action.id === "post-entry") postEntry(journalEntry!.id)
            else if (action.id === "reverse-entry") reverseEntry(journalEntry!.id)
            else if (action.id === "delete-entry") deleteEntry(journalEntry!.id)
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
        <div className="space-y-8">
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
        </div>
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
// Internal: form mode (was JournalEntryFormDrawer)
// ---------------------------------------------------------------------------

interface FormContentProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    /** Data the form is initialised with (list row or detail). */
    initialData?: JournalEntryInitialData
    /** The record's detail (carries `edit_lock`); absent while it loads or on create. */
    record?: JournalEntry | null
    recordPending?: boolean
    mode: DrawerMode
    entityId?: number
    onSuccess?: () => void
    inline?: boolean
    onLoadingChange?: (loading: boolean) => void
}

/**
 * Manual journal entry: a draft is created/edited in the entity frame (master archetype). A posted entry
 * is immutable (edit_lock, ADR-0091): the frame disables the workspace and hides the footer.
 */
function JournalEntryFormContent({
    open,
    onOpenChange,
    initialData,
    record,
    recordPending = false,
    mode,
    entityId,
    onSuccess,
    inline = false,
    onLoadingChange,
}: FormContentProps) {
    const formId = useId()
    const [loading, setLoading] = useState(false)
    const [isPeriodValid, setIsPeriodValid] = useState(true)
    const isMounted = useRef(true)

    useEffect(() => {
        isMounted.current = true
        return () => { isMounted.current = false }
    }, [])

    useEffect(() => {
        if (onLoadingChange) onLoadingChange(loading)
    }, [loading, onLoadingChange])

    const { isLoading: isAccountsLoading } = useAccounts({ filters: { is_leaf: true } })
    const { serverDate, isLoading: isServerDateLoading } = useServerDate()
    const isFetchingInitialData = open && (isAccountsLoading || isServerDateLoading)

    const { setEntityDisplay } = useGlobalModalActions()

    useEffect(() => {
        if (entityId) setEntityDisplay(LABEL, Number(entityId), `#${entityId}`)
    }, [entityId, setEntityDisplay])

    const form = useForm<JournalEntryFormValues>({
        resolver: zodResolver(journalEntrySchema),
        defaultValues: initialData
            ? {
                  ...initialData,
                  date: toDate(initialData.date),
                  items: initialData.items.map((item) => ({
                      ...item,
                      account: item.account.toString(),
                      debit: parseFloat(item.debit as unknown as string),
                      credit: parseFloat(item.credit as unknown as string),
                  })),
              }
            : {
                  date: serverDate || new Date(),
                  description: "",
                  items: [
                      { account: "", label: "", debit: 0, credit: 0 },
                      { account: "", label: "", debit: 0, credit: 0 },
                  ],
              },
    })

    useInitializeDrawerForm({
        form,
        open,
        initialData,
        defaultValues: () => ({
            date: serverDate || new Date(),
            description: "",
            items: [
                { account: "", label: "", debit: 0, credit: 0 },
                { account: "", label: "", debit: 0, credit: 0 },
            ],
        }),
        mapData: (data) => ({
            date: toDate(data.date),
            description: data.description,
            items: data.items.map((item) => ({
                account: item.account?.toString() ?? "",
                partner: item.partner?.toString() ?? "",
                label: item.label ?? "",
                debit: Number(item.debit ?? 0),
                credit: Number(item.credit ?? 0),
            })),
        }),
    })

    async function onSubmit(data: JournalEntryFormValues) {
        setLoading(true)
        try {
            if (!isPeriodValid) {
                toast.error("No se puede registrar el asiento: El periodo contable está cerrado.")
                setLoading(false)
                return
            }

            const payload: Record<string, unknown> = {
                ...data,
                items: data.items.map((i) => ({ ...i, partner: i.partner || null })),
                date: format(data.date, "yyyy-MM-dd"),
                is_manual: true,
            }

            if (initialData?.id) {
                await accountingApi.updateEntry(initialData.id, payload)
                toast.success("Asiento actualizado correctamente")
            } else {
                await accountingApi.createEntry(payload as Record<string, unknown>)
                toast.success("Asiento creado correctamente")
            }

            onOpenChange(false)
            onSuccess?.()
        } catch (error: unknown) {
            showApiError(error, "Error al guardar el asiento")
        } finally {
            setLoading(false)
        }
    }

    const description = form.watch("description")

    const renderFields = (readOnly: boolean) => (
        <Form {...form}>
            <form id={formId} onSubmit={form.handleSubmit(onSubmit)}>
                <fieldset disabled={readOnly} className="contents">
                    <div className="space-y-6 p-6">
                        <div className="grid grid-cols-12 gap-4">
                            <div className="col-span-4">
                                <FormField
                                    control={form.control}
                                    name="date"
                                    render={({ field }) => (
                                        <PeriodValidationDateInput
                                            date={field.value}
                                            onDateChange={field.onChange}
                                            validationType="accounting"
                                            onValidityChange={setIsPeriodValid}
                                            label="Fecha"
                                            required
                                            disabled={readOnly}
                                        />
                                    )}
                                />
                            </div>
                            <div className="col-span-8">
                                <FormField
                                    control={form.control}
                                    name="description"
                                    render={({ field, fieldState }) => (
                                        <LabeledInput
                                            label="Glosa"
                                            required
                                            placeholder="Venta de mercadería..."
                                            error={fieldState.error?.message}
                                            {...field}
                                        />
                                    )}
                                />
                            </div>
                        </div>

                        <section className="space-y-4">
                            <Section.Header spaced title="Líneas del Asiento" />

                            <AccountingLinesTable
                                control={form.control as unknown as Control<FieldValues>}
                                name="items"
                                disabled={readOnly}
                            />
                        </section>

                        <FormMessage className="text-right" />
                        {form.formState.errors.items?.root && (
                            <div className="text-destructive text-sm text-right font-medium">
                                {form.formState.errors.items.root.message}
                            </div>
                        )}
                    </div>
                </fieldset>
            </form>
        </Form>
    )

    if (inline) {
        return (
            <SkeletonShell isLoading={isFetchingInitialData} ariaLabel="Cargando asiento contable" className="flex-1 flex flex-col">
                <DrawerLayout
                    noPadding
                    rightRailCollapsible
                    rightRailStorageKey="erpgrafico.drawer.sidebar.journal_entry"
                    rightRail={entityId ? <EntitySidebar entityType={AUDIT_TYPE} entityId={entityId} /> : undefined}
                >
                    {renderFields(false)}
                </DrawerLayout>
            </SkeletonShell>
        )
    }

    return (
        <EntityDrawer
            archetype="master"
            label={LABEL}
            record={record ?? (entityId ? { id: entityId } : null)}
            recordPending={recordPending}
            open={open}
            onOpenChange={onOpenChange}
            isLoading={isFetchingInitialData}
            auditType={AUDIT_TYPE}
            identityOptions={{ overrideSubtitle: description || "Registro manual de movimiento" }}
            form={{
                id: formId,
                pending: loading,
                submitLabel: mode === "create" ? "Crear Asiento" : "Actualizar Asiento",
            }}
        >
            {(ctx) => renderFields(ctx.readOnly)}
        </EntityDrawer>
    )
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
    inline = false,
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
    const isView = mode === 'view'

    const showTrigger = openProp === undefined && !isView && (!effectiveInitialData || triggerVariant === "circular")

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

            {isView ? (
                <JournalEntryViewContent
                    id={entityId}
                    open={open}
                    onOpenChange={setOpen}
                    onActionSuccess={onSuccess}
                    side={side}
                />
            ) : (
                <JournalEntryFormContent
                    open={open}
                    onOpenChange={setOpen}
                    initialData={effectiveInitialData}
                    record={fetchedEntry}
                    recordPending={!!entityId && isFetching}
                    mode={mode}
                    entityId={entityId ?? undefined}
                    onSuccess={onSuccess}
                    inline={inline}
                    onLoadingChange={onLoadingChange}
                />
            )}
        </>
    )
}
