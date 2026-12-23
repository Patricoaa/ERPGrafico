import { describe, it, expect } from "vitest"
import { render, screen } from "@testing-library/react"
import { MaterialEquivalentSelector } from "../steps/MaterialEquivalentSelector"
import type { WorkOrderMaterialOption } from "../../types"

const option = (over: Partial<WorkOrderMaterialOption>): WorkOrderMaterialOption => ({
    component_id: 1, component_name: "Papel A", is_current: false, is_primary: false,
    quantity: 4, uom_name: "hoja", available: 10, ...over,
})

describe("MaterialEquivalentSelector", () => {
    it("shows the material the OT currently uses", () => {
        render(
            <MaterialEquivalentSelector
                options={[option({ component_id: 1, is_primary: true }), option({ component_id: 2, component_name: "Papel B", is_current: true })]}
                onChange={() => undefined}
            />,
        )
        expect(screen.getByRole("combobox", { name: "Material equivalente" })).toHaveTextContent("Papel B")
    })

    it("is not interactive when disabled", () => {
        render(<MaterialEquivalentSelector options={[option({ is_current: true })]} disabled onChange={() => undefined} />)
        expect(screen.getByRole("combobox")).toBeDisabled()
    })
})
