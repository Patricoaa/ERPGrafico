import type { BaseProduct } from '@/features/inventory'

/** Más columnas no caben con precio y stock en una tablet. */
const MAX_COLUMNS = 5

interface AxisValue { id: number; value: string }

export interface VariantMatrix {
    rowName: string
    columnName: string
    rows: AxisValue[]
    columns: AxisValue[]
    at: (row: AxisValue, column: AxisValue) => BaseProduct | undefined
}

/**
 * Con exactamente dos atributos, las variantes se eligen en una tabla: filas por uno y columnas por el
 * otro (el de menos valores). `null` si no aplica: otro número de atributos, un eje de un solo valor o
 * demasiadas columnas.
 */
export function variantMatrix(variants: readonly BaseProduct[]): VariantMatrix | null {
    const axes = new Map<string, { name: string; values: Map<number, AxisValue> }>()
    for (const variant of variants) {
        const values = variant.attribute_values_data ?? []
        if (values.length !== 2) return null
        for (const av of values) {
            const axis = axes.get(av.attribute_name) ?? { name: av.attribute_name, values: new Map() }
            axis.values.set(av.id, { id: av.id, value: String(av.value) })
            axes.set(av.attribute_name, axis)
        }
    }
    if (axes.size !== 2) return null
    const [first, second] = [...axes.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'))
    const [rowAxis, columnAxis] = second.values.size <= first.values.size ? [first, second] : [second, first]
    if (columnAxis.values.size < 2 || columnAxis.values.size > MAX_COLUMNS) return null

    const sorted = (axis: typeof first) => [...axis.values.values()].sort((a, b) => a.value.localeCompare(b.value, 'es', { numeric: true }))
    const byPair = new Map(variants.map((v) => [(v.attribute_values_data ?? []).map((av) => av.id).sort((a, b) => a - b).join('-'), v]))
    return {
        rowName: rowAxis.name,
        columnName: columnAxis.name,
        rows: sorted(rowAxis),
        columns: sorted(columnAxis),
        at: (row, column) => byPair.get([row.id, column.id].sort((a, b) => a - b).join('-')),
    }
}
