import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { PrepressStep } from "../PrepressStep"
import { createWizardStore, WizardStoreContext } from "../../WorkOrderWizardStore"
import type { WorkOrder } from "../../../types"

vi.mock("@/hooks/useNextcloud", () => ({
    useNextcloudStatus: () => ({ enabled: true, baseUrl: "http://nube.test", isLoading: false }),
    useNextcloudAccount: () => ({ account: { connected: false } }),
    useOpenNextcloudFile: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))
vi.mock("@/features/documents", () => ({
    DocumentRefLink: ({ display }: { display: string }) => <span>{display}</span>,
}))
vi.mock("../ApprovalTaskListPanel", () => ({ ApprovalTaskListPanel: () => null }))

const attachments = [
    { id: 1, kind: "FILE", original_filename: "arte.pdf", file: "http://files/arte.pdf", file_size: 10, uploaded_at: "" },
    { id: 2, kind: "NEXTCLOUD", original_filename: "logo.cdr", file: "", target: { file_id: 55, path: "/a/logo.cdr" }, uploaded_at: "" },
    { id: 3, kind: "ENTITY", original_filename: "OV-000007", file: "", target: { label: "sales.saleorder", id: 7 }, uploaded_at: "" },
]

function renderStep() {
    const order = { id: 9, attachments, checkout_files: [], workflow_tasks: [], stage_data: {} } as unknown as WorkOrder
    return render(
        <WizardStoreContext.Provider value={createWizardStore()}>
            <PrepressStep order={order} stageData={order.stage_data} />
        </WizardStoreContext.Provider>,
    )
}

describe("PrepressStep · adjuntos por referencia", () => {
    it("abre un archivo de Nextcloud por su fileid y deja el archivo subido con su URL", () => {
        renderStep()
        expect(screen.getByRole("link", { name: /logo\.cdr/ }).getAttribute("href")).toBe("http://nube.test/f/55")
        expect(screen.getByRole("link", { name: /arte\.pdf/ }).getAttribute("href")).toBe("http://files/arte.pdf")
    })

    it("muestra la entidad del ERP como referencia, no como descarga", () => {
        renderStep()
        expect(screen.getByText("OV-000007")).toBeTruthy()
        expect(screen.queryByRole("link", { name: /OV-000007/ })).toBeNull()
    })
})
