import type { MadeOrder } from "./productionAnalysis.types"
import type { MadeOrderRow } from "../entity-view/productionAnalysis.entity"

/**
 * Tree rows for the finished-orders table: order → materials. A BOM line that mixed materials
 * (primary and equivalents, ADR-0237) becomes one row, summed in the line's unit, with its
 * materials underneath; comparing the primary alone against its plan would read as a deviation
 * what was only a swap.
 */
export function buildOrderRows(orders: MadeOrder[]): MadeOrderRow[] {
    return orders.map((o) => {
        const grouped = new Set(o.line_groups.flatMap((g) => g.component_ids))
        const materialRow = (m: MadeOrder["materials"][number]): MadeOrderRow => ({
            key: `order-${o.id}-${m.component_id}`, label: m.name, date: null, units: null, status: "",
            planned: m.planned_qty, consumed: m.consumed_qty, deviation: m.deviation_qty, children: [],
        })
        const lines: MadeOrderRow[] = o.line_groups.map((g) => ({
            key: `order-${o.id}-line-${g.group}`, label: `${g.name} (${g.uom}) · con equivalentes`,
            date: null, units: null, status: "",
            planned: g.planned_qty, consumed: g.consumed_qty, deviation: g.deviation_qty,
            children: o.materials.filter((m) => g.component_ids.includes(m.component_id)).map(materialRow),
        }))
        const loose = o.materials.filter((m) => !grouped.has(m.component_id)).map(materialRow)
        return {
            key: `order-${o.id}`, label: o.number, date: o.date, units: o.units, status: o.rectified ? "Rectificada" : "",
            planned: null, consumed: null, deviation: null,
            children: [...lines, ...loose],
        }
    })
}
