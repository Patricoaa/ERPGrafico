"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { useRealtime } from "@/features/realtime"
import { invalidateCrossFeature } from "@/lib/invalidation"
import { usersApi } from "../api/usersApi"
import { USER_KEYS } from "./queryKeys"

export interface SaveUserInput {
    id: number | null
    payload: Record<string, unknown>
}

/** Usuario: guardar. Invalida la lista y solo el detalle por id del drawer (ADR-0170). */
export function useUserMutations() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const save = useMutation({
        mutationFn: ({ id, payload }: SaveUserInput) => (id ? usersApi.updateUser(id, payload) : usersApi.createUser(payload)),
        onSuccess: (result, { id }) => {
            markLocalMutation()
            toast.success(id ? "Usuario actualizado" : "Usuario creado")
            if (result.sod_warnings && result.sod_warnings.length > 0) {
                const labels = result.sod_warnings.map((w) => w.label).join(", ")
                toast.warning(`Conflictos de segregación detectados: ${labels}`, { duration: 8000 })
            }
            invalidateCrossFeature(queryClient, [USER_KEYS.all])
            if (id) {
                queryClient.invalidateQueries({ queryKey: ["/core/users", String(id)] })
                queryClient.invalidateQueries({ queryKey: USER_KEYS.detail(id) })
            }
        },
    })
    return { saveUser: save.mutateAsync, isSaving: save.isPending }
}
