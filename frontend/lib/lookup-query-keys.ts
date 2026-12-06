/** Query keys shared by the lookup hooks in `/hooks` and the features that invalidate them. */
import { createQueryKeyFactory } from '@/lib/query-keys'

export const ACCOUNT_KEYS = {
    all: ['accounting_accounts'] as const,
    search: (search: string, isLeaf: boolean) => [...ACCOUNT_KEYS.all, 'search', { search, isLeaf }] as const,
    detail: (id: string | number) => [...ACCOUNT_KEYS.all, 'detail', id] as const,
}

export const USER_KEYS = createQueryKeyFactory('users')
export const GROUP_KEYS = createQueryKeyFactory('groups')

export const TREASURY_ACCOUNTS_KEYS = {
    all: ['treasury-accounts'] as const,
    lists: () => [...TREASURY_ACCOUNTS_KEYS.all, 'list'] as const,
    details: () => [...TREASURY_ACCOUNTS_KEYS.all, 'detail'] as const,
    detail: (id: number) => [...TREASURY_ACCOUNTS_KEYS.details(), id] as const,
}
