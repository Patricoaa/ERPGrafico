"use client"

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { settingsApi } from "../api/settingsApi"
import { toast } from "sonner"
import { useRealtime } from '@/features/realtime'
import { staleTime } from '@/lib/query-config'
export const GROUPS_QUERY_KEY = ['groups']

export function useGroups() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const { data: groups = [], isLoading, isError, error, refetch } = useQuery({
        queryKey: GROUPS_QUERY_KEY,
        queryFn: settingsApi.getGroups,
        staleTime: staleTime.slow,
    })

    const deleteMutation = useMutation({
        mutationFn: (id: number) => settingsApi.deleteGroup(id),
        onSuccess: () => {
            markLocalMutation()
            toast.success("Grupo eliminado correctamente")
            invalidateCrossFeature(queryClient, [GROUPS_QUERY_KEY])
        },
        onError: () => {
            toast.error("Error al eliminar grupo")
        }
    })

    return {
        groups,
        loading: isLoading,
        /** The list failed to load (the error itself is reported by the API layer). */
        isError,
        error,
        refetch,
        fetchGroups: () => invalidateCrossFeature(queryClient, [GROUPS_QUERY_KEY]),
        deleteGroup: deleteMutation.mutateAsync,
    }
}
