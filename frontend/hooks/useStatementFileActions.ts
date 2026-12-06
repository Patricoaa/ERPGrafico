'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import api from '@/lib/api'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { showApiError } from '@/lib/errors'
import { reconciliationKeys } from '@/lib/reconciliation-keys'

/** Elimina un borrador sin trabajo de conciliación. Lo usan finance (mesa) y treasury (ficha de la cartola). */
export function useDeleteStatementMutation() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: (statementId: number) =>
            api.delete(`/treasury/statements/${statementId}/`).then(() => undefined),
        onSuccess: (_data, statementId) => {
            toast.success('Cartola eliminada')
            queryClient.removeQueries({ queryKey: reconciliationKeys.statement(statementId) })
            invalidateCrossFeature(queryClient, [reconciliationKeys.statements()])
        },
        onError: (err: Error) => showApiError(err, 'No se pudo eliminar la cartola'),
    })
}

/** Descarga el archivo original de la cartola (adjunto importado; permiso de ver la cartola en backend). */
export function useDownloadStatementFile() {
    return useMutation({
        mutationFn: async ({ statementId, fileName }: { statementId: number; fileName: string }) => {
            const res = await api.get<Blob>(`/treasury/statements/${statementId}/download/`, { responseType: 'blob' })
            const url = window.URL.createObjectURL(res.data)
            const link = document.createElement('a')
            link.href = url
            link.download = fileName
            document.body.appendChild(link)
            link.click()
            link.remove()
            window.URL.revokeObjectURL(url)
        },
        onError: (err: Error) => showApiError(err, 'No se pudo descargar el archivo original'),
    })
}
