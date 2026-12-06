import api from '@/lib/api'

export interface PeriodClosedCheck {
    is_closed: boolean
    date: string
    period_name?: string
}

/** ¿El periodo tributario (F29) de esa fecha está cerrado? */
export const checkTaxPeriodClosed = (date: string): Promise<PeriodClosedCheck> =>
    api.get<PeriodClosedCheck>(`tax/periods/check_closed/?date=${date}`).then(r => r.data)

/** ¿El periodo contable de esa fecha está cerrado? */
export const checkAccountingPeriodClosed = (date: string): Promise<PeriodClosedCheck> =>
    api.get<PeriodClosedCheck>(`tax/accounting-periods/check_closed/?date=${date}`).then(r => r.data)
