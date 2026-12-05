import { describe, expect, it, vi } from "vitest"
import api from "@/lib/api"
import { inventoryApi } from "../inventoryApi"

vi.mock("@/lib/api", () => ({ default: { get: vi.fn(), post: vi.fn() } }))

// DRF serializa los decimales como texto.
const wire = {
    id: 5,
    lines: [{ id: 1, theoretical_qty: "10.0000", counted_qty: null, unit_cost: "6528.00", difference: "-2.5000" }],
}
const parsed = { id: 1, theoretical_qty: 10, counted_qty: null, unit_cost: 6528, difference: -2.5 }

describe("inventoryApi: conteos", () => {
    it("convierte a número las cantidades de cada línea y conserva el null", async () => {
        vi.mocked(api.get).mockResolvedValue({ data: wire })
        expect((await inventoryApi.getInventoryCount(5)).lines[0]).toEqual(parsed)
    })

    it("agregar, añadir todos y quitar usan las acciones del conteo y devuelven números", async () => {
        vi.mocked(api.post).mockResolvedValue({ data: wire })
        expect((await inventoryApi.addInventoryCountLine(5, 9)).lines[0]).toEqual(parsed)
        expect(api.post).toHaveBeenLastCalledWith("inventory/counts/5/add_line/", { product: 9 })
        await inventoryApi.addStorableCountLines(5)
        expect(api.post).toHaveBeenLastCalledWith("inventory/counts/5/add_storables/")
        await inventoryApi.removeInventoryCountLine(5, 1)
        expect(api.post).toHaveBeenLastCalledWith("inventory/counts/5/remove_line/", { line_id: 1 })
    })
})
