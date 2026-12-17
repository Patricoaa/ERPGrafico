import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import type { AttachmentValue } from "@/components/shared"
import { TaskEvidenceControl } from "../TaskEvidenceControl"

vi.mock("@/hooks/useNextcloud", () => ({ useNextcloudStatus: () => ({ enabled: false }) }))
vi.mock("@/components/selectors", async () => ({
    AttachmentSourceSelector: (await import("@/components/selectors/AttachmentSourceSelector")).AttachmentSourceSelector,
}))
vi.mock("@/components/selectors/NextcloudFilePickerModal", () => ({ NextcloudFilePickerModal: () => null }))

function setup(value: AttachmentValue[] = []) {
    const onChange = vi.fn()
    const onNoteChange = vi.fn()
    render(<TaskEvidenceControl label="Evidencia" note="" onNoteChange={onNoteChange} value={value} onChange={onChange} />)
    return { onChange, onNoteChange }
}

describe("TaskEvidenceControl", () => {
    it("escribe el comentario", () => {
        const { onNoteChange } = setup()
        fireEvent.change(screen.getByRole("textbox", { name: "Evidencia" }), { target: { value: "ok" } })
        expect(onNoteChange).toHaveBeenCalledWith("ok")
    })

    it("agrega varios archivos del equipo", () => {
        const { onChange } = setup()
        const file = new File(["x"], "prueba.pdf", { type: "application/pdf" })
        fireEvent.change(screen.getByLabelText("Evidencia: archivos"), { target: { files: [file] } })
        expect(onChange).toHaveBeenCalledWith([{ kind: "upload", file }])
    })

    it("muestra y quita una referencia de Nextcloud", () => {
        const ref: AttachmentValue = { kind: "nextcloud", fileId: 5, path: "/a.pdf", name: "a.pdf", size: 10 }
        const { onChange } = setup([ref])
        expect(screen.getByText("a.pdf")).toBeInTheDocument()
        fireEvent.click(screen.getByRole("button", { name: "Quitar a.pdf" }))
        expect(onChange).toHaveBeenCalledWith([])
    })
})
