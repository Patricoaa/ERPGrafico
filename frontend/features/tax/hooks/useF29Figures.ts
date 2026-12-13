import { useQuery } from '@tanstack/react-query'
import { taxApi } from '../api/taxApi'
import { TAX_KEYS } from './queryKeys'
import type { TaxDeclaration } from '../types'

type DeclarationFigures = TaxDeclaration & {
    vat_debit?: number | string
    vat_credit?: number | string
    total_amount_due?: number | string
}

export interface F29Figures {
    vatDebit: number
    vatCredit: number
    carryforward: number
    /** PPM, withholdings and other manual charges; unknown until the F29 is declared. */
    otherCharges: number | null
    total: number
}

/**
 * Figures of a month's F29: the registered declaration when there is one, otherwise the proposal
 * computed from the month's documents (a read, despite being a POST).
 */
export function useF29Figures(year: number, month: number, isDeclared: boolean) {
    const params = { tax_period__year: year, tax_period__month: month }
    const declared = useQuery({
        queryKey: TAX_KEYS.declarations.list(params),
        queryFn: () => taxApi.getDeclarations(params),
        enabled: isDeclared,
        staleTime: 0,
    })
    const proposal = useQuery({
        queryKey: TAX_KEYS.declarations.calculate(year, month),
        queryFn: () => taxApi.calculateDeclaration({ year, month }),
        enabled: !isDeclared,
        staleTime: 0,
    })

    let figures: F29Figures | null = null
    if (isDeclared) {
        const record = (declared.data?.results?.[0] ?? null) as DeclarationFigures | null
        if (record) {
            const vatDebit = Number(record.vat_debit ?? 0)
            const vatCredit = Number(record.vat_credit ?? 0)
            const carryforward = Number(record.vat_credit_carryforward ?? 0)
            const total = Number(record.total_amount_due ?? 0)
            const otherCharges = [
                record.ppm_amount, record.withholding_tax, record.second_category_tax,
                record.loan_retention, record.ila_tax, record.vat_withholding, record.vat_correction_amount,
            ].reduce<number>((sum, value) => sum + Number(value ?? 0), 0)
            figures = { vatDebit, vatCredit, carryforward, otherCharges, total }
        }
    } else if (proposal.data) {
        const vatDebit = Number(proposal.data.vat_debit ?? 0)
        const vatCredit = Number(proposal.data.vat_credit ?? 0)
        const carryforward = Number(proposal.data.vat_credit_carryforward ?? 0)
        figures = { vatDebit, vatCredit, carryforward, otherCharges: null, total: Math.max(vatDebit - vatCredit - carryforward, 0) }
    }

    const active = isDeclared ? declared : proposal
    return { figures, isLoading: active.isLoading, isError: active.isError, refetch: active.refetch }
}
