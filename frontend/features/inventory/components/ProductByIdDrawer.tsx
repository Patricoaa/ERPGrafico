"use client"

import { Banner, Drawer, RecordLoading } from "@/components/shared"
import { formDrawerWidth } from "@/lib/form-widths"
import { type ProductInitialData } from "@/types/forms"
import { useProduct } from "../hooks/useProducts"
import { ProductDrawer } from "./ProductDrawer"

interface ProductDrawerByIdProps {
    id: number
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess?: () => void
}

/**
 * Ficha de producto abierta solo con su id (enlaces desde documentos, ADR-0083): carga el
 * detalle (con `edit_lock`, ADR-0170) y abre `ProductDrawer`. `useProduct` usa `PRODUCTS_KEYS.detail`,
 * que se invalida con cualquier escritura de productos, movimientos o pedidos.
 */
export function ProductByIdDrawer({ id, open, onOpenChange, onSuccess }: ProductDrawerByIdProps) {
    const { product, isError } = useProduct(id)
    if (product) {
        return (
            <ProductDrawer
                open={open}
                onOpenChange={onOpenChange}
                initialData={product as unknown as ProductInitialData}
                onSuccess={() => onSuccess?.()}
            />
        )
    }
    if (!isError) return open ? <RecordLoading label="producto" /> : null
    return (
        <Drawer open={open} onOpenChange={onOpenChange} side="left" title="Producto" defaultSize={formDrawerWidth("master", true)}>
            <Banner tone="destructive" bleed="none" className="mt-6">No se pudo cargar el producto.</Banner>
        </Drawer>
    )
}
