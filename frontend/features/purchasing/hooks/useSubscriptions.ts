import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '@/lib/api'
import { useRealtime } from '@/features/realtime'
import { PRODUCTS_KEYS } from '@/features/inventory'
import type { FilterState } from '@/components/shared'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { staleTime } from '@/lib/query-config'

/** Contrato recurrente (ADR-0215): todo sale del contrato, no del producto. */
export interface Subscription {
    id: number
    direction: 'PURCHASE'
    product: number
    product_name: string
    product_code: string
    supplier: number
    supplier_name: string
    supplier_id: number
    start_date: string
    end_date: string | null
    /** Inicio del próximo período sin OC generada. */
    next_period_date: string | null
    /** Día en que se genera sola la próxima OC; `null` si ya no genera. */
    next_order_date: string | null
    /** Monto neto por período; la OC le suma el IVA. */
    amount: string
    is_variable_amount: boolean
    currency: string
    status: 'ACTIVE' | 'PAUSED' | 'CANCELLED' | 'EXPIRED'
    status_display: string
    recurrence_period: string
    recurrence_display: string
    payment_day_type: 'INTERVAL' | 'FIXED_DAY' | null
    payment_day: number | null
    payment_interval_days: number | null
    renewal_notice_days: number
    default_invoice_type: 'FACTURA' | 'BOLETA' | null
    notes: string
}

/** Cuerpo del alta y la edición (la edición ignora servicio e inicio). */
export interface SubscriptionPayload {
    product: number
    supplier: number
    start_date: string
    end_date: string | null
    amount: number
    is_variable_amount: boolean
    recurrence_period: string
    payment_day_type: 'INTERVAL' | 'FIXED_DAY' | null
    payment_day: number | null
    payment_interval_days: number | null
    renewal_notice_days: number
    default_invoice_type: 'FACTURA' | 'BOLETA' | null
    notes: string
}

export const SUBSCRIPTIONS_QUERY_KEY = ['subscriptions']

export function useSubscriptions(filters?: FilterState, opts?: { productId?: number }) {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const { data: subscriptions, isLoading, isError, error, refetch } = useQuery({
        queryKey: [...SUBSCRIPTIONS_QUERY_KEY, filters, opts?.productId ?? null],
        queryFn: async (): Promise<Subscription[]> => {
            const params = new URLSearchParams()
            if (filters?.status) params.append('status', filters.status)
            if (filters?.search) params.append('search', filters.search)
            if (filters?.date_from) params.append('date_from', filters.date_from)
            if (filters?.date_to) params.append('date_to', filters.date_to)
            if (opts?.productId) params.append('product', String(opts.productId))
            const response = await api.get<{ results: Subscription[] }>('/inventory/subscriptions/', { params })
            return response.data.results
        },
        staleTime: staleTime.standard,
    })

    const invalidate = () => {
        invalidateCrossFeature(queryClient, [SUBSCRIPTIONS_QUERY_KEY, PRODUCTS_KEYS.all])
    }

    const pauseMutation = useMutation({
        mutationFn: async (id: number) => api.post(`/inventory/subscriptions/${id}/pause/`),
        onSuccess: () => { markLocalMutation(); invalidate() },
    })

    const resumeMutation = useMutation({
        mutationFn: async (id: number) => api.post(`/inventory/subscriptions/${id}/resume/`),
        onSuccess: () => { markLocalMutation(); invalidate() },
    })

    const cancelMutation = useMutation({
        mutationFn: async ({ id, atPeriodEnd }: { id: number; atPeriodEnd: boolean }) =>
            api.post(`/inventory/subscriptions/${id}/cancel/`, { at_period_end: atPeriodEnd }),
        onSuccess: () => { markLocalMutation(); invalidate() },
    })

    return {
        subscriptions: subscriptions ?? [],
        isLoading,
        /** The list failed to load (the error itself is reported by the API layer). */
        isError,
        error,
        refetch,
        pauseSubscription: pauseMutation.mutateAsync,
        resumeSubscription: resumeMutation.mutateAsync,
        cancelSubscription: cancelMutation.mutateAsync,
    }
}

/** Alta y edición del contrato desde su ficha. */
export function useSubscriptionMutations() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()
    const mutation = useMutation({
        mutationFn: async ({ id, payload }: { id: number | null; payload: SubscriptionPayload }) => {
            const response = id
                ? await api.patch<Subscription>(`/inventory/subscriptions/${id}/`, payload)
                : await api.post<Subscription>('/inventory/subscriptions/', payload)
            return response.data
        },
        onSuccess: () => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [SUBSCRIPTIONS_QUERY_KEY, PRODUCTS_KEYS.all])
        },
    })
    return { saveSubscription: mutation.mutateAsync, isSaving: mutation.isPending }
}

export interface SubscriptionStats {
    [key: string]: unknown
}

/**
 * Stats agregadas de subscriptions (counts por status, MRR, etc.).
 * Forma exacta consumida localmente por SubscriptionsView; tipo genérico
 * para no acoplar.
 */
export function useSubscriptionStats<T = SubscriptionStats>() {
    return useQuery<T>({
        queryKey: [...SUBSCRIPTIONS_QUERY_KEY, 'stats'],
        queryFn: async () => {
            const response = await api.get<T>('/inventory/subscriptions/stats/')
            // eslint-disable-next-line pagination/no-raw-response-data -- custom @action, not paginated
            return response.data
        },
        staleTime: staleTime.stable,
    })
}

/**
 * Historial completo de una suscripción (price_history, payment_history, etc.).
 * Forma local del SubscriptionHistoryModal; tipo genérico.
 */
export function useSubscriptionHistory<T = unknown>(subscriptionId: number | null | undefined) {
    return useQuery<T | null>({
        queryKey: subscriptionId
            ? [...SUBSCRIPTIONS_QUERY_KEY, 'history', subscriptionId]
            : [...SUBSCRIPTIONS_QUERY_KEY, 'history', 'noop'],
        queryFn: async () => {
            if (!subscriptionId) return null
            const response = await api.get<T>(`/inventory/subscriptions/${subscriptionId}/history/`)
            return response.data
        },
        staleTime: staleTime.standard,
        enabled: !!subscriptionId,
    })
}
