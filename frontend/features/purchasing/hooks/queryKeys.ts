import type { OrderFilters } from '../api/purchasingApi'
import { createQueryKeyFactory } from '@/lib/query-keys'
import { PURCHASING_ROOT_KEY } from '@/lib/query-roots'

const _purchasing = createQueryKeyFactory(PURCHASING_ROOT_KEY[0])
export const PURCHASING_KEYS = {
    ..._purchasing,
    orders: () => [..._purchasing.all, 'orders'] as const,
    receipts: (filters?: Record<string, unknown>) => [..._purchasing.all, 'receipts', { filters }] as const,
    receipt: (id: number) => [..._purchasing.all, 'receipt', id] as const,
    notes: (filters?: Record<string, unknown>) => [..._purchasing.all, 'notes', { filters }] as const,
    checkoutWarehouse: (id: string) => [..._purchasing.all, 'checkoutWarehouse', id] as const,
    orderAnalytics: (filters: OrderFilters | undefined, granularity: string) => [..._purchasing.all, 'orders', 'analytics', { filters, granularity }] as const,
}
