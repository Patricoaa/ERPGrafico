"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { DndContext, type DragEndEvent, PointerSensor, useSensor, useSensors } from "@dnd-kit/core"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { Ban, Brain, Calculator, Plus, RotateCcw, Sparkles, X } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { ActionConfirmModal, BaseModal, Banner, CancelButton, Chip, DrawerScope, type DrawerScopeValue, FormFooter, FormStack, LabeledInput, LabeledSelect, PeriodValidationDateInput, StaleDataBanner, SubmitButton } from "@/components/shared"
import { Collection, useCollectionQuery, useEntityCollection } from "@/components/entity-view"
import { LazyDrawer } from "@/features/_shared"
import { MovementWizard, type MovementData } from "@/features/treasury"
import { useServerDate } from "@/hooks/useServerDate"
import { formatCurrency } from "@/lib/money"
import { isZeroTolerance, safeDifference, safeParseFloat, safeSum } from "@/lib/math"
import { parseDateOnly } from "@/lib/utils"

import { reconciledMatchEntity, reconciledMatchViews, type ReconciledRow } from "../entity-view/reconciledMatch.entity"
import { workbenchItemEntity, workbenchItemViews, workbenchLineEntity, workbenchLineViews, type WorkbenchItemRow, type WorkbenchLineRow } from "../entity-view/reconciliationWorkbench.entity"
import {
    useLineSuggestionsQuery,
    usePaymentSuggestionsQuery,
    useReconciledLinesQuery,
    useStatementQuery,
    useUnreconciledLinesQuery,
    useUnreconciledPaymentsQuery,
} from "../hooks/useReconciliationQueries"
import {
    useBulkExcludeMutation,
    useBulkRestoreMutation,
    useConfirmMatchMutation,
    useCreateMovementMutation,
    useExcludeMutation,
    useGroupMatchMutation,
    useRefreshReconciliation,
    useRestoreMutation,
    useUnmatchMutation,
} from "../hooks/useReconciliationMutations"
import { buildReconciledGroups } from "../lib/reconciledGroups"
import { buildReconciledRows } from "../lib/reconciledRows"
import type { BankStatementLine, PaymentSuggestion, QueryPaginationParams, ReconciliationSystemItem } from "../types"
import { AutoMatchProgressModal } from "./AutoMatchProgressModal"
import { ExclusionModal } from "./ExclusionModal"
import { reconciledActions } from "./reconciledActions"
import { ReconciliationIntelligencePanel } from "./ReconciliationIntelligencePanel"
import { SplitAllocationModal } from "./SplitAllocationModal"
import { statementLineActions, type StatementLineActionsCtx } from "./statementLineActions"
import { systemItemActions, type SystemItemActionsCtx } from "./systemItemActions"

/** Tool of the workbench header that the panel renders. */
export type WorkbenchTool = "automatch" | "intelligence"

interface ReconciliationPanelProps {
    statementId: number
    treasuryAccountId: number
    tool: WorkbenchTool | null
    onToolClose: () => void
    /** Footer while nothing is selected (what is left and the statement confirmation). */
    idleFooter: React.ReactNode
}

/** A suggested terminal batch: it is not one of the listed movements, so it is selected apart. */
interface SelectedBatch {
    id: number
    name: string
    amount: string
}

const UNDO_MS = 8000
const PAGE_SIZE = 50
/** The workbench is a modal: a record opened from it must cover it, not the page behind. */
const OVER_MODAL: DrawerScopeValue = { boundary: "screen" }

const lineAmount = (line: BankStatementLine) => Math.abs(safeDifference(safeParseFloat(line.credit), safeParseFloat(line.debit)))

/** Matching diffs are posted on the line's date, read as a calendar date. */
function accountingDateOf(line: BankStatementLine): Date {
    const date = parseDateOnly(line.transaction_date)
    return new Date(date.getTime() + date.getTimezoneOffset() * 60000)
}

export function ReconciliationPanel({ statementId, treasuryAccountId, tool, onToolClose, idleFooter }: ReconciliationPanelProps) {
    const { serverDate } = useServerDate()
    const [view, setView] = useState("unreconciled")
    const [selectedLines, setSelectedLines] = useState<BankStatementLine[]>([])
    const [selectedPayments, setSelectedPayments] = useState<ReconciliationSystemItem[]>([])
    const [selectedBatch, setSelectedBatch] = useState<SelectedBatch | null>(null)
    const [bankParams, setBankParams] = useState<QueryPaginationParams>({ page: 1, pageSize: PAGE_SIZE })
    const [systemParams, setSystemParams] = useState<QueryPaginationParams>({ page: 1, pageSize: PAGE_SIZE })

    // Search, type and date range for both lists and the reconciled view, with its own URL keys (`rec_…`).
    const query = useCollectionQuery(workbenchLineEntity, { urlPrefix: "rec_" })
    const { search } = query

    useEffect(() => {
        const f = search.filters
        requestAnimationFrame(() => {
            const next = { page: 1, search: f.search || "", type: f.type || "", date_from: f.date_from || "", date_to: f.date_to || "" }
            setBankParams((prev) => ({ ...prev, ...next }))
            setSystemParams((prev) => ({ ...prev, ...next }))
        })
    }, [search.filters])

    const [detail, setDetail] = useState<{ id: number; type: string } | null>(null)

    const { data: statement, isError: isErrorStmt } = useStatementQuery(statementId)
    const { data: bankData, isLoading: loadingLines, isError: isErrorBank } = useUnreconciledLinesQuery(statementId, bankParams)
    const { data: systemData, isLoading: loadingPayments, isError: isErrorSystem } = useUnreconciledPaymentsQuery(treasuryAccountId, systemParams)
    const reconciledParams: QueryPaginationParams = {
        page: 1,
        pageSize: 200,
        search: search.filters.search || "",
        date_from: search.filters.date_from || "",
        date_to: search.filters.date_to || "",
    }
    const { data: reconciledData, isLoading: loadingReconciled, isError: isErrorReconciled } = useReconciledLinesQuery(statementId, reconciledParams)

    const reconciledRows = useMemo(() => buildReconciledRows(buildReconciledGroups(reconciledData?.results ?? [])), [reconciledData])
    const reconciledCount = reconciledData?.count ?? 0
    const reconciledTruncated = reconciledCount > (reconciledData?.results?.length ?? 0)
    const unreconciledLines = useMemo<BankStatementLine[]>(() => bankData?.results || [], [bankData])
    const unreconciledPayments = useMemo<ReconciliationSystemItem[]>(() => systemData?.results || [], [systemData])

    const oneLine = selectedLines.length === 1 ? selectedLines[0] : null
    const onePayment = selectedPayments.length === 1 ? selectedPayments[0] : null
    const { data: suggestions = [] } = useLineSuggestionsQuery(oneLine?.id ?? 0, !!oneLine)
    const { data: lineSuggestions = [] } = usePaymentSuggestionsQuery(onePayment?.id ?? 0, !!onePayment)

    const { groupMatch, isGroupMatching } = useGroupMatchMutation(statementId, treasuryAccountId)
    const { exclude } = useExcludeMutation(statementId)
    const { bulkExclude } = useBulkExcludeMutation(statementId)
    const { restore } = useRestoreMutation(statementId)
    const { unmatch, isUnmatching } = useUnmatchMutation(statementId, treasuryAccountId)
    const { confirmMatch, isConfirmingMatch } = useConfirmMatchMutation()
    const refreshReconciliation = useRefreshReconciliation()
    const { mutateAsync: bulkRestore, isPending: restoringLines } = useBulkRestoreMutation(statementId)
    const { createMovement } = useCreateMovementMutation(treasuryAccountId)

    const [unmatchLineId, setUnmatchLineId] = useState<number | null>(null)
    const [exclusion, setExclusion] = useState<{ lineIds: number[] } | null>(null)
    const [splitPayment, setSplitPayment] = useState<ReconciliationSystemItem | null>(null)
    const [isCreateMovementOpen, setIsCreateMovementOpen] = useState(false)
    const [confidenceThreshold, setConfidenceThreshold] = useState(90)
    const [autoMatchProgressOpen, setAutoMatchProgressOpen] = useState(false)
    const [diffDialog, setDiffDialog] = useState<{ amount: number; accountingDate: Date } | null>(null)
    const [diffDateValid, setDiffDateValid] = useState(true)
    const [diffType, setDiffType] = useState("COMMISSION")
    const [diffNotes, setDiffNotes] = useState("")

    /** Last match without difference, offered to be reverted. */
    const [undoLineId, setUndoLineId] = useState<number | null>(null)
    useEffect(() => {
        if (undoLineId === null) return
        const timer = setTimeout(() => setUndoLineId(null), UNDO_MS)
        return () => clearTimeout(timer)
    }, [undoLineId])

    const clearSelection = useCallback(() => {
        setSelectedLines([])
        setSelectedPayments([])
        setSelectedBatch(null)
    }, [])

    // ─── Totals ───────────────────────────────────────────────────────────────

    const lineTotal = safeSum(selectedLines.map(lineAmount))
    const paymentTotal = safeSum([...selectedPayments, ...(selectedBatch ? [selectedBatch] : [])].map((p) => Math.abs(safeParseFloat(p.amount))))
    const difference = safeDifference(lineTotal, paymentTotal)
    const paymentCount = selectedPayments.length + (selectedBatch ? 1 : 0)
    const excludedSelected = selectedLines.filter((line) => line.reconciliation_status === "EXCLUDED")
    const hasSelection = selectedLines.length > 0 || paymentCount > 0
    const canMatch = selectedLines.length > 0 && paymentCount > 0

    // ─── Actions ──────────────────────────────────────────────────────────────

    const handleMatch = async (force = false) => {
        if (!canMatch) return

        if (!force && Math.abs(difference) > 1) {
            const line = selectedLines[0]
            setDiffDialog({ amount: difference, accountingDate: line ? accountingDateOf(line) : serverDate ?? new Date() })
            setDiffType(difference < 0 ? "COMMISSION" : "ROUNDING")
            return
        }

        const lineId = selectedLines[0].id
        const payload = {
            line_ids: selectedLines.map((l) => l.id),
            payment_ids: selectedPayments.map((p) => p.id),
            ...(selectedBatch ? { batch_ids: [selectedBatch.id] } : {}),
            ...(force ? { difference_reason: diffType, notes: diffNotes } : {}),
        }
        const confirmPayload = force
            ? {
                difference_type: diffType,
                notes: diffNotes,
                ...(diffDialog ? { accounting_date: format(diffDialog.accountingDate, "yyyy-MM-dd") } : {}),
            }
            : {}

        try {
            await groupMatch({ payload, confirmPayload, lineId })
            clearSelection()
            setDiffDialog(null)
            setDiffNotes("")
            // An adjustment posts an entry: only a match without it can be undone from here.
            if (force) toast.success("Conciliado con ajuste")
            else setUndoLineId(lineId)
        } catch {
            // Handled in the mutation.
        }
    }

    const revert = async (lineId: number) => {
        setUndoLineId(null)
        try {
            await unmatch(lineId)
        } catch {
            // Handled in the mutation.
        }
    }

    const restoreExcluded = async () => {
        const ids = excludedSelected.map((line) => line.id)
        if (ids.length === 0) return
        try {
            await bulkRestore(ids)
            setSelectedLines((prev) => prev.filter((line) => !ids.includes(line.id)))
        } catch {
            // Handled in the mutation.
        }
    }

    const handleCreateMovement = async (data: MovementData) => {
        await createMovement({
            movement_type: data.impact === "TRANSFER" ? "TRANSFER" : data.impact === "IN" ? "INBOUND" : "OUTBOUND",
            amount: data.amount,
            from_account: data.fromAccountId || null,
            to_account: data.toAccountId || null,
            contact: data.contactId || null,
            notes: data.notes,
            justify_reason: data.moveType !== "TRANSFER" ? data.moveType : null,
            payment_method: "CASH", // Legacy
        })
        setIsCreateMovementOpen(false)
    }

    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }))

    // A movement dropped on a line selects both; the footer shows the difference before matching.
    const handleDragEnd = ({ active, over }: DragEndEvent) => {
        if (!over || active.data.current?.type !== "payment" || over.data.current?.type !== "line") return
        const payment = unreconciledPayments.find((p) => p.id === Number(active.data.current?.id))
        const line = unreconciledLines.find((l) => l.id === Number(over.data.current?.id))
        if (!payment || !line) return
        setSelectedLines([line])
        setSelectedPayments([payment])
        setSelectedBatch(null)
    }

    // ─── Suggestion for the selected line ─────────────────────────────────────

    const showsSuggestion = !!oneLine && oneLine.reconciliation_status !== "EXCLUDED" && paymentCount === 0 && suggestions.length > 0
    const suggestion: PaymentSuggestion | undefined = showsSuggestion ? suggestions[0] : undefined
    const suggestedPayment = suggestion && !suggestion.is_batch && suggestion.payment_data
        ? unreconciledPayments.find((p) => p.id === suggestion.payment_data?.id) ?? (suggestion.payment_data as ReconciliationSystemItem)
        : null
    const suggestedBatch: SelectedBatch | null = suggestion?.is_batch && suggestion.batch_data
        ? {
            id: suggestion.batch_data.id,
            name: suggestion.batch_data.display_id || suggestion.batch_data.name || "Lote de terminal de cobro",
            amount: suggestion.batch_data.net_amount ?? suggestion.difference,
        }
        : null
    const suggestionName = suggestedBatch?.name ?? suggestedPayment?.contact_name ?? suggestedPayment?.display_id
    const suggestionDetail = suggestedBatch
        ? formatCurrency(safeParseFloat(suggestedBatch.amount))
        : suggestedPayment
            ? [
                suggestedPayment.display_id,
                suggestedPayment.date ? format(parseDateOnly(suggestedPayment.date), "dd MMM", { locale: es }) : null,
                suggestedPayment.amount ? formatCurrency(safeParseFloat(suggestedPayment.amount)) : null,
            ].filter(Boolean).join(" · ")
            : ""
    const applySuggestion = () => {
        if (suggestedBatch) setSelectedBatch(suggestedBatch)
        else if (suggestedPayment) setSelectedPayments([suggestedPayment])
    }

    // ─── Collections ──────────────────────────────────────────────────────────

    const lineRows = useMemo<WorkbenchLineRow[]>(
        () => unreconciledLines.map((l) => ({ ...l, suggested: lineSuggestions.some((s) => s.line_data?.id === l.id) })),
        [unreconciledLines, lineSuggestions],
    )
    const itemRows = useMemo<WorkbenchItemRow[]>(
        () => unreconciledPayments.map((item) => {
            const deposit = item.movement_type === "INBOUND" || (item.movement_type === "TRANSFER" && item.to_account === treasuryAccountId)
            let typeLabel = deposit ? "Depósito" : "Retiro"
            if (item.movement_type === "TRANSFER") typeLabel = deposit ? "Transf. entrante" : "Transf. saliente"
            if (item.movement_type === "ADJUSTMENT") typeLabel = "Ajuste"
            const suggested = suggestions.some((s) => (s.is_batch ? s.batch_data?.id === item.terminal_batch_id : s.payment_data?.id === item.id))
            return { ...item, deposit, typeLabel, suggested }
        }),
        [unreconciledPayments, suggestions, treasuryAccountId],
    )

    // Controlled selection (ADR-0159): the screen keeps the selected rows of the current page.
    const lineSelection = useMemo(() => ({
        state: Object.fromEntries(selectedLines.map((l) => [String(l.id), true])),
        onChange: (next: Record<string, boolean>) => setSelectedLines(unreconciledLines.filter((l) => next[String(l.id)])),
    }), [selectedLines, unreconciledLines])
    const paymentSelection = useMemo(() => ({
        state: Object.fromEntries(selectedPayments.map((p) => [String(p.id), true])),
        onChange: (next: Record<string, boolean>) => {
            setSelectedBatch(null)
            setSelectedPayments(unreconciledPayments.filter((p) => next[String(p.id)]))
        },
    }), [selectedPayments, unreconciledPayments])

    const lineCollection = useEntityCollection(
        workbenchLineEntity,
        { rows: lineRows, isLoading: loadingLines, rowCount: bankData?.count ?? 0 },
        {
            // A list that fits in one page shows no paginator.
            pagination: (bankData?.count ?? 0) > PAGE_SIZE
                ? {
                    mode: "server",
                    state: { pageIndex: (bankParams.page || 1) - 1, pageSize: bankParams.pageSize || PAGE_SIZE },
                    onChange: (next) => setBankParams((p) => ({ ...p, page: next.pageIndex + 1, pageSize: next.pageSize })),
                }
                : { mode: "none" },
            selection: lineSelection,
            rowTone: (l) => (l.reconciliation_status === "EXCLUDED" ? "muted" : l.suggested ? "attention" : null),
            dnd: { drop: (l) => ({ id: `line-${l.id}`, data: { type: "line", id: l.id } }) },
        },
    )
    const itemCollection = useEntityCollection(
        workbenchItemEntity,
        { rows: itemRows, isLoading: loadingPayments, rowCount: systemData?.count ?? 0 },
        {
            // A list that fits in one page shows no paginator.
            pagination: (systemData?.count ?? 0) > PAGE_SIZE
                ? {
                    mode: "server",
                    state: { pageIndex: (systemParams.page || 1) - 1, pageSize: systemParams.pageSize || PAGE_SIZE },
                    onChange: (next) => setSystemParams((p) => ({ ...p, page: next.pageIndex + 1, pageSize: next.pageSize })),
                }
                : { mode: "none" },
            selection: paymentSelection,
            rowTone: (i) => (i.suggested ? "attention" : null),
            dnd: { drag: (i) => ({ id: `payment-${i.id}`, data: { type: "payment", id: i.id } }) },
        },
    )
    const reconciledCollection = useEntityCollection(
        reconciledMatchEntity,
        { rows: reconciledRows, isLoading: loadingReconciled },
        { pagination: { mode: "none" }, openable: (r) => r.target !== null },
    )

    /** A click on a line starts a one-to-one match: it replaces whatever was selected. */
    const pickLine = (line: WorkbenchLineRow) => {
        const wasOnly = oneLine?.id === line.id && paymentCount === 0
        clearSelection()
        if (!wasOnly) setSelectedLines([line])
    }
    const togglePayment = (item: WorkbenchItemRow) => {
        setSelectedBatch(null)
        setSelectedPayments((prev) => (prev.some((p) => p.id === item.id) ? prev.filter((p) => p.id !== item.id) : [...prev, item]))
    }

    const statementLineActionsCtx: StatementLineActionsCtx = {
        onExclude: (lineId) => setExclusion({ lineIds: [lineId] }),
        onRestore: (lineId) => { void restore(lineId) },
    }
    const systemItemActionsCtx: SystemItemActionsCtx = { onSplit: setSplitPayment }

    const isError = isErrorStmt || isErrorBank || isErrorSystem || isErrorReconciled

    return (
        <div className="relative flex h-full min-h-0 flex-col">
            {isError && <StaleDataBanner className="px-4 py-2" />}
            <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
                    <div className="flex min-h-0 flex-1 flex-col px-4 pt-3 pb-3">
                        <Collection.Root collection={lineCollection} query={query} selection="bulk" label="Líneas de cartola pendientes" onOpen={pickLine} actions={statementLineActions.forCollection(statementLineActionsCtx)}>
                            <Collection.Toolbar
                                leading={
                                    <ToggleGroup type="single" variant="segmented" value={view} onValueChange={(next) => { if (next) setView(next) }} aria-label="Líneas a mostrar" className="shrink-0">
                                        <ToggleGroupItem value="unreconciled" className="h-7 px-3 text-xs">Pendientes</ToggleGroupItem>
                                        <ToggleGroupItem value="reconciled" className="h-7 px-3 text-xs">Conciliados</ToggleGroupItem>
                                    </ToggleGroup>
                                }
                            />

                            {view === "unreconciled" ? (
                                <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-2">
                                    <WorkbenchPane title="Cartola bancaria" count={bankData?.count ?? 0}>
                                        <Collection.View
                                            table={workbenchLineViews.table}
                                            stickyHeader={false}
                                            empty="message"
                                            emptyTitle="Sin líneas pendientes"
                                            emptyDescription="Todas las líneas están conciliadas o excluidas. Confirma la cartola para cerrarla."
                                        />
                                    </WorkbenchPane>

                                    <WorkbenchPane
                                        title="Tesorería"
                                        count={systemData?.count ?? 0}
                                        action={
                                            <Button type="button" variant="ghost" size="sm" className="ml-auto gap-1.5" onClick={() => setIsCreateMovementOpen(true)}>
                                                <Plus className="h-3.5 w-3.5" />
                                                Nuevo movimiento
                                            </Button>
                                        }
                                    >
                                        {suggestion && suggestionName && (
                                            <div className="flex items-center gap-3 border-b border-warning/40 bg-warning/10 py-2 pr-2 pl-3">
                                                <Sparkles className="h-4 w-4 shrink-0 text-warning-text" aria-hidden />
                                                <div className="min-w-0 flex-1">
                                                    <p className="truncate text-xs font-semibold">Sugerido: {suggestionName}</p>
                                                    <p className="truncate font-mono text-3xs text-muted-foreground">
                                                        {suggestionDetail}
                                                        {suggestions.length > 1 ? ` · y ${suggestions.length - 1} más` : ""}
                                                    </p>
                                                </div>
                                                <Button type="button" size="sm" onClick={applySuggestion}>Usar sugerencia</Button>
                                            </div>
                                        )}
                                        <Collection.Root collection={itemCollection} selection="bulk" label="Movimientos de tesorería disponibles" onOpen={togglePayment} actions={systemItemActions.forCollection(systemItemActionsCtx)}>
                                            <Collection.View
                                                table={workbenchItemViews.table}
                                                stickyHeader={false}
                                                empty="message"
                                                emptyTitle="Sin movimientos disponibles"
                                                emptyDescription="No hay movimientos sin conciliar en esta cuenta. Crea uno si falta."
                                            />
                                        </Collection.Root>
                                    </WorkbenchPane>
                                </div>
                            ) : (
                            <div className="flex min-h-0 flex-1 flex-col">
                                {reconciledTruncated && (
                                    <p className="pb-2 text-3xs text-muted-foreground">
                                        Mostrando las primeras {reconciledData?.results?.length ?? 0} de {reconciledCount} líneas conciliadas. Filtra por fecha o texto para acotar.
                                    </p>
                                )}
                                <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border">
                                    <Collection.Root
                                        collection={reconciledCollection}
                                        label="Líneas conciliadas"
                                        onOpen={(row: ReconciledRow) => { if (row.target) setDetail(row.target) }}
                                        actions={reconciledActions.forCollection({ canRevert: statement?.state !== "CONFIRMED" && !isUnmatching && !isConfirmingMatch, onRevert: setUnmatchLineId, onConfirm: confirmMatch })}
                                    >
                                        <Collection.View
                                            table={reconciledMatchViews.table}
                                            stickyHeader={false}
                                            empty="message"
                                            emptyTitle={search.isFiltered ? "Ningún resultado para el filtro" : "Aún no hay líneas conciliadas"}
                                            emptyDescription={search.isFiltered ? "Prueba con otros términos o limpia los filtros." : "Lo que concilies aparecerá aquí."}
                                        />
                                    </Collection.Root>
                                </div>
                            </div>
                            )}
                        </Collection.Root>
                    </div>
            </DndContext>

            <div className="flex min-h-15 shrink-0 flex-wrap items-center gap-x-6 gap-y-2 border-t border-border px-5 py-2" aria-live="polite">
                {view === "unreconciled" && hasSelection ? (
                    <>
                        <FooterStat label={`Banco (${selectedLines.length})`} value={formatCurrency(lineTotal)} />
                        <FooterStat label={`Tesorería (${paymentCount})`} value={formatCurrency(paymentTotal)} />
                        <FooterStat label="Diferencia" value={formatCurrency(difference)} className={isZeroTolerance(difference) ? "text-success-text" : "text-warning-text"} />
                        <div className="ml-auto flex flex-wrap items-center gap-2">
                            {excludedSelected.length > 0 && (
                                <Button type="button" variant="ghost" size="sm" className="gap-1.5" disabled={restoringLines} onClick={() => { void restoreExcluded() }}>
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Volver a incluir ({excludedSelected.length})
                                </Button>
                            )}
                            {selectedLines.length > excludedSelected.length && paymentCount === 0 && (
                                <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-destructive hover:text-destructive" onClick={() => setExclusion({ lineIds: selectedLines.map((l) => l.id) })}>
                                    <Ban className="h-3.5 w-3.5" />
                                    Excluir
                                </Button>
                            )}
                            <Button type="button" variant="ghost" size="sm" className="gap-1.5" onClick={clearSelection}>
                                <X className="h-3.5 w-3.5" />
                                Limpiar
                            </Button>
                            <SubmitButton loading={isGroupMatching} disabled={!canMatch} onClick={() => { void handleMatch() }}>
                                {canMatch && Math.abs(difference) > 1 ? "Conciliar con ajuste" : "Conciliar"}
                            </SubmitButton>
                        </div>
                    </>
                ) : (
                    idleFooter
                )}
            </div>

            {undoLineId !== null && (
                <div role="status" className="absolute bottom-20 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-md bg-foreground py-1.5 pr-1.5 pl-4 text-xs text-background shadow-floating">
                    Conciliado
                    <Button type="button" variant="ghost" size="sm" className="hover:bg-background/15 hover:text-background" onClick={() => { void revert(undoLineId) }}>
                        Deshacer
                    </Button>
                </div>
            )}

            <ActionConfirmModal
                open={unmatchLineId !== null}
                onOpenChange={(open) => { if (!open) setUnmatchLineId(null) }}
                onConfirm={async () => {
                    if (unmatchLineId === null) return
                    await revert(unmatchLineId)
                    setUnmatchLineId(null)
                }}
                title="¿Revertir conciliación?"
                description='Se deshará la conciliación de este grupo, devolviendo todas las líneas bancarias y movimientos de tesorería al estado "No Conciliado".'
                variant="destructive"
                confirmText="Revertir"
            />

            <ExclusionModal
                open={exclusion !== null}
                onOpenChange={(open) => { if (!open) setExclusion(null) }}
                title={exclusion && exclusion.lineIds.length > 1 ? `Excluir ${exclusion.lineIds.length} Movimientos` : "Excluir Movimiento"}
                onConfirm={async (reason, notes) => {
                    if (!exclusion) return
                    try {
                        const [first, ...rest] = exclusion.lineIds
                        if (rest.length === 0) await exclude({ lineId: first, reason, notes })
                        else await bulkExclude({ lineIds: exclusion.lineIds, reason, notes })
                        clearSelection()
                    } catch {
                        // Handled in the mutation.
                    } finally {
                        setExclusion(null)
                    }
                }}
            />

            <SplitAllocationModal
                open={splitPayment !== null}
                onOpenChange={(open) => { if (!open) setSplitPayment(null) }}
                payment={splitPayment}
                treasuryAccountId={treasuryAccountId}
            />

            <ActionConfirmModal
                open={tool === "automatch"}
                onOpenChange={(open) => { if (!open) onToolClose() }}
                onConfirm={() => {
                    onToolClose()
                    setAutoMatchProgressOpen(true)
                }}
                title="Conciliación Automática"
                description={
                    <div className="space-y-6 pt-2">
                        <p>Se buscarán coincidencias automáticas basadas en monto y fecha. Las sugerencias con un score superior al umbral se procesarán automáticamente.</p>
                        <div className="space-y-3 rounded-md border border-border/50 bg-muted/30 p-4">
                            <div className="flex items-center justify-between">
                                <Label htmlFor="rec-threshold" className="text-xs font-black tracking-wider text-muted-foreground uppercase">Umbral de Confianza</Label>
                                <Chip size="sm" intent="primary" className="font-mono">{confidenceThreshold}%</Chip>
                            </div>
                            <input
                                id="rec-threshold"
                                type="range"
                                min="50"
                                max="100"
                                step="1"
                                value={confidenceThreshold}
                                onChange={(e) => setConfidenceThreshold(parseInt(e.target.value))}
                                className="h-1.5 w-full cursor-pointer appearance-none rounded-sm bg-muted accent-primary"
                            />
                            <div className="flex justify-between text-3xs font-bold text-muted-foreground uppercase opacity-50">
                                <span>Flexible (50%)</span>
                                <span>Estricto (100%)</span>
                            </div>
                        </div>
                    </div>
                }
                variant="default"
                confirmText="Iniciar Auto-Match"
            />

            {autoMatchProgressOpen && (
                <AutoMatchProgressModal
                    open
                    statementId={statementId}
                    confidenceThreshold={confidenceThreshold}
                    onOpenChange={setAutoMatchProgressOpen}
                    onSuccess={() => {
                        setAutoMatchProgressOpen(false)
                        clearSelection()
                        void refreshReconciliation()
                    }}
                />
            )}

            <BaseModal
                open={tool === "intelligence"}
                onOpenChange={(open) => { if (!open) onToolClose() }}
                icon={Brain}
                title="Inteligencia de conciliación"
                size="md"
            >
                <ReconciliationIntelligencePanel accountId={treasuryAccountId} />
            </BaseModal>

            <BaseModal
                open={diffDialog !== null}
                onOpenChange={(open) => { if (!open) setDiffDialog(null) }}
                icon={Calculator}
                title="Confirmar Conciliación con Ajuste"
                description={<p>Existe una diferencia de <span className="font-bold text-primary">{formatCurrency(diffDialog?.amount ?? 0)}</span>. Selecciona cómo deseas procesarla.</p>}
                footer={
                    <FormFooter
                        actions={
                            <>
                                <CancelButton onClick={() => setDiffDialog(null)} />
                                <Button disabled={!diffDateValid || isGroupMatching} onClick={() => { void handleMatch(true) }}>
                                    Confirmar con Ajuste
                                </Button>
                            </>
                        }
                    />
                }
            >
                <div className="py-4">
                    <FormStack>
                        <Banner tone="destructive" icon={Ban} title="Acción irreversible" live="none">
                            Una vez confirmada, esta conciliación y su ajuste contable no podrán ser revertidos desde este workbench.
                        </Banner>
                        <LabeledSelect
                            label="Motivo del Ajuste"
                            value={diffType}
                            onChange={setDiffType}
                            className="text-xs font-bold uppercase"
                            options={[
                                { value: "COMMISSION", label: "Comisión Bancaria" },
                                { value: "TAX", label: "Retención / Impuesto" },
                                { value: "ROUNDING", label: "Diferencia de Redondeo" },
                                { value: "OTHER", label: "Otro (Especificar)" },
                            ]}
                        />
                        <PeriodValidationDateInput
                            label="Fecha Contable"
                            date={diffDialog?.accountingDate}
                            onDateChange={(date) => { if (date) setDiffDialog((prev) => (prev ? { ...prev, accountingDate: date } : prev)) }}
                            onValidityChange={setDiffDateValid}
                            validationType="accounting"
                        />
                        <LabeledInput label="Notas Adicionales" as="textarea" rows={4} value={diffNotes} onChange={(e) => setDiffNotes(e.target.value)} className="text-xs font-medium" />
                    </FormStack>
                </div>
            </BaseModal>

            <MovementWizard
                open={isCreateMovementOpen}
                onOpenChange={setIsCreateMovementOpen}
                context="treasury"
                variant="standard"
                initialAccountName={statement?.treasury_account_name || "Cuenta Banco"}
                fixedAccountId={treasuryAccountId}
                onComplete={handleCreateMovement}
                onCancel={() => setIsCreateMovementOpen(false)}
            />

            {detail && (
                <DrawerScope value={OVER_MODAL}>
                    <LazyDrawer
                        type={detail.type}
                        id={detail.id}
                        open
                        onOpenChange={(open) => { if (!open) setDetail(null) }}
                    />
                </DrawerScope>
            )}
        </div>
    )
}

/** One of the two lists: title, total and its action over the table. */
function WorkbenchPane({ title, count, action, children }: { title: string; count: number; action?: React.ReactNode; children: React.ReactNode }) {
    return (
        <section aria-label={title} className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border">
            <div className="flex h-10 shrink-0 items-center gap-2 border-b pr-2 pl-3">
                <h3 className="text-xs font-bold">{title}</h3>
                <span className="font-mono text-xs tabular-nums text-muted-foreground">{count}</span>
                {action}
            </div>
            {children}
        </section>
    )
}

function FooterStat({ label, value, className }: { label: string; value: string; className?: string }) {
    return (
        <div className="flex flex-col">
            <span className="text-3xs text-muted-foreground">{label}</span>
            <span className={`font-mono text-sm font-bold tabular-nums ${className ?? ""}`}>{value}</span>
        </div>
    )
}
