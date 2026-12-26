"use client"

/** `VariantSelectorModal` con las reglas del POS: sesión de caja, existencias y máximo que se puede vender. */
import React, { useCallback, useMemo } from 'react'
import { VariantSelectorModal } from '@/components/selectors/ProductGridPicker'
import { variantBlockReason } from '@/features/pos/utils/product-availability'
import type { Product, Variant, CartItem } from '../types'
import type { BaseProduct, ProductCategory } from '@/features/inventory'


export interface POSVariantSelectorModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    product: Product | null
    onSelect: (variant: Variant) => void
    /** Línea del carrito cuya variante se cambia: lo que ya consume no cuenta contra las demás. */
    editingItem?: CartItem | null
    calculateMaxQty: (product: Variant, cartItemId?: string) => Promise<number>
    /** Categorías del catálogo, para heredar su icono cuando la variante no tiene imagen. */
    categories?: ProductCategory[]
}

export function POSVariantSelectorModal({
    open,
    onOpenChange,
    product,
    onSelect,
    editingItem,
    calculateMaxQty,
    categories
}: POSVariantSelectorModalProps) {
    // Pass the session ID to filter active/session specific variants if needed
    const extraParams = useMemo<Record<string, string>>(() => {
        const storedSessionId = typeof window !== 'undefined' ? localStorage.getItem('shared_pos_session_id') : null
        return { can_be_sold: 'true', ...(storedSessionId ? { pos_session_id: storedSessionId } : {}) }
    }, [])

    const editingItemId = editingItem?.cartItemId
    const getVariantLimit = useCallback(async (v: BaseProduct) => {
        // Safe cast as we know in this context it's a POS variant
        return await calculateMaxQty(v as Variant, editingItemId)
    }, [calculateMaxQty, editingItemId])

    const handleSelect = useCallback((v: BaseProduct) => {
        onSelect(v as Variant)
    }, [onSelect])

    return (
        <VariantSelectorModal
            open={open}
            onOpenChange={onOpenChange}
            product={product}
            onSelect={handleSelect}
            variantBlockReason={(v, limit) => variantBlockReason(v as Product, limit)}
            currentVariantId={editingItem?.id}
            getVariantLimit={getVariantLimit}
            extraApiParams={extraParams}
            categories={categories}
        />
    )
}
