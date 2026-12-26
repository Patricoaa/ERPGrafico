import { describe, expect, it } from "vitest"
import { workOrderListParams } from "../useWorkOrders"

describe("workOrderListParams · «Hoy» (ADR-0246)", () => {
    it("envía los filtros de atrasadas y para hoy al servidor", () => {
        const params = workOrderListParams({ overdue: "true", due_today: true })
        expect(params.get("overdue")).toBe("true")
        expect(params.get("due_today")).toBe("true")
    })

    it("no envía nada cuando no se pidieron", () => {
        expect([...workOrderListParams({ status: "IN_PROGRESS" }).keys()]).toEqual(["status"])
    })
})
