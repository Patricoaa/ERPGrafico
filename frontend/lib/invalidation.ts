import type { QueryClient } from '@tanstack/react-query'

/**
 * Invalidates multiple cross-feature query keys in a single call.
 * Replaces repeated inline invalidation blocks in mutation hooks.
 */
export function invalidateCrossFeature(
    queryClient: QueryClient,
    keys: Array<readonly unknown[]>
): void {
    for (const key of keys) {
        queryClient.invalidateQueries({ queryKey: key as unknown[] })
    }
}

/**
 * Invalidates the drawer details loaded by id (`useRecordById`: `[endpoint, String(id)]`, ADR-0170).
 * After a delete, pass `deletedId`: its detail is left alone, because refetching it would 404 while the
 * record tab is still mounted and show a false «No encontrado».
 */
export function invalidateRecordDetails(queryClient: QueryClient, endpoint: string, deletedId?: number | null): void {
    queryClient.invalidateQueries({
        queryKey: [endpoint],
        predicate: deletedId == null ? undefined : (query) => query.queryKey[1] !== String(deletedId),
    })
}
