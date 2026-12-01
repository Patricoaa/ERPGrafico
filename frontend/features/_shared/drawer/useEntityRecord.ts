"use client"

import { useRecordById } from "@/hooks/useRecordById"

/**
 * Loads an entity drawer's record detail (ADR-0170): the list row is the placeholder, so the drawer
 * paints at once, and `pending` stays true until the detail (with `edit_lock`) arrives.
 */
export function useEntityRecord<T>(endpoint: string, id: number | null, placeholder?: T) {
    const { record, isLoading, isError, isPlaceholderData } = useRecordById<T>(endpoint, id, placeholder ? { placeholderData: placeholder } : undefined)
    return { record, pending: !!id && (isLoading || isPlaceholderData), isError }
}
