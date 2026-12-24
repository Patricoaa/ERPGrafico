// ADR-0163: la base de una variante es Hereda (sin BASE propia) | Propio (FIXED) | Recargo
// (SURCHARGE sobre la base de la plantilla). Solo viaja el bruto (ADR-0151).

import type { PricingAdjustmentRead, Product, ProductPricingRead } from "@/types/entities"
import { filledBarcodes } from "../../utils/variantBarcodes"
import type { ProductPricingFormValues, VariantEdits, VariantPricingBase } from "./schema"

export type VariantPricingBaseWrite =
    | { id?: number; mode: "INHERIT" }
    | { id?: number; mode: "FIXED" | "SURCHARGE"; gross: number }

export interface VariantPricingWrite {
    pricing: { base: VariantPricingBaseWrite }
}

/** Base del formulario de una variante, leída de la lista (`own_base`). Sin base propia: Hereda. */
export function variantBaseFromList(variant: Pick<Product, "own_base">): VariantPricingBase {
    const base = variant.own_base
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

/** Clave de una variante en `variant_edits`: no numérica, para que el formulario no la tome por un índice. */
export const variantKey = (id: number) => `v${id}`

/** Variantes editadas, en el orden en que se envían: el índice identifica los errores del servidor. */
export function editedVariants(edits: VariantEdits): Array<{ id: number; key: string } & VariantEdits[string]> {
    return Object.entries(edits).map(([key, edit]) => ({ ...edit, key, id: Number(key.slice(1)) }))
}

/** Anota un cambio de una variante; `undefined` lo quita, y una variante sin cambios sale del registro. */
export function patchVariantEdit(edits: VariantEdits, id: number, change: Partial<VariantEdits[string]>): VariantEdits {
    const { [variantKey(id)]: current, ...rest } = edits
    const next = Object.fromEntries(Object.entries({ ...current, ...change }).filter(([, value]) => value !== undefined))
    return Object.keys(next).length > 0 ? { ...rest, [variantKey(id)]: next } : rest
}

/** Filas de `variant_updates`: solo lo que cambió en cada variante. */
export function variantUpdateRows(edits: VariantEdits) {
    return editedVariants(edits).map(({ id, base, name, barcodes }) => ({
        id,
        ...(name !== undefined && { name }),
        ...(barcodes && { barcodes: filledBarcodes(barcodes) }),
        ...(base && variantPricingPayload(base)),
    }))
}

/** Precio final c/IVA de una variante; `null` si es abierto o la plantilla no tiene precio. */
export function finalVariantPrice(base: VariantPricingBase, template: ProductPricingFormValues["base"]): number | null {
    if (base.mode === "FIXED") return base.gross
    if (template?.mode !== "FIXED" || !(template.gross > 0)) return null
    return template.gross + (base.mode === "SURCHARGE" ? base.gross : 0)
}

/** Ajustes vigentes de la plantilla (su bloque `pricing`): también aplican a la variante. */
export function templateAdjustments(template: ProductPricingRead | undefined | null): PricingAdjustmentRead[] {
    return (template?.adjustments ?? []).filter((r) => r.active !== false)
}
