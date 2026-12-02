"use client"

import { Banner, Drawer, SkeletonShell } from "@/components/shared"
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
export function ProductDrawerById({ id, open, onOpenChange, onSuccess }: ProductDrawerByIdProps) {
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
    return (
        <Drawer open={open} onOpenChange={onOpenChange} side="left" title="Producto" defaultSize={formDrawerWidth("master", true)} mode="view">
            {isError
                ? <Banner tone="destructive" bleed="none" className="mt-6">No se pudo cargar el producto.</Banner>
                : <SkeletonShell isLoading ariaLabel="Cargando producto" className="h-40 m-6 rounded-md bg-muted" />}
        </Drawer>
    )
}
