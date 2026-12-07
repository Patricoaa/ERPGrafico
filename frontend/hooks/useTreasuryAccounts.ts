import { useQuery } from '@tanstack/react-query'
import api from '@/lib/api'
import { TREASURY_ACCOUNTS_KEYS } from '@/lib/lookup-query-keys'

export interface TreasuryAccount {
    id: number
    name: string
    code: string
    account_type: 'CASH' | 'BANK'
    allows_cash: boolean
    allows_card: boolean
    allows_transfer: boolean
    allows_check: boolean
    currency: string
    current_balance?: number
}

export type PaymentContext = 'POS' | 'GENERAL'

export interface UseTreasuryAccountsOptions {
    context: PaymentContext
    terminalId?: number
    paymentMethod?: 'CASH' | 'CARD' | 'TRANSFER' | 'CHECK'
    enabled?: boolean
    excludeId?: number
}

export function useTreasuryAccounts(options: UseTreasuryAccountsOptions) {
    const { context, terminalId, paymentMethod, enabled = true, excludeId } = options

    const isValid = context === 'GENERAL' || (context === 'POS' && !!terminalId)

    const query = useQuery({
        queryKey: [...TREASURY_ACCOUNTS_KEYS.lists(), { context, terminalId, paymentMethod, excludeId }],
        queryFn: async ({ signal }) => {
            let fetchedAccounts: TreasuryAccount[]

            if (context === 'POS') {
                const endpoint = `/treasury/pos-terminals/${terminalId}/available_accounts/`
                const params: Record<string, unknown> = paymentMethod ? { payment_method: paymentMethod } : {}
                if (excludeId) params.exclude_id = excludeId

                const res = await api.get<TreasuryAccount[]>(endpoint, { params, signal })
                fetchedAccounts = res.data
            } else {
                const params: Record<string, unknown> = {}
                if (excludeId) params.exclude_id = excludeId

                const res = await api.get<TreasuryAccount[] | { results?: TreasuryAccount[] }>('/treasury/accounts/', { params, signal })
                const allAccounts = Array.isArray(res.data) ? res.data : (res.data.results ?? [])

                fetchedAccounts = allAccounts.filter((acc) =>
                    acc.allows_cash || acc.allows_card || acc.allows_transfer || acc.allows_check
                )

                if (paymentMethod) {
                    fetchedAccounts = fetchedAccounts.filter((acc: TreasuryAccount & { allows_check: boolean }) => {
                        if (paymentMethod === 'CASH') return acc.allows_cash
                        if (paymentMethod === 'CARD') return acc.allows_card
                        if (paymentMethod === 'TRANSFER') return acc.allows_transfer
                        if (paymentMethod === 'CHECK') return acc.allows_check
                        return false
                    })
                }
            }

            return fetchedAccounts
        },
        enabled: enabled && isValid,
        staleTime: 5 * 60 * 1000, // 5 min
    })

    return {
        accounts: query.data ?? [],
        loading: query.isLoading,
        error: query.error ? (query.error instanceof Error ? query.error.message : 'Error al cargar cuentas de tesorería') : null,
        refetch: query.refetch,
    }
}
