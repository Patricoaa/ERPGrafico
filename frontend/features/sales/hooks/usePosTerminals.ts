import { invalidateCrossFeature } from '@/lib/invalidation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { treasuryApi, TERMINALS_KEYS } from '@/features/treasury'
import { useRealtime } from '@/features/realtime'
import type { Terminal, TerminalCreatePayload, TerminalUpdatePayload } from '@/features/treasury'
import { staleTime } from '@/lib/query-config'

export { TERMINALS_KEYS }

interface UsePosTerminalsReturn {
    terminals: Terminal[]
    refetch: () => Promise<unknown>
    toggleActive: (terminal: Pick<Terminal, 'id' | 'is_active'>) => Promise<void>
    /** Creates (no id) or updates a terminal; the drawer reports the outcome. */
    saveTerminal: (args: { id?: number; payload: TerminalCreatePayload | TerminalUpdatePayload }) => Promise<void>
    deleteTerminal: (terminal: Terminal) => Promise<void>
    isLoading: boolean
    isError: boolean
}

export function usePosTerminals(): UsePosTerminalsReturn {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const { data: terminals, isLoading, isError, refetch } = useQuery({
        queryKey: TERMINALS_KEYS.lists(),
        queryFn: treasuryApi.getTerminals,
        staleTime: staleTime.stable,
    })

    const invalidate = () => invalidateCrossFeature(queryClient, [TERMINALS_KEYS.lists(), TERMINALS_KEYS.details()])
    // Detail loaded by id for the drawer (useRecordById, ADR-0170): only this terminal's.
    const invalidateOne = (id: number) => {
        invalidateCrossFeature(queryClient, [TERMINALS_KEYS.lists()])
        queryClient.invalidateQueries({ queryKey: ['/treasury/pos-terminals', String(id)] })
    }

    const toggleActiveMutation = useMutation({
        mutationFn: async (terminal: Pick<Terminal, 'id' | 'is_active'>) => {
            const payload: TerminalUpdatePayload = {
                is_active: !terminal.is_active
            }
            return treasuryApi.updateTerminal(terminal.id, payload)
        },
        onSuccess: (_, terminal) => {
            markLocalMutation()
            toast.success(terminal.is_active ? 'Caja POS desactivada' : 'Caja POS activada')
            invalidateOne(terminal.id)
        },
        onError: () => {
            toast.error('Error al actualizar la caja POS')
        }
    })

    const saveMutation = useMutation({
        mutationFn: ({ id, payload }: { id?: number; payload: TerminalCreatePayload | TerminalUpdatePayload }) =>
            id ? treasuryApi.updateTerminal(id, payload as TerminalUpdatePayload) : treasuryApi.createTerminal(payload as TerminalCreatePayload),
        onSuccess: (_, { id }) => {
            markLocalMutation()
            if (id) invalidateOne(id)
            else invalidateCrossFeature(queryClient, [TERMINALS_KEYS.lists()])
        },
    })

    const deleteMutation = useMutation({
        mutationFn: async (terminal: Terminal) => {
            return treasuryApi.deleteTerminal(terminal.id)
        },
        onSuccess: () => {
            markLocalMutation()
            toast.success('Caja POS eliminada correctamente')
            invalidate()
        },
        onError: (err: Error & { response?: { data?: { error?: string } } }) => {
            const errorMsg = err.response?.data?.error || 'Error al eliminar la caja POS'
            toast.error(errorMsg)
        }
    })

    return {
        terminals: terminals ?? [],
        refetch,
    toggleActive: async (terminal: Pick<Terminal, 'id' | 'is_active'>) => { await toggleActiveMutation.mutateAsync(terminal); },
    saveTerminal: async (args) => { await saveMutation.mutateAsync(args); },
    deleteTerminal: async (terminal: Terminal) => { await deleteMutation.mutateAsync(terminal); },
        isLoading,
        /** The list failed to load (the error itself is reported by the API layer). */
        isError,
    }
}
