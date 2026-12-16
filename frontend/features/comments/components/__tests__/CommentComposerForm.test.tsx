import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import userEvent from "@testing-library/user-event"
import { CommentComposerForm } from "../CommentComposerForm"
import type { CommentEntityRef, CommentNextcloudRef } from "../../types"

vi.mock("../../hooks/useMentionables", () => ({
    useMentionables: () => ({ mentionables: { users: [], teams: [] }, loading: false }),
}))

// La integración con Nextcloud está activa; la consulta real necesita QueryClient y backend.
vi.mock("@/hooks/useNextcloud", () => ({
    useNextcloudStatus: () => ({ enabled: true, baseUrl: "http://nube.test", isLoading: false }),
}))

// La búsqueda universal necesita QueryClient y backend: el selector se sustituye por un botón que elige un documento fijo.
vi.mock("@/components/selectors", () => ({
    EntityReferencePicker: ({ onPick }: { onPick: (ref: { label: string; id: number; display: string }) => void }) => (
        <button type="button" onClick={() => onPick({ label: "sales.saleorder", id: 7, display: "OV-000007" })}>
            elegir documento
        </button>
    ),
    NextcloudFilePickerModal: ({ onPick }: { onPick: (file: { fileId: number; path: string; name: string; size: number | null }) => void }) => (
        <button type="button" onClick={() => onPick({ fileId: 12, path: "/Trabajos/arte.pdf", name: "arte.pdf", size: 2048 })}>
            elegir archivo de Nextcloud
        </button>
    ),
}))

const target = { label: "contacts.contact", id: 1 }

/** El composer vive dentro del <form> de algunos drawers (ADR-0111). */
function renderInsideParentForm(onSubmit: (text: string, files: File[], entityRefs: CommentEntityRef[], nextcloudRefs: CommentNextcloudRef[]) => Promise<unknown>) {
    const parentSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())
    const { container } = render(
        <form onSubmit={parentSubmit}>
            <CommentComposerForm target={target} onSubmit={onSubmit} />
        </form>,
    )
    return { container, parentSubmit }
}

describe("CommentComposerForm", () => {
    it("renders no nested <form>", () => {
        const { container } = renderInsideParentForm(vi.fn(async () => {}))
        expect(container.querySelectorAll("form")).toHaveLength(1)
    })

    it("submits on Enter without submitting the parent form", async () => {
        const onSubmit = vi.fn(async () => {})
        const { parentSubmit } = renderInsideParentForm(onSubmit)
        const textarea = screen.getByLabelText("Comentario")
        fireEvent.change(textarea, { target: { value: "hola" } })
        fireEvent.keyDown(textarea, { key: "Enter" })
        await waitFor(() => expect(onSubmit).toHaveBeenCalledWith("hola", [], [], []))
        expect(parentSubmit).not.toHaveBeenCalled()
    })

    it("submits on send click without submitting the parent form", async () => {
        const onSubmit = vi.fn(async () => {})
        const { parentSubmit } = renderInsideParentForm(onSubmit)
        fireEvent.change(screen.getByLabelText("Comentario"), { target: { value: "desde botón" } })
        fireEvent.click(screen.getByRole("button", { name: "Comentar" }))
        await waitFor(() => expect(onSubmit).toHaveBeenCalledWith("desde botón", [], [], []))
        expect(parentSubmit).not.toHaveBeenCalled()
    })

    it("does not submit an empty comment", async () => {
        const onSubmit = vi.fn(async () => {})
        renderInsideParentForm(onSubmit)
        fireEvent.click(screen.getByRole("button", { name: "Comentar" }))
        expect(await screen.findByRole("alert")).toHaveTextContent("Escribe un comentario")
        expect(onSubmit).not.toHaveBeenCalled()
    })

    it("sends attachment-only comments and lets the user remove a pending file", async () => {
        const onSubmit = vi.fn(async () => {})
        renderInsideParentForm(onSubmit)
        const input = screen.getByLabelText("Archivos adjuntos")
        const plano = new File(["%PDF"], "plano.pdf", { type: "application/pdf" })
        const extra = new File(["x"], "extra.pdf", { type: "application/pdf" })
        fireEvent.change(input, { target: { files: [plano, extra] } })
        fireEvent.click(await screen.findByRole("button", { name: "Quitar extra.pdf" }))
        fireEvent.click(screen.getByRole("button", { name: "Comentar" }))
        await waitFor(() => expect(onSubmit).toHaveBeenCalledWith("", [plano], [], []))
    })

    it("rejects disallowed file types", async () => {
        const onSubmit = vi.fn(async () => {})
        renderInsideParentForm(onSubmit)
        fireEvent.change(screen.getByLabelText("Archivos adjuntos"), {
            target: { files: [new File(["x"], "virus.exe")] },
        })
        fireEvent.click(screen.getByRole("button", { name: "Comentar" }))
        expect(await screen.findByRole("alert")).toHaveTextContent("Tipo de archivo no permitido")
        expect(onSubmit).not.toHaveBeenCalled()
    })

    it("adjunta un documento del ERP como referencia y lo envía sin texto", async () => {
        const user = userEvent.setup()
        const onSubmit = vi.fn(async () => {})
        renderInsideParentForm(onSubmit)
        await user.click(screen.getByRole("button", { name: "Adjuntar" }))
        await user.click(await screen.findByRole("menuitem", { name: /Documento del ERP/ }))
        await user.click(await screen.findByRole("button", { name: "elegir documento" }))
        expect(await screen.findByText("OV-000007")).toBeTruthy()
        await user.click(screen.getByRole("button", { name: "Comentar" }))
        await waitFor(() =>
            expect(onSubmit).toHaveBeenCalledWith("", [], [{ label: "sales.saleorder", id: 7, display: "OV-000007" }], []),
        )
    })

    it("permite quitar el documento antes de enviar", async () => {
        const user = userEvent.setup()
        const onSubmit = vi.fn(async () => {})
        renderInsideParentForm(onSubmit)
        await user.click(screen.getByRole("button", { name: "Adjuntar" }))
        await user.click(await screen.findByRole("menuitem", { name: /Documento del ERP/ }))
        await user.click(await screen.findByRole("button", { name: "elegir documento" }))
        await user.click(await screen.findByRole("button", { name: "Quitar OV-000007" }))
        await user.click(screen.getByRole("button", { name: "Comentar" }))
        expect(await screen.findByRole("alert")).toHaveTextContent("Escribe un comentario")
        expect(onSubmit).not.toHaveBeenCalled()
    })

    it("adjunta un archivo de Nextcloud como referencia y lo envía sin texto", async () => {
        const user = userEvent.setup()
        const onSubmit = vi.fn(async () => {})
        renderInsideParentForm(onSubmit)
        await user.click(screen.getByRole("button", { name: "Adjuntar" }))
        await user.click(await screen.findByRole("menuitem", { name: /Desde Nextcloud/ }))
        await user.click(await screen.findByRole("button", { name: "elegir archivo de Nextcloud" }))
        expect(await screen.findByText("arte.pdf")).toBeTruthy()
        await user.click(screen.getByRole("button", { name: "Comentar" }))
        await waitFor(() =>
            expect(onSubmit).toHaveBeenCalledWith("", [], [], [{ fileId: 12, path: "/Trabajos/arte.pdf", name: "arte.pdf", size: 2048 }]),
        )
    })
})
