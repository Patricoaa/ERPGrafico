import type { FiscalMatchStatus, PartState } from '@/lib/fiscal-match'
import type { FiscalMatchDetail, FiscalMatchPart, FiscalMatchSearchItem } from '../types/fiscalMatch'
import type { DraftEntry } from './fiscalMatchDraft'

/**
 * Cómo quedaría el grupo si se guardara el borrador. Repite las reglas de `backend/tax/fiscal_match/states.py`
 * solo donde la ficha tiene todos los datos; donde no, responde `null` («se evalúa al guardar»): el
 * estado que vale es siempre el que devuelve el servidor.
 */

export interface PartOutcome {
    /** Suma de los registros que quedarían; `null` = sin registros. */
    amount: number | null
    /** Monto que se espera; `null` = no hay contra qué comparar. */
    expected: number | null
    state: PartState | null
}

export interface FiscalMatchOutcome {
    status: FiscalMatchStatus | null
    parts: Record<FiscalMatchPart, PartOutcome>
}

const BOLETA_TYPES = [39, 41]
const num = (v: string | null | undefined): number | null => (v == null ? null : Math.abs(Number(v)))
const total = (values: number[]): number | null => (values.length > 0 ? values.reduce((a, b) => a + b, 0) : null)

interface Sale { amount: number; paid: number | null }

/** Misma prioridad que `derive_group_status`. Un estado sin resolver solo importa si nada peor lo tapa. */
function deriveStatus(hasInvoice: boolean, parts: (PartState | null)[]): FiscalMatchStatus | null {
    if (parts.includes('AMBIGUOUS')) return 'AMBIGUOUS'
    if (parts.includes('DIFF')) return 'DIFF'
    if (parts.includes(null)) return null
    if (!hasInvoice && parts[0] === 'MISSING') return 'MISSING_ERP'
    if (parts.includes('MISSING')) return 'MISSING_EXTERNAL'
    if (parts.includes('PENDING')) return 'PENDING'
    return 'MATCHED'
}

export function outcomeOf(entries: DraftEntry[], group: FiscalMatchDetail): FiscalMatchOutcome {
    const removed = (part: FiscalMatchPart) => new Set(entries.filter(e => e.change.op === 'unlink' && e.change.part === part).map(e => e.change.id))
    const added = (part: FiscalMatchPart) => entries.filter(e => e.change.op === 'link' && e.change.part === part)
    const items = (part: FiscalMatchPart) => added(part).flatMap(e => (e.item ? [e.item] : []))
    const touched = (part: FiscalMatchPart) => entries.some(e => e.change.part === part)

    const document: FiscalMatchSearchItem | undefined = items('erp')[0]
    const erpAmount = document ? num(document.amount) : num(group.erp_amount ?? group.invoice?.total)

    const outSales = removed('tuu')
    const keptSales = group.terminal_sales.filter(s => !outSales.has(s.id))
    /** Monto del cobro que respalda la venta: el ya asociado o el elegido en el borrador. */
    const sales: Sale[] = [
        ...keptSales.map(s => {
            const chosen = entries.find(e => e.change.part === 'erp')?.change.payments?.[s.id]
            const option = document?.payments_by_sale?.[String(s.id)]?.find(m => m.id === chosen)
            return { amount: Math.abs(Number(s.sale_amount)), paid: num(option?.amount ?? s.matched_movement?.amount) }
        }),
        ...added('tuu').map(e => ({
            amount: num(e.item?.amount) ?? 0,
            paid: num(e.item?.compatible_movements?.find(m => m.id === e.change.movement)?.amount),
        })),
    ]
    const outDocs = removed('rcv')
    const docs = [
        ...group.rcv_documents.filter(d => !outDocs.has(d.id)).map(d => Math.abs(Number(d.total_amount))),
        ...items('rcv').map(i => num(i.amount) ?? 0),
    ]
    const tuuAmount = total(sales.map(s => s.amount))
    const rcvAmount = total(docs)
    // Viajan con la venta elegida, pero la búsqueda solo trae su folio.
    const carriesRcv = items('tuu').some(i => (i.carried_rcv ?? []).length > 0)
    const isBoleta = group.dte_type !== null && BOLETA_TYPES.includes(group.dte_type)
    const hasOtherPayment = (rows: Sale[]) => rows.some(s => s.paid !== null && s.paid !== s.amount)

    const tuuExpected = num(group.tuu_expected_amount)
    const rcvSilent = group.rcv_state === 'SUMMARY_ONLY' || group.rcv_state === 'NOT_APPLICABLE'
    const rcvFits = rcvAmount !== null && (rcvAmount === erpAmount || (isBoleta && rcvAmount === tuuAmount))
    const parts: Record<FiscalMatchPart, PartOutcome> = {
        erp: { amount: erpAmount, expected: null, state: group.erp_state },
        tuu: { amount: tuuAmount, expected: group.invoice ? tuuExpected : null, state: group.tuu_state },
        rcv: {
            amount: carriesRcv ? null : rcvAmount,
            expected: carriesRcv || rcvSilent || (rcvAmount === null && document) ? null : rcvFits ? rcvAmount : erpAmount,
            state: group.rcv_state,
        },
    }
    if (entries.length === 0 || group.status === 'EXCLUDED') return { status: group.status, parts }

    if (group.invoice === null) {
        if (!document) return { status: sales.length + docs.length > 0 ? group.status : null, parts }
        // El grupo del documento puede traer registros que esta ficha no conoce: solo se afirma lo seguro.
        parts.erp.state = null
        parts.tuu.state = hasOtherPayment(sales) ? 'DIFF' : null
        parts.rcv.state = !isBoleta && rcvAmount !== null && rcvAmount !== erpAmount ? 'DIFF' : null
        return { status: deriveStatus(true, [parts.erp.state, parts.tuu.state, parts.rcv.state]), parts }
    }

    parts.tuu.state = tuuState(group, sales, { touched: touched('tuu'), removes: outSales.size > 0, expected: tuuExpected, hasOtherPayment })
    if (!rcvSilent) {
        if (carriesRcv) parts.rcv.state = null
        else if (rcvAmount === null) {
            // Si había un registro, el SII ya informó ese mes: sin él, falta.
            parts.rcv.state = touched('rcv') ? 'MISSING' : group.rcv_state
        } else if (touched('rcv') || (isBoleta && touched('tuu'))) {
            const otherRut = !isBoleta && items('rcv').some(i => i.warnings.some(w => w.code === 'OTHER_RUT'))
            parts.rcv.state = rcvFits && !otherRut ? 'MATCHED' : 'DIFF'
        }
    }
    return { status: deriveStatus(true, [parts.erp.state, parts.tuu.state, parts.rcv.state]), parts }
}

function tuuState(
    group: FiscalMatchDetail,
    sales: Sale[],
    { touched, removes, expected, hasOtherPayment }: { touched: boolean; removes: boolean; expected: number | null; hasOtherPayment: (rows: Sale[]) => boolean },
): PartState | null {
    if (!touched) return group.tuu_state
    if (hasOtherPayment(sales)) return 'DIFF'
    const before = group.terminal_sales.map(s => ({ amount: Math.abs(Number(s.sale_amount)), paid: num(s.matched_movement?.amount) }))
    // Advertencia sin montos distintos: una venta unida es de otro tipo, y la ficha no sabe cuál.
    if (group.tuu_state === 'DIFF' && !hasOtherPayment(before)) return removes ? null : 'DIFF'
    if (expected === null) return 'NOT_APPLICABLE'
    const backed = sales.reduce((sum, s) => sum + (s.paid ?? 0), 0)
    if (backed >= expected) return 'MATCHED'
    // Quitar una venta deja sin respaldo un cobro cuyo día TUU ya informó.
    if (removes || group.tuu_state === 'MISSING') return 'MISSING'
    return group.tuu_state === 'PENDING' ? 'PENDING' : null
}
