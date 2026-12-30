"use client"

import { useEffect, useRef } from "react"
import { formatCurrency } from "@/lib/money"
import { quantityText } from "@/lib/quantity"
import type { CartItem } from "../types"
import { cartLineIds } from "../utils/cart-line-ids"

/** Qué decir de un cambio del carrito y qué línea mostrar; `null` si no cambió una sola línea. */
export function describeCartChange(before: CartItem[], after: CartItem[], total: number): { text: string, lineId?: string } | null {
    if (before.length === 0 && after.length > 1) return null // borrador cargado: ya se avisa
    const totalText = `Total ${formatCurrency(total)}.`
    const previous = new Map(before.map(i => [i.cartItemId, i]))
    const current = new Set(after.map(i => i.cartItemId))
    const removed = before.filter(i => !current.has(i.cartItemId))
    const changed = after.filter(i => {
        const old = previous.get(i.cartItemId)
        return !old || old.qty !== i.qty || old.total_gross !== i.total_gross || old.uom !== i.uom || old.id !== i.id
    })
    if (after.length === 0 && removed.length > 1) return { text: "Carrito vacío." }
    if (changed.length === 0 && removed.length === 1) return { text: `Quitaste ${removed[0].name}. ${totalText}` }
    if (changed.length !== 1) return null
    const [line] = changed
    return {
        text: `${line.name}: ${quantityText(line.qty)} ${line.uom_name ?? ""}, ${formatCurrency(line.total_gross)}. ${totalText}`,
        lineId: line.cartItemId,
    }
}

/**
 * Anuncia a lectores de pantalla cada cambio del carrito y deja a la vista la línea que cambió (un escaneo
 * agrega al final de la lista). Devuelve la ref de la región viva, que debe estar siempre en la página.
 */
export function useCartFeedback(items: CartItem[], total: number, globalDiscount = 0) {
    const regionRef = useRef<HTMLParagraphElement>(null)
    const previousRef = useRef(items)
    const discountRef = useRef(globalDiscount)

    useEffect(() => {
        const before = previousRef.current
        const discountChanged = discountRef.current !== globalDiscount
        discountRef.current = globalDiscount
        if (before === items) {
            if (discountChanged && regionRef.current) {
                regionRef.current.textContent = `${globalDiscount > 0 ? `Descuento global: ${formatCurrency(globalDiscount)}` : "Sin descuento global"}. Total ${formatCurrency(total)}.`
            }
            return
        }
        previousRef.current = items
        const change = describeCartChange(before, items, total)
        if (!change) return
        if (regionRef.current) regionRef.current.textContent = change.text
        if (change.lineId) document.getElementById(cartLineIds(change.lineId).line)?.scrollIntoView?.({ block: "nearest" })
    }, [items, total, globalDiscount])

    return regionRef
}
