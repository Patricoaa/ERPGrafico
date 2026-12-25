"use client"

import { useState } from "react"
import { useController, useFormState, useWatch, type Control } from "react-hook-form"
import { useVariants } from "@/hooks/useVariants"
import type { Product } from "@/types/entities"
import type { ProductFormValues, VariantEdits, VariantPricingBase } from "./schema"
import { finalVariantPrice, patchVariantEdit, variantBaseFromList, variantKey } from "./variantPricing"

export const toBase = (mode: string, gross: number, id: number | null | undefined): VariantPricingBase =>
    mode === "FIXED" || mode === "SURCHARGE" ? { mode, id: id ?? null, gross } : { mode: "INHERIT", id: id ?? null }

const sameBase = (a: VariantPricingBase, b: VariantPricingBase) =>
    a.mode === b.mode && (a.mode === "INHERIT" || b.mode === "INHERIT" || a.gross === b.gross)

export const variantLabel = (v: Product) => v.variant_display_name || v.name

/**
 * Precios de las variantes dentro de la tabla «Precio de venta» de su plantilla (#851). Se guardan con
 * ella: aquí solo se anotan en `variant_edits` las que cambian.
 */
export function useVariantPrices(control: Control<ProductFormValues>, templateId: number | null | undefined) {
    const { variants: listed, isLoading } = useVariants({ productId: templateId ?? undefined, enabled: !!templateId })
    const variants = listed as Product[]
    const { field } = useController({ control, name: "variant_edits" })
    // `useController` no se entera de los errores anidados (`variant_edits.v12.base.gross`).
    const { errors: formErrors } = useFormState({ control, name: "variant_edits" })
    const templateBase = useWatch({ control, name: "pricing.base" })
    const edits: VariantEdits = field.value ?? {}
    const [selected, setSelected] = useState<ReadonlySet<number>>(new Set())

    const baseOf = (v: Product) => edits[variantKey(v.id)]?.base ?? variantBaseFromList(v)
    const priceOf = (v: Product) => finalVariantPrice(baseOf(v), templateBase)
    const errorOf = (v: Product): string | undefined => {
        const error = (formErrors.variant_edits as Record<string, { base?: { message?: string; gross?: { message?: string } } }> | undefined)?.[variantKey(v.id)]?.base
        return error?.gross?.message ?? error?.message
    }

    /** Una fila que vuelve a su valor guardado deja de estar editada. */
    const setBases = (next: Array<[Product, VariantPricingBase]>) => {
        field.onChange(next.reduce(
            (result, [variant, base]) => patchVariantEdit(result, variant.id, { base: sameBase(base, variantBaseFromList(variant)) ? undefined : base }),
            edits,
        ))
    }

    /** Cambia el modo de una fila: «Propio» parte del precio actual; un recargo empieza en blanco. */
    const setMode = (v: Product, mode: string) => {
        if (mode === baseOf(v).mode) return
        setBases([[v, toBase(mode, mode === "FIXED" ? priceOf(v) ?? 0 : 0, baseOf(v).id)]])
    }
    const setAmount = (v: Product, amount: number) => {
        const base = baseOf(v)
        if (base.mode !== "INHERIT") setBases([[v, toBase(base.mode, Math.round(amount), base.id)]])
    }

    const toggle = (id: number) => setSelected((current) => {
        const next = new Set(current)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
    })

    return {
        variants, isLoading, templateBase, baseOf, priceOf, errorOf, setBases, setMode, setAmount,
        selected, toggle, selectAll: () => setSelected(new Set(variants.map((v) => v.id))), clear: () => setSelected(new Set()),
        /** Variantes con precio propio: las reglas de la plantilla no les valen. */
        ownPriced: variants.filter((v) => baseOf(v).mode === "FIXED"),
    }
}

export type VariantPrices = ReturnType<typeof useVariantPrices>
