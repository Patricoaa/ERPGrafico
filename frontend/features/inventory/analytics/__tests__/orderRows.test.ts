import { describe, expect, it } from "vitest"
import { buildOrderRows } from "../orderRows"
import type { MadeOrder } from "../productionAnalysis.types"

const material = (id: number, name: string, planned: number, consumed: number) => ({
    component_id: id, name, planned_qty: planned, consumed_qty: consumed,
    deviation_qty: consumed - planned, deviation_pct: planned ? ((consumed - planned) / planned) * 100 : null,
})

const order = (over: Partial<MadeOrder>): MadeOrder => ({
    id: 7, number: "OT-0007", date: "2026-03-10", units: 10, rectified: false, materials: [], line_groups: [], ...over,
})

describe("buildOrderRows", () => {
    it("keeps one row per material when no line mixed materials", () => {
        const [row] = buildOrderRows([order({ materials: [material(1, "Papel", 10, 12)] })])
        expect(row.children.map((c) => [c.label, c.planned, c.consumed])).toEqual([["Papel", 10, 12]])
    })

    it("hangs the materials of a mixed line under one row summed in the line's unit", () => {
        const [row] = buildOrderRows([order({
            materials: [material(1, "Papel A", 4, 0), material(2, "Papel B", 3, 3), material(3, "Tinta", 2, 2)],
            line_groups: [{
                group: 1, name: "Papel A", uom: "hoja", component_ids: [1, 2],
                planned_qty: 6, consumed_qty: 2, deviation_qty: -4, deviation_pct: -66.7,
            }],
        })])
        const [line, loose] = row.children
        expect(line.label).toBe("Papel A (hoja) · con equivalentes")
        expect([line.planned, line.consumed, line.deviation]).toEqual([6, 2, -4])
        expect(line.children.map((c) => c.label)).toEqual(["Papel A", "Papel B"])
        expect(loose.label).toBe("Tinta")
        expect(row.children).toHaveLength(2)
    })
})
