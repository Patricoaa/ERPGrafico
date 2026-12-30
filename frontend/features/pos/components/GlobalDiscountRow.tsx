"use client"

import { Plus, Trash2 } from "lucide-react"
import { IconButton } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { formatCurrency } from "@/lib/money"

/** `id` del botón que agrega o edita el descuento global. */
export const GLOBAL_DISCOUNT_ID = "cart-global-discount"

interface GlobalDiscountRowProps {
    amount: number
    /** Con permiso y fuera del cobro; si no, solo se muestra el descuento que haya. */
    editable: boolean
    onEdit: () => void
    onRemove: () => void
}

/** Última línea del carrito, fija bajo la lista: el descuento global se agrega, se edita y se quita aquí. */
export function GlobalDiscountRow({ amount, editable, onEdit, onRemove }: GlobalDiscountRowProps) {
    if (amount <= 0) {
        if (!editable) return null
        return (
            <div className="shrink-0 border-t border-border px-1 py-1">
                <Button type="button" variant="ghost" id={GLOBAL_DISCOUNT_ID} className="h-control-lg w-full justify-start gap-2 rounded-sm px-2 text-sm font-medium text-muted-foreground" onClick={onEdit}>
                    <Plus className="size-4" aria-hidden />
                    Agregar descuento global
                </Button>
            </div>
        )
    }
    const value = `-${formatCurrency(amount)}`
    return (
        <div role="group" aria-label="Descuento global" className="flex min-h-control-lg shrink-0 items-center gap-2 border-t border-border px-3 py-1">
            <span className="min-w-0 flex-1 text-base font-medium">Descuento global</span>
            {editable ? (
                <>
                    <Button type="button" variant="outline" id={GLOBAL_DISCOUNT_ID} className="h-control-lg rounded-sm border-foreground/50 px-3 font-mono text-base font-medium tabular-nums" aria-label={`Descuento global: ${formatCurrency(amount)}. Editar`} onClick={onEdit}>
                        {value}
                    </Button>
                    <IconButton className="size-control-lg text-muted-foreground hover:scale-100 hover:text-destructive-text" aria-label="Quitar descuento global" onClick={onRemove}>
                        <Trash2 className="size-5" aria-hidden />
                    </IconButton>
                </>
            ) : (
                <span className="font-mono text-base tabular-nums">{value}</span>
            )}
        </div>
    )
}
