import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { PersistentPanelContext } from "@/components/ui/persistent-panel-context"
import { NextcloudFilePickerModal } from "../NextcloudFilePickerModal"

const browse = vi.fn<(path: string, enabled: boolean, scope?: string) => unknown>()

vi.mock("@/hooks/useNextcloud", () => ({
    useNextcloudBrowse: (path: string, enabled: boolean, scope?: string): unknown => browse(path, enabled, scope),
}))

const folder = { name: "Trabajos", path: "/Trabajos", is_dir: true, file_id: 10, size: null, modified: null, mime_type: null }
const file = { name: "arte.pdf", path: "/Trabajos/arte.pdf", is_dir: false, file_id: 12, size: 2048, modified: null, mime_type: "application/pdf" }

beforeEach(() => {
    browse.mockReset()
    browse.mockImplementation((path: string) => ({
        entries: path === "/" ? [folder] : [file],
        isLoading: false,
        error: null,
        refetch: vi.fn(),
    }))
})

describe("NextcloudFilePickerModal", () => {
    it("entra a una carpeta y vuelve por las migas de pan", () => {
        render(<NextcloudFilePickerModal open onOpenChange={vi.fn()} onPick={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /Trabajos/ }))
        expect(browse).toHaveBeenLastCalledWith("/Trabajos", true, "root")
        fireEvent.click(screen.getByRole("button", { name: "Inicio" }))
        expect(browse).toHaveBeenLastCalledWith("/", true, "root")
    })

    it("devuelve el archivo elegido con su fileid y cierra", () => {
        const onPick = vi.fn()
        const onOpenChange = vi.fn()
        render(<NextcloudFilePickerModal open onOpenChange={onOpenChange} onPick={onPick} />)
        fireEvent.click(screen.getByRole("button", { name: /Trabajos/ }))
        fireEvent.click(screen.getByRole("button", { name: /arte\.pdf/ }))
        expect(onPick).toHaveBeenCalledWith({ fileId: 12, path: "/Trabajos/arte.pdf", name: "arte.pdf", size: 2048 })
        expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    it("en modo carpeta lista desde la raíz de la cuenta, oculta archivos y devuelve la ruta", () => {
        browse.mockImplementation((path: string) => ({
            entries: path === "/" ? [folder, file] : [],
            isLoading: false,
            error: null,
            refetch: vi.fn(),
        }))
        const onPickFolder = vi.fn()
        render(<NextcloudFilePickerModal open mode="folder" onOpenChange={vi.fn()} onPickFolder={onPickFolder} />)
        expect(browse).toHaveBeenLastCalledWith("/", true, "account")
        expect(screen.queryByRole("button", { name: /arte\.pdf/ })).toBeNull()
        fireEvent.click(screen.getByRole("button", { name: /Trabajos/ }))
        fireEvent.click(screen.getByRole("button", { name: "Usar esta carpeta" }))
        expect(onPickFolder).toHaveBeenCalledWith("/Trabajos")
    })

    it("muestra el error y permite reintentar", () => {
        const refetch = vi.fn()
        browse.mockReturnValue({ entries: [], isLoading: false, error: new Error("sin conexión"), refetch })
        render(<NextcloudFilePickerModal open onOpenChange={vi.fn()} onPick={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /Reintentar/ }))
        expect(refetch).toHaveBeenCalled()
    })

    it("flota como diálogo aunque se abra desde una pestaña del espacio de trabajo", () => {
        render(
            <PersistentPanelContext.Provider value={true}>
                <NextcloudFilePickerModal open onOpenChange={vi.fn()} onPick={vi.fn()} />
            </PersistentPanelContext.Provider>,
        )
        expect(screen.getByRole("dialog")).toHaveAttribute("data-slot", "dialog-content")
    })

    it("muestra la carpeta vacía", () => {
        browse.mockReturnValue({ entries: [], isLoading: false, error: null, refetch: vi.fn() })
        render(<NextcloudFilePickerModal open onOpenChange={vi.fn()} onPick={vi.fn()} />)
        expect(screen.getByText("Carpeta vacía")).toBeTruthy()
    })
})
