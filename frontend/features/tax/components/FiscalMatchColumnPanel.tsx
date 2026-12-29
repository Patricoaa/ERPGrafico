"use client"

import { useState, type ReactNode, type UIEvent } from "react"
import { toast } from "sonner"
import { EmptyState, Section, StatusBadge, WorkbenchPane } from "@/components/shared"
import { Collection, formatDate, formatTimeOfDay, useEntityCollection } from "@/components/entity-view"
import { useGlobalModalActions } from "@/components/providers/GlobalModalProvider"
import { Button } from "@/components/ui/button"
import { useDebounce } from "@/hooks/useDebounce"
import { useIsMobile } from "@/hooks/useIsMobile"
import { getDteLabel } from "@/lib/entity-registry"
import { partStateValue, type PartState } from "@/lib/fiscal-match"
import { cn } from "@/lib/utils"
import { dteShortLabel } from "../entity-view/fiscalMatch.entity"
import { fiscalMatchCandidateEntity, fiscalMatchCandidateNarrowViews, fiscalMatchCandidateViews } from "../entity-view/fiscalMatchCandidate.entity"
import { isOrphan, maxSelection } from "../hooks/fiscalMatchDraft"
import type { FiscalMatchDraft } from "../hooks/useFiscalMatchDraft"
import { useFiscalMatchSearch } from "../hooks/useFiscalMatches"
import type { FiscalMatchDetail, FiscalMatchMovementRef, FiscalMatchPart, FiscalMatchSearchItem, FiscalMatchSearchOrdering } from "../types/fiscalMatch"
import type { FiscalMatchCardData } from "./FiscalMatchCandidateCard"
import { FiscalMatchLinkedCard } from "./FiscalMatchLinkedCard"
import { FiscalMatchSearchToolbar } from "./FiscalMatchSearchToolbar"

export interface FiscalMatchColumnPanelProps {
    part: FiscalMatchPart
    title: string
    group: FiscalMatchDetail
    draft: FiscalMatchDraft
    /** Sin `tax.change_taxperiod`: sin selección ni «Quitar». */
    readOnly: boolean
    /** Guardado en curso: tarjetas y pagos deshabilitados. */
    disabled?: boolean
    /** Al pie del panel: «Registrar en el ERP». */
    children?: ReactNode
}

const ENTITY_LABELS: Record<FiscalMatchPart, string> = {
    erp: "billing.invoice",
    tuu: "treasury.terminalsale",
    rcv: "accounting.rcvdocument",
}

const SEARCH_PLACEHOLDERS: Record<FiscalMatchPart, string> = {
    erp: "Buscar por número, RUT o monto",
    tuu: "Buscar por venta, dispositivo o monto",
    rcv: "Buscar por folio, RUT o monto",
}

/** En el campo solo cabe el qué; el nombre accesible lleva la frase completa. */
const SEARCH_HINTS: Record<FiscalMatchPart, string> = {
    erp: "Número, RUT o monto",
    tuu: "Venta, dispositivo o monto",
    rcv: "Folio, RUT o monto",
}

const SEARCH_DEBOUNCE_MS = 300
/** Distancia al final de la lista a la que se pide la página siguiente. */
const SCROLL_THRESHOLD_PX = 80

function stateOf(group: FiscalMatchDetail, part: FiscalMatchPart): PartState {
    return part === "erp" ? group.erp_state : part === "tuu" ? group.tuu_state : group.rcv_state
}

/** Mensaje en vez de la lista cuando la parte no espera registros. */
function notApplicableText(part: FiscalMatchPart, state: PartState): string | null {
    if (state === "SUMMARY_ONLY") return "El SII solo informa el resumen mensual de los 48"
    if (state !== "NOT_APPLICABLE") return null
    if (part === "tuu") return "Este documento no espera pagos TUU"
    if (part === "rcv") return "Este documento no se informa al SII"
    return "Esta parte no aplica a este cuadre"
}

/** Pago que respalda la venta; la fecha solo si no es la de la venta, que ya se muestra. */
function paymentText(movement: FiscalMatchMovementRef, soldAt: string): string {
    const sameDay = formatDate(movement.created_at) === formatDate(soldAt)
    return `Pago #${movement.id} ${sameDay ? `de las ${formatTimeOfDay(movement.created_at)}` : `del ${formatDate(movement.created_at, true)}`}`
}

/** Registros del grupo en la parte, con la forma de una tarjeta. */
function linkedCards(group: FiscalMatchDetail, part: FiscalMatchPart): FiscalMatchCardData[] {
    if (part === "erp") {
        const inv = group.invoice
        if (!inv) return []
        const detail = [getDteLabel(inv.dte_type), group.counterparty_rut].filter(Boolean).join(" · ")
        return [{ id: inv.id, label: inv.display_id, counterparty: detail, date: inv.date, amount: group.erp_amount ?? inv.total }]
    }
    if (part === "tuu") {
        return group.terminal_sales.map((s) => ({
            id: s.id,
            label: `Venta TUU #${s.id}`,
            counterparty: [
                s.matched_movement ? paymentText(s.matched_movement, s.transaction_at) : "Sin pago asociado",
                s.document_type !== null && `TUU informó DTE ${s.document_type}`,
                s.linked_manually && "Unión manual",
            ].filter(Boolean).join(" · "),
            date: null,
            datetime: s.transaction_at,
            amount: s.sale_amount,
        }))
    }
    return group.rcv_documents.map((d) => ({
        id: d.id,
        label: `Folio ${d.folio}`,
        counterparty: [dteShortLabel(d.dte_type) ?? `DTE ${d.dte_type}`, group.rcv_linked_manually && "Unión manual"].filter(Boolean).join(" · "),
        date: d.issue_date,
        amount: d.total_amount,
    }))
}

/**
 * Un panel de la ficha del cuadre (ADR-0264): «En este cuadre» (registros unidos y por unir) y «Sin
 * cuadrar» (buscador, orden y tabla de candidatas, con scroll propio). Las selecciones van al borrador;
 * nada se guarda aquí.
 */
export function FiscalMatchColumnPanel({ part, title, group, draft, readOnly, disabled = false, children }: FiscalMatchColumnPanelProps) {
    const { openEntity } = useGlobalModalActions()
    const state = stateOf(group, part)
    const linked = linkedCards(group, part)
    // Lo elegido para unir se ve aquí aunque ya no esté en la página o la búsqueda de «Sin cuadrar».
    const pending = draft.pendingLinks(part)
    const staying = linked.filter((card) => draft.stateOf(part, card.id) !== "toRemove").length + pending.length
    const next = draft.outcome?.parts[part].state ?? state
    const status = partStateValue(next)
    const paymentFor = (saleId: number) => {
        // Una venta que se quita no lleva pago.
        if (part !== "tuu" || draft.stateOf(part, saleId) === "toRemove") return undefined
        const options = draft.paymentOptionsOf(saleId)
        const missing = draft.isMissingPayment(saleId)
        return options.length > 0 || missing ? {
            options,
            missing,
            value: draft.paymentOf(saleId),
            onChange: (movementId: number) => draft.setPayment(saleId, movementId),
        } : undefined
    }

    const notApplicable = notApplicableText(part, state)
    const orphan = isOrphan(group)
    // ERP con documento: el grupo *es* el documento y no se cambia. TUU/RCV de un huérfano: sin
    // documento no hay contra qué cuadrar (el servidor solo devolvería sus registros propios).
    const offersCandidates = notApplicable === null && (part === "erp" ? orphan : !orphan)

    return (
        <WorkbenchPane
            title={title}
            count={staying}
            action={<StatusBadge status={status.status} label={next === state ? status.label : `${status.label} al guardar`} intent={status.intent} size="sm" />}
            className="max-h-[35rem] @4xl:max-h-none"
        >
            <div className={cn("flex flex-col gap-2 overflow-y-auto p-3", offersCandidates && "max-h-64 shrink-0 @4xl:max-h-[46%]")}>
                {offersCandidates && <Section.Header title="En este cuadre" />}
                {notApplicable === null && linked.length === 0 && pending.length === 0 && <EmptyState variant="minimal" title="Sin registros unidos" />}
                {linked.map((card) => (
                    <FiscalMatchLinkedCard
                        key={card.id}
                        card={card}
                        state={draft.stateOf(part, card.id)}
                        error={draft.errorOf(part, card.id)}
                        readOnly={readOnly}
                        disabled={disabled}
                        onOpen={() => openEntity(ENTITY_LABELS[part], card.id)}
                        onRemove={part === "erp" ? undefined : () => draft.remove(part, card.id)}
                        onUndo={() => draft.unselect(part, card.id)}
                        payment={paymentFor(card.id)}
                    />
                ))}
                {pending.map((item) => (
                    <FiscalMatchLinkedCard
                        key={`pending-${item.id}`}
                        card={{ ...item, warnings: draft.warningsOf(part, item) }}
                        state={draft.stateOf(part, item.id)}
                        error={draft.errorOf(part, item.id)}
                        readOnly={readOnly}
                        disabled={disabled}
                        onOpen={() => openEntity(ENTITY_LABELS[part], item.id)}
                        onUndo={() => draft.unselect(part, item.id)}
                        payment={paymentFor(item.id)}
                    />
                ))}
            </div>

            {notApplicable !== null ? (
                <EmptyState variant="minimal" title={notApplicable} />
            ) : offersCandidates ? (
                // Por grupo: al cambiar de grupo no se ven (ni eligen) candidatas del anterior.
                <CandidateList key={group.id} part={part} title={title} group={group} draft={draft} readOnly={readOnly} disabled={disabled} />
            ) : part !== "erp" && draft.pendingLinks("erp").length === 0 ? (
                <EmptyState variant="minimal" title="Primero elige el documento ERP: los candidatos aparecen al guardar" />
            ) : null}

            {children && <div className="mt-auto shrink-0 border-t p-3">{children}</div>}
        </WorkbenchPane>
    )
}

function CandidateList({ part, title, group, draft, readOnly, disabled }: {
    part: FiscalMatchPart; title: string; group: FiscalMatchDetail; draft: FiscalMatchDraft; readOnly: boolean; disabled: boolean
}) {
    const narrow = useIsMobile()
    const [text, setText] = useState("")
    const [ordering, setOrdering] = useState<FiscalMatchSearchOrdering>("score")
    const q = useDebounce(text.trim(), SEARCH_DEBOUNCE_MS)
    const search = useFiscalMatchSearch(group.id, part, { q: q || undefined, ordering })
    const rows = search.items.map((item) => ({ ...item, warnings: draft.warningsOf(part, item) }))
    const isChosen = (id: number) => ["selected", "error"].includes(draft.stateOf(part, id))
    const blockedBy = (item: FiscalMatchSearchItem) => (isChosen(item.id) ? undefined : item.warnings.find((w) => w.blocking))

    const loadMore = () => {
        if (search.hasNextPage && !search.isFetchingNextPage) void search.fetchNextPage()
    }
    const onScroll = (e: UIEvent<HTMLDivElement>) => {
        // `scroll` no burbujea: se captura el de la tabla, que es la que se desplaza.
        const el = e.target
        if (el instanceof HTMLElement && el.scrollHeight - el.scrollTop <= el.clientHeight + SCROLL_THRESHOLD_PX) loadMore()
    }
    /** La tabla informa la selección completa; el borrador recibe solo la fila que cambió. */
    const onChange = (next: Record<string, boolean>) => {
        const picked = rows.find((r) => next[String(r.id)] && !isChosen(r.id))
        if (!picked) {
            const released = rows.find((r) => isChosen(r.id) && !next[String(r.id)])
            if (released) draft.unselect(part, released.id)
            return
        }
        const result = draft.select(part, picked)
        if (!result.ok) toast.error(result.reason)
    }
    const collection = useEntityCollection(
        fiscalMatchCandidateEntity,
        {
            rows,
            rowCount: search.totalCount,
            isLoading: search.isLoading,
            error: search.isError ? new Error("No se pudieron cargar los candidatos") : null,
            refetch: () => void search.refetch(),
            isFiltered: q !== "",
        },
        {
            pagination: { mode: "none" },
            selection: {
                state: Object.fromEntries(rows.map((r) => [String(r.id), isChosen(r.id)])),
                onChange,
                picker: {
                    single: maxSelection(group, part) === 1,
                    disabled: (item) => disabled || blockedBy(item) !== undefined,
                    label: (item) => [item.label, blockedBy(item) && `No se puede unir: ${blockedBy(item)?.label}`].filter(Boolean).join(". "),
                },
            },
        },
    )

    return (
        <div className="flex min-h-64 flex-1 flex-col border-t @4xl:min-h-0">
            <div className="flex flex-col gap-2 px-3 py-2">
                <Section.Header title="Sin cuadrar" count={search.totalCount} />
                <FiscalMatchSearchToolbar
                    compact
                    search={text}
                    onSearchChange={setText}
                    ordering={ordering}
                    onOrderingChange={setOrdering}
                    placeholder={SEARCH_HINTS[part]}
                    ariaLabel={SEARCH_PLACEHOLDERS[part]}
                />
            </div>
            <div className="flex min-h-0 flex-1 flex-col" onScrollCapture={onScroll}>
                <Collection.Root collection={collection} selection={readOnly ? "none" : "bulk"} label={`Sin cuadrar: ${title}`}>
                    <Collection.View
                        table={(narrow ? fiscalMatchCandidateNarrowViews : fiscalMatchCandidateViews).table}
                        frame="none"
                        empty="message"
                        emptyTitle="Sin registros por cuadrar"
                        onResetFilters={() => setText("")}
                    />
                </Collection.Root>
            </div>
            {search.hasNextPage && (
                <Button type="button" size="sm" variant="ghost" className="shrink-0" disabled={search.isFetchingNextPage} onClick={loadMore}>
                    {search.isFetchingNextPage ? "Cargando…" : "Ver más"}
                </Button>
            )}
        </div>
    )
}
