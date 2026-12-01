"use client"

import { Banner, Drawer, SkeletonShell } from "@/components/shared"
import { formDrawerWidth } from "@/lib/form-widths"
import { useRecordById } from "@/hooks/useRecordById"
import { type ProductInitialData } from "@/types/forms"
import { ProductDrawer } from "./ProductDrawer"

interface ProductDrawerByIdProps {
    id: number
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess?: () => void
}

/**
 * Ficha de producto abierta solo con su id (enlaces desde documentos, ADR-0083): carga el
 * detalle (con `edit_lock`, ADR-0170) y abre `ProductDrawer`. La clave `["/inventory/products", id]`
 * es la que invalidan las mutaciones del producto.
 */
export function ProductDrawerById({ id, open, onOpenChange, onSuccess }: ProductDrawerByIdProps) {
    const { record, isError, isPlaceholderData } = useRecordById<ProductInitialData>("/inventory/products", id)
    if (record) {
        return (
            <ProductDrawer
                open={open}
                onOpenChange={onOpenChange}
                initialData={record}
                recordPending={isPlaceholderData}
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
