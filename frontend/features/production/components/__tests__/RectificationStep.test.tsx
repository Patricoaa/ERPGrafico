import { render } from "@testing-library/react"
import { screen } from "@testing-library/dom"
import { vi, describe, it, expect } from "vitest"
import React from "react"
import { RectificationStep } from "../steps/RectificationStep"
import { createWizardStore, WizardStoreContext } from "../WorkOrderWizardStore"
import type { WorkOrder } from "../../types"

// What Rectification shows is what gets sent, also after leaving the step and coming back.

const linked = { id: 7, materials: [], quantity: 100, uom_name: "Un", sale_line: { id: 9 } } as unknown as WorkOrder

function renderStep(store = createWizardStore(), onChange = vi.fn()) {
    render(
        <WizardStoreContext.Provider value={store}>
            <RectificationStep order={linked} onChange={onChange} />
        </WizardStoreContext.Provider>,
    )
    return onChange
}

const producedInput = () => document.querySelector<HTMLInputElement>('input[placeholder="Ej: 95"]')!

describe("RectificationStep", () => {
    it("lets a sale-linked OT declare what was produced, starting from the ordered quantity", () => {
        const onChange = renderStep()

        expect(screen.getByText("Cantidad Real Producida")).toBeInTheDocument()
        expect(producedInput().value).toBe("100")
        expect(onChange).toHaveBeenLastCalledWith([], 100, [])
    })

    it("shows again what was declared earlier and sends that", () => {
        const store = createWizardStore()
        store.getState().setRectificationProducedQty(95)

        const onChange = renderStep(store)

        expect(producedInput().value).toBe("95")
        expect(onChange).toHaveBeenLastCalledWith([], 95, [])
        expect(screen.getByText(/solo se le podrá despachar lo producido/)).toBeInTheDocument()
    })
})
