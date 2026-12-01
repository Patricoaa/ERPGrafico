import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { invalidateCrossFeature } from '@/lib/invalidation'
import api from '@/lib/api'
import { toast } from 'sonner'
import { useRealtime } from '@/features/realtime'
import { staleTime } from '@/lib/query-config'

export interface Attribute {
    id: number
    name: string
    code: string
    value_type: 'text' | 'number' | 'date' | 'boolean'
    is_required: boolean
    is_active: boolean
    values?: AttributeValue[]
}

export interface AttributeValue {
    id: number
    attribute: number
    value: string
    code: string
    extra_price: number | string
}

export interface AttributeFilters {
    search?: string
    is_active?: string
}

export const ATTRIBUTES_QUERY_KEY = ['inventoryAttributes']

export function useAttributes({ filters }: { filters?: AttributeFilters } = {}) {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const { data: attributes, isLoading, isError, refetch } = useQuery({
        queryKey: [...ATTRIBUTES_QUERY_KEY, filters],
        queryFn: async (): Promise<Attribute[]> => {
            const [attrRes, valRes] = await Promise.all([
                api.get<Attribute[]>("/inventory/attributes/", { params: filters }),
                api.get<AttributeValue[]>("/inventory/attribute-values/")
            ])

            const attrs = attrRes.data
            const vals = valRes.data

            // Agrupa los valores por atributo una sola vez: O(a + v), no O(a·v).
            const valuesByAttribute = new Map<number, AttributeValue[]>()
            for (const value of vals) {
                const bucket = valuesByAttribute.get(value.attribute)
                if (bucket) bucket.push(value)
                else valuesByAttribute.set(value.attribute, [value])
            }
            return attrs.map((attr: Attribute) => ({
                ...attr,
                values: valuesByAttribute.get(attr.id) ?? []
            }))
        },
        staleTime: staleTime.reference, // 15 min — datos de configuración
    })

    const invalidate = () => {
        invalidateCrossFeature(queryClient, [ATTRIBUTES_QUERY_KEY])
        // Detail loaded by id for the drawer (useRecordById, ADR-0170).
        queryClient.invalidateQueries({ queryKey: ['/inventory/attributes'] })
    }

    const saveAttributeMutation = useMutation({
        mutationFn: async ({ id, payload }: { id: number | null, payload: Partial<Attribute> }) => {
            const res = id !== null
                ? await api.patch(`/inventory/attributes/${id}/`, payload)
                : await api.post('/inventory/attributes/', payload)
            return res.data as Attribute
        },
        onSuccess: (_, vars) => {
            markLocalMutation()
            toast.success(vars.id === null ? 'Atributo creado' : 'Atributo actualizado')
            invalidate()
        },
    })

    const deleteMutation = useMutation({
        mutationFn: async (id: number) => api.delete(`/inventory/attributes/${id}/`),
        onSuccess: () => {
            markLocalMutation()
            invalidate()
        },
    })

    /** Archivo pattern: PATCH is_active (hard delete blocked server-side with 405). */
    const archiveMutation = useMutation({
        mutationFn: async ({ id, is_active }: { id: number; is_active: boolean }) => {
            const res = await api.patch(`/inventory/attributes/${id}/`, { is_active })
            return res.data as Attribute
        },
        onSuccess: () => {
            markLocalMutation()
            invalidate()
        },
    })

    const createValueMutation = useMutation({
        mutationFn: async ({ attribute, value }: { attribute: number, value: string }) => {
            const res = await api.post('/inventory/attribute-values/', { attribute, value })
            return res.data as AttributeValue & { value: string }
        },
        onSuccess: () => {
            markLocalMutation()
            // Invalidación amplia: el join de attributes + values se recompone
            // de cero porque useAttributes une los dos endpoints en su queryFn.
            invalidate()
        },
    })

    const deleteValueMutation = useMutation({
        mutationFn: async (id: number) => api.delete(`/inventory/attribute-values/${id}/`),
        onSuccess: () => {
            markLocalMutation()
            invalidate()
        },
    })

    return {
        attributes: attributes ?? [],
        isLoading,
        /** The list failed to load (the error itself is reported by the API layer). */
        isError,
        refetch,
        saveAttribute: saveAttributeMutation.mutateAsync,
        isSaving: saveAttributeMutation.isPending,
        deleteAttribute: deleteMutation.mutateAsync,
        isDeleting: deleteMutation.isPending,
        archiveAttribute: archiveMutation.mutateAsync,
        createAttributeValue: createValueMutation.mutateAsync,
        isCreatingValue: createValueMutation.isPending,
        deleteAttributeValue: deleteValueMutation.mutateAsync,
        isDeletingValue: deleteValueMutation.isPending,
    }
}
