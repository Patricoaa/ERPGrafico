"use client"

// useProducts Hook
// Manages product data, search, filtering, and fetching

import { useState, useEffect, useMemo, useCallback } from 'react'
import { usePOS } from '../contexts/POSProvider'
import { posApi } from '../api/posApi'
import type { Product, StockLimits, Category } from '../types'
import { toast } from 'sonner'
import { useRealtime, useEntitySubscription } from '@/features/realtime'

import { useInfiniteQuery, useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { inventoryApi } from '@/features/inventory'
import { useDebounce } from '@/hooks/useDebounce'
import { POS_KEYS } from './queryKeys'
import { staleTime } from '@/lib/query-config'

const EMPTY_ARRAY: Product[] = []

const PAGE_SIZE = 100

/** Lo que leen la tarjeta, el carrito, el cálculo de stock y el cobro; el resto no viaja (ADR-0274). */
const POS_PRODUCT_FIELDS = [
    'id', 'code', 'internal_code', 'barcodes', 'name', 'variant_display_name', 'category', 'category_name',
    'product_type', 'image_thumbnail', 'is_active', 'is_favorite', 'uom', 'uom_name', 'sale_uom', 'sale_uom_name',
    'effective_price', 'list_price_gross', 'min_variant_price_gross', 'price_mode',
    'current_stock', 'qty_available', 'track_inventory', 'can_be_sold',
    'has_variants', 'parent_template', 'variants_count', 'variant_axis_label', 'attribute_values_data', 'variants_qty_available',
    'has_bom', 'has_active_bom', 'allows_immediate_delivery', 'manufacturable_quantity',
]

export function useProducts() {
    const queryClient = useQueryClient()
    const {
        setProducts: setGlobalProducts,
        setLoading
    } = usePOS()
    const { markLocalMutation } = useRealtime()

    useEntitySubscription('inventory.product', [
        POS_KEYS.products.all,
    ])

    useEntitySubscription('inventory.productcategory', [
        POS_KEYS.categories.all,
    ])

    useEntitySubscription('inventory.uom', [
        POS_KEYS.uoms.all,
    ])

    const [searchTerm, setSearchTerm] = useState("")
    const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null)
    const [limits, setLimits] = useState<StockLimits>({})

    const debouncedSearchTerm = useDebounce(searchTerm, 300)

    // 1. Fetch Products with React Query (Shared Cache)
    const { data, isLoading: loadingProducts, hasNextPage, isFetchingNextPage, fetchNextPage } = useInfiniteQuery({
        queryKey: POS_KEYS.products.catalog({ search: debouncedSearchTerm, category: selectedCategoryId ?? undefined }),
        queryFn: ({ pageParam }) => inventoryApi.getProducts({
            is_active: true,
            can_be_sold: true,
            search: debouncedSearchTerm || undefined,
            category: selectedCategoryId ?? undefined,
            page: pageParam,
            page_size: PAGE_SIZE,
            fields: POS_PRODUCT_FIELDS.join(','),
        }),
        initialPageParam: 1,
        getNextPageParam: (last) => (last.hasNextPage ? last.pageIndex + 1 : undefined),
        staleTime: staleTime.stable,
    })
    const products = useMemo(() => {
        if (!data) return EMPTY_ARRAY
        // Un producto nuevo corre las páginas y puede repetir una fila en la siguiente.
        const byId = new Map<number, Product>()
        for (const page of data.pages) {
            for (const product of page.results as unknown as Product[]) if (!byId.has(product.id)) byId.set(product.id, product)
        }
        return [...byId.values()]
    }, [data])

    /** La grilla llegó al final de lo cargado: trae la página siguiente, si la hay. */
    const loadMoreProducts = useCallback(() => {
        if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
    }, [hasNextPage, isFetchingNextPage, fetchNextPage])

    // Sync global state if needed (though we should ideally use React Query data directly)
    useEffect(() => {
        setGlobalProducts(products)
    }, [products, setGlobalProducts])

    // 2. Fetch Categories
    const { data: categories = [], isLoading: loadingCategories } = useQuery({
        queryKey: ['categories'],
        queryFn: async () => {
            const data = await inventoryApi.getCategories()
            return (Array.isArray(data) ? data : ((data as Record<string, unknown>).results ?? [])) as unknown as Category[]
        },
        staleTime: staleTime.session,
    })

    // 3. Fetch UoMs
    const { data: uoms = [], isLoading: loadingUoms } = useQuery({
        queryKey: ['uoms'],
        queryFn: async () => {
            const data = await posApi.getUoms({ is_active: true })
            return Array.isArray(data) ? data : ((data as { results?: unknown[] })?.results ?? [])
        },
        staleTime: staleTime.session,
    })

    // Coordinate global loading state
    useEffect(() => {
        if (!loadingProducts && !loadingCategories && !loadingUoms) setLoading(false)
    }, [loadingProducts, loadingCategories, loadingUoms, setLoading])

    const filteredProducts = useMemo(() => {
        const filtered = [...products]

        filtered.sort((a, b) => {
            const aFav = a.is_favorite
            const bFav = b.is_favorite
            if (aFav && !bFav) return -1
            if (!aFav && bFav) return 1
            return 0
        })

        return filtered
    }, [products])

    const refreshProducts = useCallback(async (silent = false) => {
        if (!silent) setLoading(true)
        try {
            await invalidateCrossFeature(queryClient, [POS_KEYS.products.all])
            if (!silent) {
                toast.success("Productos actualizados")
            }
        } catch {
            if (!silent) {
                toast.error("Error al actualizar productos")
            }
        } finally {
            if (!silent) setLoading(false)
        }
    }, [queryClient, setLoading])

    const toggleFavoriteMutation = useMutation({
        mutationFn: posApi.toggleFavorite,
        onSuccess: (data) => {
            markLocalMutation()
            const isFavorite = (data as Record<string, unknown>).is_favorite as boolean
            
            invalidateCrossFeature(queryClient, [POS_KEYS.products.all])
            
            toast.success(isFavorite ? "Añadido a favoritos" : "Eliminado de favoritos")
        },
        onError: (error: Error) => {
            console.error("Error toggling favorite:", error)
            toast.error("Error al actualizar favorito")
        }
    })
    
    const toggleFavorite = toggleFavoriteMutation.mutateAsync

    return {
        products,
        filteredProducts,
        categories,
        uoms,
        searchTerm,
        setSearchTerm,
        selectedCategoryId,
        setSelectedCategoryId,
        limits,
        setLimits,
        loadMoreProducts,
        refreshProducts,
        toggleFavorite
    }
}
