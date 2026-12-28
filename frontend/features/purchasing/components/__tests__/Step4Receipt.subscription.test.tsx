import { render, screen } from "@testing-library/react"
import { expect, it, vi } from "vitest"
import { Step4_Receipt } from "../checkout/Step4_Receipt"
import type { ReceiptData } from "../../types"

vi.mock("../../api/purchasingApi", () => ({
    purchasingApi: { getUoms: () => Promise.resolve([]), getWarehouses: () => Promise.resolve([]) },
}))

const lines = [{ id: 1, product: 5, product_name: "Arriendo", quantity: 1, unit_cost: 1000, uom: "", uom_name: "", tax_rate: 19, product_type: "SERVICE" }]
const receipt = (type: ReceiptData["type"]): ReceiptData => ({ type, deliveryReference: "", notes: "", partialQuantities: [], warehouseId: "1" })

it("offers to start a subscription only when the order has none", () => {
    const { rerender } = render(<Step4_Receipt receiptData={receipt("IMMEDIATE")} setReceiptData={vi.fn()} orderLines={lines} />)
    expect(screen.getByText(/iniciar suscripción/i)).toBeInTheDocument()
    rerender(<Step4_Receipt receiptData={receipt("IMMEDIATE")} setReceiptData={vi.fn()} orderLines={lines} subscriptionPeriod="2026-10-01" />)
    expect(screen.queryByText(/iniciar suscripción/i)).not.toBeInTheDocument()
})

it("only allows a deferred receipt before the period arrives", () => {
    render(<Step4_Receipt receiptData={receipt("DEFERRED")} setReceiptData={vi.fn()} orderLines={lines} subscriptionPeriod="2026-11-02" awaitsPeriod />)
    expect(screen.getByRole("radio", { name: /inmediata/i })).toHaveAttribute("aria-disabled", "true")
    expect(screen.getByRole("radio", { name: /parcial/i })).toHaveAttribute("aria-disabled", "true")
    expect(screen.getByRole("radio", { name: /diferida/i })).not.toHaveAttribute("aria-disabled", "true")
    expect(screen.getByText(/02\/11\/2026/)).toBeInTheDocument()
})
