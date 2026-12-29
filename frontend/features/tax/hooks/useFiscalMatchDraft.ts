'use client'

import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react'
import type { CandidateMovement, FiscalMatchChange, FiscalMatchDetail, FiscalMatchPart, FiscalMatchSearchItem, FiscalMatchWarning } from '../types/fiscalMatch'
import { outcomeOf } from './fiscalMatchOutcome'
import {
    applyError,
    applyPayment,
    applyRemove,
    applySelect,
    applyUnselect,
    clearEntryErrors,
    consequencesOf,
    dropEntry,
    errorOf as errorOfEntries,
    missingPaymentSales,
    paymentOptionsOf as paymentOptionsOfEntries,
    pendingLinkItems,
    reconcileEntries,
    stateOf as stateOfEntries,
    summarize,
    toBody,
    warningsOf as warningsOfEntries,
    type DraftCardState,
    type DraftEntry,
    type SelectResult,
    type VisibleIds,
} from './fiscalMatchDraft'

type Action =
    | { type: 'select'; group: FiscalMatchDetail; part: FiscalMatchPart; item: FiscalMatchSearchItem }
    | { type: 'unselect'; part: FiscalMatchPart; id: number }
    | { type: 'remove'; group: FiscalMatchDetail; part: FiscalMatchPart; id: number }
    | { type: 'payment'; saleId: number; movementId: number }
    | { type: 'error'; index: number; message: string }
    | { type: 'clearErrors' }
    | { type: 'replace'; entries: DraftEntry[] }
    | { type: 'discard' }

function reducer(entries: DraftEntry[], action: Action): DraftEntry[] {
    switch (action.type) {
        case 'select': return applySelect(entries, action.group, action.part, action.item).entries
        case 'unselect': return applyUnselect(entries, action.part, action.id)
        case 'remove': return applyRemove(entries, action.group, action.part, action.id)
        case 'payment': return applyPayment(entries, action.saleId, action.movementId)
        case 'error': return applyError(entries, action.index, action.message)
        case 'clearErrors': return clearEntryErrors(entries)
        case 'replace': return action.entries
        case 'discard': return []
    }
}

/**
 * Cambios en espera de la ficha de cuadre (solo estado; sin React Query). Un candidato con aviso
 * bloqueante no se puede seleccionar: `select` no cambia nada y devuelve el motivo.
 */
export function useFiscalMatchDraft(group: FiscalMatchDetail | undefined) {
    const [entries, dispatch] = useReducer(reducer, [])
    const latest = useRef(entries)
    useEffect(() => { latest.current = entries }, [entries])

    const select = useCallback((part: FiscalMatchPart, item: FiscalMatchSearchItem): SelectResult => {
        if (!group) return { ok: false, reason: 'El grupo aún no está cargado.' }
        const { result } = applySelect(latest.current, group, part, item)
        if (result.ok) dispatch({ type: 'select', group, part, item })
        return result
    }, [group])
    const unselect = useCallback((part: FiscalMatchPart, id: number) => dispatch({ type: 'unselect', part, id }), [])
    const remove = useCallback((part: FiscalMatchPart, id: number) => {
        if (group) dispatch({ type: 'remove', group, part, id })
    }, [group])
    const setPayment = useCallback((saleId: number, movementId: number) => dispatch({ type: 'payment', saleId, movementId }), [])
    const discard = useCallback(() => dispatch({ type: 'discard' }), [])
    const markError = useCallback((index: number, message: string) => dispatch({ type: 'error', index, message }), [])
    const clearErrors = useCallback(() => dispatch({ type: 'clearErrors' }), [])
    /** Quita el cambio `index` (rechazado por `MOVED`) y devuelve el aviso a mostrar. */
    const drop = useCallback((index: number): string | null => {
        const { entries: kept, notice } = dropEntry(latest.current, index)
        if (notice) {
            latest.current = kept
            dispatch({ type: 'replace', entries: kept })
        }
        return notice
    }, [])
    const reconcile = useCallback((fresh: FiscalMatchDetail, visible: VisibleIds): string[] => {
        const { entries: kept, notices, changed } = reconcileEntries(latest.current, fresh, visible)
        if (changed) {
            latest.current = kept
            dispatch({ type: 'replace', entries: kept })
        }
        return notices
    }, [])

    const stateOf = useCallback((part: FiscalMatchPart, id: number): DraftCardState => stateOfEntries(entries, group, part, id), [entries, group])
    const errorOf = useCallback((part: FiscalMatchPart, id: number): string | undefined => errorOfEntries(entries, part, id), [entries])
    const pendingLinks = useCallback((part: FiscalMatchPart): FiscalMatchSearchItem[] => pendingLinkItems(entries, part), [entries])
    const paymentOptionsOf = useCallback((saleId: number): CandidateMovement[] => paymentOptionsOfEntries(entries, saleId), [entries])
    const paymentOf = useCallback((saleId: number): number | null => {
        for (const { change } of entries) {
            if (change.part === 'tuu' && change.id === saleId) return change.movement ?? null
            if (change.part === 'erp' && change.payments?.[saleId] != null) return change.payments[saleId]
        }
        return null
    }, [entries])

    const pending: FiscalMatchChange[] = useMemo(() => toBody(entries), [entries])
    const consequences = useMemo(() => consequencesOf(entries, group), [entries, group])
    const missingPayments = useMemo(() => missingPaymentSales(entries, group), [entries, group])
    const needsPayment = missingPayments.length > 0
    /** A la venta le falta elegir el pago (motivo visible en su tarjeta). */
    const isMissingPayment = useCallback((saleId: number) => missingPayments.includes(saleId), [missingPayments])
    const warningsOf = useCallback(
        (part: FiscalMatchPart, item: FiscalMatchSearchItem): FiscalMatchWarning[] => (group ? warningsOfEntries(entries, group, part, item) : item.warnings),
        [entries, group],
    )
    const summary = useMemo(() => summarize(entries, group), [entries, group])
    /** Cómo quedaría el grupo al guardar (sin cambios, como está). */
    const outcome = useMemo(() => (group ? outcomeOf(entries, group) : null), [entries, group])

    return {
        pending, isDirty: entries.length > 0, needsPayment, consequences, summary, outcome,
        select, unselect, remove, setPayment, discard, stateOf, errorOf, paymentOf, paymentOptionsOf, isMissingPayment, warningsOf,
        pendingLinks, markError, clearErrors, drop, reconcile,
    }
}

export type FiscalMatchDraft = ReturnType<typeof useFiscalMatchDraft>
