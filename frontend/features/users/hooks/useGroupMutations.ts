"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { useRealtime } from "@/features/realtime"
import { invalidateCrossFeature } from "@/lib/invalidation"
import type { AppGroup } from "@/types/entities"
import { usersApi } from "../api/usersApi"
import { GROUP_KEYS } from "./queryKeys"

export interface SaveGroupInput {
    id: number | null
    payload: { name: string }
}

/** Grupo: guardar y eliminar. Invalidan la lista y el detalle por id del drawer (ADR-0170). */
export function useGroupMutations() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()
    const invalidate = () => {
        invalidateCrossFeature(queryClient, [GROUP_KEYS.all])
        queryClient.invalidateQueries({ queryKey: ["/core/groups"] })
    }

    const save = useMutation({
        mutationFn: ({ id, payload }: SaveGroupInput): Promise<AppGroup> =>
            id ? usersApi.updateGroup(id, payload) : usersApi.createGroup(payload),
        onSuccess: (_, { id }) => {
            markLocalMutation()
            toast.success(id ? "Grupo actualizado correctamente" : "Grupo creado correctamente")
            invalidate()
        },
    })
    const remove = useMutation({
        mutationFn: (id: number) => usersApi.deleteGroup(id),
        onSuccess: () => {
            markLocalMutation()
            toast.success("Grupo eliminado correctamente")
            invalidate()
        },
    })

    return { saveGroup: save.mutateAsync, isSaving: save.isPending, deleteGroup: remove.mutateAsync }
}
