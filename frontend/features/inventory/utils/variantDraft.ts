import type { Product, ProductAttributeValue } from "@/types/entities"

/** Tope del servidor por plantilla, archivadas incluidas (ADR-0239). */
export const MAX_VARIANTS = 200
const NAME_MAX_LENGTH = 255

/** Atributo del catálogo con sus valores. */
export interface VariantAttribute {
    id: number
    name: string
    values?: Array<{ id: number; value: string }>
}

/** Valores elegidos de un atributo. `current`: el que toman las variantes que aún no lo tienen. */
export interface PickedAttribute {
    attribute: number
    values: number[]
    needsCurrent: boolean
    current: number | null
}

/** Variante por crear al guardar un producto nuevo. `name` vacío: automático. */
export interface NewVariant {
    values: number[]
    name: string
}

/** Fila de la lista revisada: una combinación que se creará, o se restaurará si está archivada. */
export interface VariantDraft {
    key: string
    values: Array<{ id: number; value: string }>
    /** Nombre si no se escribe otro. */
    name: string
    restores: boolean
}

/** Fila de `save-variants/`. */
export interface SaveVariantRow {
    id?: number
    values?: number[]
    name?: string
}

export interface VariantPlan {
    drafts: VariantDraft[]
    /** Variantes activas que reciben el valor de los atributos nuevos. */
    updates: Array<{ id: number; values: number[] }>
    /** Combinaciones elegidas que ya son variantes activas. */
    existing: number
    /** Cuántas variantes nuevas caben todavía. */
    room: number
    /** Combinaciones totales; si pasan del tope no se listan. */
    combinations: number
}

const valuesOf = (variant: Product): ProductAttributeValue[] => variant.attribute_values_data ?? []

/** Clave de una combinación: no numérica, para que el formulario no la tome por un índice. */
export const combinationKey = (values: readonly number[]) => `c${[...values].sort((a, b) => a - b).join("-")}`

const isActive = (v: Product) => v.is_active !== false

/** Nombre automático, igual que el del servidor (ADR-0238): valores en orden de atributo. */
export function autoVariantName(templateName: string, values: ReadonlyArray<{ value: string }>): string {
    const name = values.length > 0 ? `${templateName} (${values.map((v) => v.value).join(", ")})` : templateName
    return name.slice(0, NAME_MAX_LENGTH)
}

/** Atributos que ya usan las variantes activas. */
export const attributesInUse = (variants: readonly Product[]): number[] =>
    [...new Set(variants.filter(isActive).flatMap((v) => valuesOf(v).map((av) => av.attribute)))].sort((a, b) => a - b)

/** Datos de una combinación guardada solo con los id de sus valores. */
export function describeValues(attributes: readonly VariantAttribute[], values: readonly number[]) {
    return [...attributes].sort((a, b) => a.id - b.id).flatMap((attribute) => (attribute.values ?? []).filter((v) => values.includes(v.id)))
}

/** Qué se crearía, restauraría y cambiaría con los valores elegidos. */
export function planVariants({ attributes, picked, variants, templateName }: {
    attributes: readonly VariantAttribute[]
    picked: readonly PickedAttribute[]
    variants: readonly Product[]
    templateName: string
}): VariantPlan {
    const room = MAX_VARIANTS - variants.length
    const chosen = [...picked].sort((a, b) => a.attribute - b.attribute)
    const combinations = chosen.length === 0 ? 0 : chosen.reduce((total, p) => total * p.values.length, 1)

    const added = chosen.filter((p) => p.needsCurrent && p.current !== null).map((p) => p.current as number)
    const active = variants.filter(isActive)
    const finalValues = (v: Product) => [...valuesOf(v).map((av) => av.id), ...added]
    const taken = new Set(active.map((v) => combinationKey(finalValues(v))))
    const archived = new Map(variants.filter((v) => !isActive(v)).map((v) => [combinationKey(valuesOf(v).map((av) => av.id)), v]))
    const updates = added.length > 0 ? active.map((v) => ({ id: v.id, values: finalValues(v) })) : []

    if (combinations === 0 || combinations > MAX_VARIANTS) return { drafts: [], updates, existing: 0, room, combinations }

    const catalog = new Map(attributes.flatMap((a) => (a.values ?? []).map((v) => [v.id, v] as const)))
    const combos = chosen.reduce<number[][]>((all, p) => all.flatMap((combo) => p.values.map((id) => [...combo, id])), [[]])
    const drafts: VariantDraft[] = []
    for (const combo of combos) {
        const key = combinationKey(combo)
        if (taken.has(key)) continue
        const values = combo.flatMap((id) => catalog.get(id) ?? [])
        const previous = archived.get(key)
        drafts.push({ key, values, name: previous?.name ?? autoVariantName(templateName, values), restores: !!previous })
    }
    return { drafts, updates, existing: combinations - drafts.length, room, combinations }
}

/** Filas para el servidor. El nombre solo viaja si se escribió otro: así el automático lo sigue siendo. */
export function saveRows(plan: Pick<VariantPlan, "updates">, drafts: readonly VariantDraft[], names: Record<string, string>): SaveVariantRow[] {
    return [
        ...plan.updates,
        ...drafts.map((draft) => {
            const name = names[draft.key]?.trim()
            return { values: draft.values.map((v) => v.id), ...(name !== undefined && name !== draft.name ? { name } : {}) }
        }),
    ]
}

/**
 * Punto de partida del modal: los atributos en uso con sus valores, y como quitadas las combinaciones
 * que faltan entre ellos (alguien ya decidió no crearlas).
 */
export function initialPlan({ attributes, variants, pending, templateName }: {
    attributes: readonly VariantAttribute[]
    variants: readonly Product[]
    pending: readonly NewVariant[]
    templateName: string
}): { picked: PickedAttribute[]; names: Record<string, string>; removed: string[] } {
    const used = new Set([...variants.filter(isActive).flatMap((v) => valuesOf(v).map((av) => av.id)), ...pending.flatMap((p) => p.values)])
    const picked = attributes
        .map((a) => ({ attribute: a.id, values: (a.values ?? []).map((v) => v.id).filter((id) => used.has(id)), needsCurrent: false, current: null }))
        .filter((p) => p.values.length > 0)
    const kept = new Set(pending.map((p) => combinationKey(p.values)))
    const { drafts } = planVariants({ attributes, picked, variants, templateName })
    return {
        picked,
        names: Object.fromEntries(pending.filter((p) => p.name).map((p) => [combinationKey(p.values), p.name])),
        removed: drafts.map((d) => d.key).filter((key) => !kept.has(key)),
    }
}
