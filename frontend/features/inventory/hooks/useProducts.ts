import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { inventoryApi } from '../api/inventoryApi'
import { useRealtime } from '@/features/realtime'
import type { ProductFilters, ProductUpdatePayload } from '../types'
import type { ProductCapabilities } from '../analytics/productAnalyticsRegistry'
import { BOMS_QUERY_KEY, PRODUCTS_KEYS, PRODUCTS_QUERY_KEY, VARIANT_LISTS_QUERY_KEY, VARIANTS_QUERY_KEY } from './queryKeys'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { staleTime } from '@/lib/query-config'

// Re-export for backward compatibility with external consumers that still
// import the flat constant directly (production/useBOMs, usePricingRules).
export { PRODUCTS_QUERY_KEY, PRODUCTS_KEYS }

interface UseProductsProps {
    filters?: ProductFilters
    page?: number
    page_size?: number
    /** `false` while the list is grouped on the server (ADR-0158 §7). */
    enabled?: boolean
}

export function useProducts({ filters, page = 1, page_size = 50, enabled = true }: UseProductsProps = {}) {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const activeFilters = { ...filters, page, page_size }

    const query = useQuery({
        queryKey: PRODUCTS_KEYS.list(activeFilters),
        queryFn: () => inventoryApi.getProducts(activeFilters),
        staleTime: staleTime.stable,
        enabled,
        placeholderData: (prev) => prev,
    })

    const products = query.data?.results ?? []
    const showSkeleton = query.isLoading && !products.length
    const isRefetching = query.isFetching && !showSkeleton
    const refetch = query.refetch

    const invalidateProductsAndBoms = (id?: number | null) => {
        invalidateCrossFeature(queryClient, [PRODUCTS_KEYS.all, BOMS_QUERY_KEY, VARIANT_LISTS_QUERY_KEY, VARIANTS_QUERY_KEY])
        // Detail loaded by id for the drawer (useRecordById, ADR-0170): only this product's.
        if (id) queryClient.invalidateQueries({ queryKey: ['/inventory/products', String(id)] })
    }

    const updateProductMutation = useMutation({
        mutationFn: async ({ id, payload }: { id: number, payload: ProductUpdatePayload }) =>
            inventoryApi.updateProduct(id, payload),
        onSuccess: (_, { id }) => {
            markLocalMutation()
            invalidateProductsAndBoms(id)
        },
    })

    const saveProductMutation = useMutation({
        mutationFn: async ({ id, payload }: { id: number | null, payload: ProductUpdatePayload | FormData }) =>
            inventoryApi.saveProduct(id, payload),
        onSuccess: (_, vars) => {
            markLocalMutation()
            toast.success(vars.id === null ? 'Producto creado' : 'Producto actualizado')
            invalidateProductsAndBoms(vars.id)
        },
        // Sin onError genérico aquí — el caller (ProductForm) muestra errores
        // de validación con showApiError, que es más rico que un toast plano.
        // Si mutateAsync rechaza, el .catch() del caller toma el control.
    })

    const deleteProductMutation = useMutation({
        mutationFn: async (id: number) => inventoryApi.deleteProduct(id),
        onSuccess: () => {
            markLocalMutation()
            toast.success('Producto eliminado')
            invalidateProductsAndBoms()
        },
        onError: (e: Error) => {
            toast.error(`Error al eliminar el producto: ${e.message}`)
        },
    })

    const generateVariantsMutation = useMutation({
        mutationFn: async ({ templateId, selection }: {
            templateId: number
            selection: Array<{ attribute: number, values: number[] }>
        }) => inventoryApi.generateVariants(templateId, selection),
        onSuccess: (_, { templateId }) => {
            markLocalMutation()
            // Genera N nuevos productos hijos — invalida lista, detalle y BOMs.
            // También invalida las queries de variants (parent_template-filtradas).
            invalidateCrossFeature(queryClient, [PRODUCTS_KEYS.all, BOMS_QUERY_KEY, VARIANT_LISTS_QUERY_KEY, VARIANTS_QUERY_KEY])
            queryClient.invalidateQueries({ queryKey: ['/inventory/products', String(templateId)] })
        },
    })

    /**
     * Imperative on-demand fetch del detalle. Útil para flujos donde el
     * componente necesita esperar a tener los datos antes de abrir un modal.
     * Reusa el cache de PRODUCTS_KEYS.detail(id) — no dispara red si está fresh.
     */
    const fetchProductById = (id: number) =>
        queryClient.fetchQuery({
            queryKey: PRODUCTS_KEYS.detail(id),
            queryFn: () => inventoryApi.getProduct(id),
        })

    return {
        page: query.data,
        products,
        isLoading: showSkeleton,
        isRefetching,
        /** The list failed to load (the error itself is reported by the API layer). */
        isError: query.isError,
        refetch,
        fetchProductById,
        updateProduct: updateProductMutation.mutateAsync,
        isUpdating: updateProductMutation.isPending,
        saveProduct: saveProductMutation.mutateAsync,
        isSaving: saveProductMutation.isPending,
        deleteProduct: deleteProductMutation.mutateAsync,
        isDeleting: deleteProductMutation.isPending,
        generateVariants: generateVariantsMutation.mutateAsync,
        isGeneratingVariants: generateVariantsMutation.isPending,
    }
}

/**
 * Fetch a single product by id. Returns `null` while loading or when id is null.
 * Use this in detail panels, modals and forms that need to display one product.
 */
export function useProduct(id: number | null | undefined) {
    const { data: product, isLoading, isError } = useQuery({
        queryKey: id ? PRODUCTS_KEYS.detail(id) : ['products', 'detail', 'noop'],
        queryFn: () => inventoryApi.getProduct(id as number),
        staleTime: staleTime.stable,
        enabled: !!id,
    })
    return { product: product ?? null, isLoading, isError }
}

/**
 * Capabilities of a product (which analytics tabs/blocks apply). Lightweight: does not load the
 * insights bundle, so the analytics modal can decide its tabs before any block fetches data.
 */
export function useProductCapabilities(id: number | null | undefined) {
    const { data, isLoading, isError } = useQuery<ProductCapabilities | null>({
        queryKey: id ? [...PRODUCTS_KEYS.detail(id), 'capabilities'] : ['products', 'capabilities', 'noop'],
        queryFn: async () => (id ? inventoryApi.getProductCapabilities(id) : null),
        staleTime: staleTime.stable,
        enabled: !!id,
    })
    return { capabilities: data ?? null, isLoading, isError }
}
