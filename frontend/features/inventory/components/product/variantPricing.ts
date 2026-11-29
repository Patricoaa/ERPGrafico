// ADR-0163: la base de una variante es Hereda (sin BASE propia) | Propio (FIXED) | Recargo
// (SURCHARGE sobre la base de la plantilla). Solo viaja el bruto (ADR-0151).

import type { PricingAdjustmentRead, ProductPricingRead } from "@/types/entities"
import type { VariantPricingBase } from "./schema"

export type VariantPricingBaseWrite =
    | { id?: number; mode: "INHERIT" }
    | { id?: number; mode: "FIXED" | "SURCHARGE"; gross: number }

export interface VariantPricingWrite {
    pricing: { base: VariantPricingBaseWrite }
}

/** Base del formulario de una variante desde su bloque `pricing` (sin base propia: Hereda). */
export function variantPricingFromRead(read: ProductPricingRead | undefined | null): VariantPricingBase {
    const base = read?.base
    if (base && (base.mode === "FIXED" || base.mode === "SURCHARGE") && base.id != null) {
        return { mode: base.mode, id: base.id, gross: Number(base.gross) || 0 }
    }
    return { mode: "INHERIT", id: null }
}

/** `{ pricing: { base } }` de una variante: el bruto redondeado; INHERIT no lleva monto. */
export function variantPricingPayload(base: VariantPricingBase): VariantPricingWrite {
    const id = base.id != null ? { id: base.id } : {}
    if (base.mode === "INHERIT") return { pricing: { base: { ...id, mode: "INHERIT" } } }
    return { pricing: { base: { ...id, mode: base.mode, gross: Math.round(base.gross) } } }
}

/** `variant_updates` del template para la edición en bloque: solo `id` + `pricing` por variante. */
export function bulkVariantUpdates(variants: ReadonlyArray<{ id: number }>, base: VariantPricingBase): Array<{ id: number } & VariantPricingWrite> {
    // En bloque no se reutiliza la BASE de una variante concreta: cada una resuelve la suya.
    const { pricing } = variantPricingPayload({ ...base, id: null })
    return variants.map((v) => ({ id: v.id, pricing }))
}

/** Ajustes de la plantilla que aplican a la variante (solo lectura). */
export function templateAdjustments(read: ProductPricingRead | undefined | null): PricingAdjustmentRead[] {
    return (read?.inherited_adjustments ?? []).filter((r) => r.scope === "template")
}
