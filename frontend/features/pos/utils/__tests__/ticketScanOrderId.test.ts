import { describe, expect, it } from "vitest"
import { ticketScanOrderId } from "../ticketScanOrderId"

describe("ticketScanOrderId", () => {
    it("usa la OV de la factura devuelta por el cobro", () => {
        expect(ticketScanOrderId({ sale_order: 42, sale_order_detail: { id: 42, delivery_status: "PENDING" } })).toBe(42)
    })

    it("acepta la OV solo en el detalle", () => {
        expect(ticketScanOrderId({ sale_order_detail: { id: 42, delivery_status: "PARTIAL" } })).toBe(42)
    })

    it("no imprime QR si la venta se entregó en el acto", () => {
        expect(ticketScanOrderId({ sale_order: 42, sale_order_detail: { id: 42, delivery_status: "DELIVERED" } })).toBeNull()
    })

    it("sin OV no hay QR", () => {
        expect(ticketScanOrderId({})).toBeNull()
        expect(ticketScanOrderId(null)).toBeNull()
    })
})
