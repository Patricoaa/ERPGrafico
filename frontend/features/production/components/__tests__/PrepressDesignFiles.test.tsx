import { render, fireEvent, waitFor } from "@testing-library/react"
import { screen } from "@testing-library/dom"
import { vi, describe, it, expect, beforeEach } from "vitest"
import React from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { PrepressStep } from "../steps/PrepressStep"
import { createWizardStore, WizardStoreContext } from "../WorkOrderWizardStore"
import { productionApi } from "../../api/productionApi"
import type { WorkOrder } from "../../types"

// Pre-Press shows and removes the order's real files, the same ones Configuration lists.

vi.mock("@/lib/api", () => ({
    default: { get: vi.fn().mockResolvedValue({ data: { results: [] } }), post: vi.fn(), patch: vi.fn() },
}))
vi.mock("@/contexts/AuthContext", () => ({
    useAuth: () => ({ user: { id: 1, is_superuser: true, groups: [] }, token: "t" }),
}))
vi.mock("../../api/productionApi", () => ({
    productionApi: {
        updateSection: vi.fn().mockResolvedValue({}), removeAttachment: vi.fn().mockResolvedValue({}),
        addDesignFiles: vi.fn(), addReferences: vi.fn(),
    },
}))

const order = {
    id: 7,
    current_stage: "PREPRESS",
    attachments: [{ id: 3, original_filename: "arte.pdf", file: "/arte.pdf", uploaded_at: "" }],
    stage_data: { design_needed: false, design_attachments: ["arte.pdf", "antiguo.ai"], prepress_specs: "Sangrado" },
} as unknown as WorkOrder

function renderStep() {
    render(
        <QueryClientProvider client={new QueryClient()}>
            <WizardStoreContext.Provider value={createWizardStore()}>
                <PrepressStep order={order} stageData={order.stage_data} actionable />
            </WizardStoreContext.Provider>
        </QueryClientProvider>,
    )
}

beforeEach(() => vi.mocked(productionApi.updateSection).mockClear())

describe("PrepressStep — design files", () => {
    it("lists the attached files and the names without file, also without design required", () => {
        renderStep()

        expect(screen.getByText("arte.pdf")).toBeInTheDocument()
        expect(screen.getByText("antiguo.ai")).toBeInTheDocument()
        expect(screen.getByDisplayValue("Sangrado")).toBeDisabled()
        expect(screen.queryByRole("button", { name: "Quitar arte.pdf" })).toBeNull()
    })

    it("removes a file for good, also from the remembered names", async () => {
        renderStep()
        fireEvent.click(screen.getByRole("button", { name: /Editar/ }))
        fireEvent.click(screen.getByRole("button", { name: "Quitar arte.pdf" }))

        fireEvent.submit(document.getElementById("wizard-edit-form")!)

        await waitFor(() => expect(productionApi.updateSection).toHaveBeenCalled())
        expect(productionApi.removeAttachment).toHaveBeenCalledWith(7, 3)
        expect(vi.mocked(productionApi.updateSection).mock.calls[0][2]).toMatchObject({
            design_attachments: ["antiguo.ai"], prepress_specs: "Sangrado",
        })
    })

    it("offers to attach files only while editing, and uploads what was added", async () => {
        renderStep()
        expect(screen.queryByLabelText("Agregar archivo: archivos")).toBeNull()

        fireEvent.click(screen.getByRole("button", { name: /Editar/ }))
        const logo = new File(["png"], "logo.png", { type: "image/png" })
        fireEvent.change(screen.getByLabelText("Agregar archivo: archivos"), { target: { files: [logo] } })
        fireEvent.submit(document.getElementById("wizard-edit-form")!)

        await waitFor(() => expect(productionApi.addDesignFiles).toHaveBeenCalledWith(7, [logo]))
    })
})
