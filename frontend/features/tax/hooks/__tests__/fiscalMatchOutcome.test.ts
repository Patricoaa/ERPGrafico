import { describe, expect, it } from 'vitest'
import type { FiscalMatchChange, FiscalMatchDetail, FiscalMatchSaleDetail, FiscalMatchSearchItem } from '../../types/fiscalMatch'
import type { DraftEntry } from '../fiscalMatchDraft'
import { outcomeOf } from '../fiscalMatchOutcome'

const sale = (id: number, amount: string, paid: string | null = amount): FiscalMatchSaleDetail => ({
    id, transaction_at: '2026-11-03T12:00:00-03:00', sale_amount: amount, document_type: 33, payment_type: 'DEBIT', linked_manually: false,
    matched_movement: paid === null ? null : { id: id * 10, amount: paid, created_at: '2026-11-03T12:00:00-03:00' },
})
const doc = (id: number, amount: string) => ({ id, folio: String(id), dte_type: 33, issue_date: '2026-11-03', total_amount: amount, period: '202611' })

/** Factura de 60.000: 50.000 con tarjeta (30.000 ya unidos) y 10.000 por transferencia. */
const group: FiscalMatchDetail = {
    id: 1, direction: 'sale', status: 'MISSING_EXTERNAL', status_display: '', erp_state: 'MATCHED', tuu_state: 'MISSING', rcv_state: 'MATCHED',
    dte_type: 33, issue_date: '2026-11-03', erp_amount: '60000.00', tuu_amount: '30000.00', rcv_amount: '60000.00', tuu_expected_amount: '50000.00',
    invoice: { id: 7, display_id: 'FAC-1', dte_type: 'FACTURA', number: '1', status: 'POSTED', total: '60000.00', date: '2026-11-03' },
    terminal_sales: [sale(1, '30000.00')], rcv_documents: [doc(5, '60000.00')],
    notice: '', closed_period_alert: false, issue_error: '', counterparty_rut: '', fiscal_period: '202611', rcv_linked_manually: false,
    issue_attempted_at: null, evaluated_at: null,
}
const orphan: FiscalMatchDetail = {
    ...group, status: 'MISSING_ERP', erp_state: 'MISSING', erp_amount: null, invoice: null, tuu_expected_amount: null, tuu_state: 'MATCHED',
    terminal_sales: [sale(1, '30000.00', null)], rcv_documents: [],
}
const item = (over: Partial<FiscalMatchSearchItem>): FiscalMatchSearchItem => ({
    id: 99, kind: '', label: 'X', counterparty: '', date: '2026-11-03', amount: '20000.00', score: 100, warnings: [], ...over,
})
const link = (change: Omit<FiscalMatchChange, 'op' | 'id'>, over: Partial<FiscalMatchSearchItem> = {}): DraftEntry => ({ change: { op: 'link', id: 99, ...change }, item: item(over) })
const unlink = (part: FiscalMatchChange['part'], id: number): DraftEntry => ({ change: { op: 'unlink', part, id } })
const movement = (amount: string) => [{ id: 20, amount, created_at: '', method: 'Tarjeta', same_amount: true }]
const status = (entries: DraftEntry[], g = group) => outcomeOf(entries, g).status

describe('outcomeOf', () => {
    it('sin cambios repite el estado del grupo y compara TUU con lo esperado', () => {
        const { status: current, parts } = outcomeOf([], group)
        expect(current).toBe('MISSING_EXTERNAL')
        expect(parts.tuu).toMatchObject({ amount: 30000, expected: 50000 })
        expect(parts.rcv).toMatchObject({ amount: 60000, expected: 60000 })
    })

    it('completar lo esperado de TUU cuadra aunque no llegue al total', () => {
        expect(status([link({ part: 'tuu', movement: 20 }, { compatible_movements: movement('20000.00') })])).toBe('MATCHED')
    })

    it('una venta de otro monto que su pago queda con advertencias', () => {
        expect(status([link({ part: 'tuu', movement: 20 }, { amount: '19900.00', compatible_movements: movement('20000.00') })])).toBe('DIFF')
    })

    it('sin pago elegido o con pagos por cubrir, sigue faltando', () => {
        expect(status([link({ part: 'tuu', movement: null })])).toBe('MISSING_EXTERNAL')
        expect(status([unlink('tuu', 1)])).toBe('MISSING_EXTERNAL')
    })

    it('RCV de una factura: otro monto u otro RUT avisan; otro día, no', () => {
        const paid = { ...group, tuu_state: 'MATCHED' as const, rcv_state: 'MISSING' as const, rcv_documents: [] }
        const rcv = (over: Partial<FiscalMatchSearchItem>) => status([link({ part: 'rcv' }, { amount: '60000.00', ...over })], paid)
        expect(rcv({})).toBe('MATCHED')
        expect(rcv({ amount: '59500.00' })).toBe('DIFF')
        expect(rcv({ warnings: [{ code: 'OTHER_RUT', label: '', blocking: false }] })).toBe('DIFF')
        expect(rcv({ warnings: [{ code: 'OTHER_DAY', label: '', blocking: false }] })).toBe('MATCHED')
    })

    it('RCV de una boleta: también cuadra con el monto de TUU', () => {
        const boleta = { ...group, dte_type: 39, tuu_state: 'MATCHED' as const, rcv_state: 'MISSING' as const, rcv_documents: [], tuu_expected_amount: '30000.00' }
        expect(status([link({ part: 'rcv' }, { amount: '30000.00' })], boleta)).toBe('MATCHED')
    })

    it('un registro del SII que viaja con la venta no trae su monto: se evalúa al guardar', () => {
        const { status: next, parts } = outcomeOf([link({ part: 'tuu', movement: 20 }, { compatible_movements: movement('20000.00'), carried_rcv: [{ id: 8, folio: '8' }] })], group)
        expect(next).toBeNull()
        expect(parts.rcv.expected).toBeNull()
    })

    it('huérfano con documento elegido: solo afirma las diferencias seguras', () => {
        const erp = (paid: string) => link({ part: 'erp', payments: { 1: 20 } }, { amount: '30000.00', payments_by_sale: { 1: movement(paid) } })
        expect(status([erp('30000.00')], orphan)).toBeNull()
        expect(status([erp('28000.00')], orphan)).toBe('DIFF')
    })

    it('un grupo excluido o ambiguo conserva su estado', () => {
        expect(status([unlink('tuu', 1)], { ...group, status: 'EXCLUDED' })).toBe('EXCLUDED')
        expect(status([unlink('tuu', 1)], { ...group, status: 'AMBIGUOUS', rcv_state: 'AMBIGUOUS' })).toBe('AMBIGUOUS')
    })
})
