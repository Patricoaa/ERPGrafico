import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { Button } from "@/components/ui/button"
import { TooltipProvider } from "@/components/ui/tooltip"
import { AttachmentField } from "../AttachmentField"
import { AttachmentList } from "../AttachmentList"
import {
    firstUploadedFile,
    isDteAttachmentRequired,
    uploadValues,
    uploadedFiles,
    type AttachmentValue,
} from "../attachment-value"

const pdf = (name = "a.pdf", size = 10) => new File([new Uint8Array(size)], name, { type: "application/pdf" })

function renderField(props: Partial<React.ComponentProps<typeof AttachmentField>> = {}) {
    const onChange = vi.fn()
    const utils = render(
        <TooltipProvider>
            <AttachmentField value={[]} onChange={onChange} label="Adjunto" {...props} />
        </TooltipProvider>,
    )
    return { onChange, ...utils }
}

const input = () => screen.getByLabelText("Adjunto") as HTMLInputElement

describe("attachment-value", () => {
    it("uploadValues y uploadedFiles son inversos y descartan null", () => {
        const a = pdf("a.pdf")
        const b = pdf("b.pdf")
        expect(uploadValues(null)).toEqual([])
        expect(uploadedFiles(uploadValues([a, b]))).toEqual([a, b])
        expect(firstUploadedFile(uploadValues(a))).toBe(a)
        expect(firstUploadedFile([])).toBeNull()
    })

    it("uploadedFiles ignora las referencias", () => {
        const value: AttachmentValue[] = [
            { kind: "entity", label: "sales.saleorder", id: 3 },
            { kind: "upload", file: pdf() },
        ]
        expect(uploadedFiles(value)).toHaveLength(1)
    })

    it("isDteAttachmentRequired: boleta, sin tipo o pendiente no lo exigen", () => {
        expect(isDteAttachmentRequired("FACTURA")).toBe(true)
        expect(isDteAttachmentRequired("BOLETA")).toBe(false)
        expect(isDteAttachmentRequired("NONE")).toBe(false)
        expect(isDteAttachmentRequired(undefined)).toBe(false)
        expect(isDteAttachmentRequired("FACTURA", true)).toBe(false)
    })
})

describe("AttachmentField", () => {
    it("un solo archivo: elegir uno lo entrega como valor upload", () => {
        const { onChange } = renderField()
        const file = pdf()
        fireEvent.change(input(), { target: { files: [file] } })
        expect(onChange).toHaveBeenCalledWith([{ kind: "upload", file }])
    })

    it("un solo archivo: con valor oculta el selector y permite quitarlo", () => {
        const file = pdf("factura.pdf")
        const { onChange } = renderField({ value: uploadValues(file) })
        expect(screen.queryByLabelText("Adjunto", { selector: "input" })).toBeNull()
        expect(screen.getByText("factura.pdf")).toBeTruthy()
        fireEvent.click(screen.getByLabelText("Quitar factura.pdf"))
        expect(onChange).toHaveBeenCalledWith([])
    })

    it("varios: agrega a los existentes", () => {
        const first = pdf("a.pdf")
        const second = pdf("b.pdf")
        const { onChange } = renderField({ multiple: true, value: uploadValues(first) })
        fireEvent.change(input(), { target: { files: [second] } })
        expect(onChange).toHaveBeenCalledWith(uploadValues([first, second]))
    })

    it("varios: respeta el máximo de archivos y avisa", () => {
        const { onChange } = renderField({ multiple: true, maxFiles: 2, value: uploadValues(pdf("a.pdf")) })
        fireEvent.change(input(), { target: { files: [pdf("b.pdf"), pdf("c.pdf")] } })
        expect(onChange).toHaveBeenCalledTimes(1)
        expect(onChange.mock.calls[0][0]).toHaveLength(2)
        expect(screen.getByText(/Máximo 2 archivos/)).toBeTruthy()
    })

    it("rechaza los archivos que superan el tamaño máximo", () => {
        const { onChange } = renderField({ maxSizeMb: 1 })
        fireEvent.change(input(), { target: { files: [pdf("grande.pdf", 2 * 1024 * 1024)] } })
        expect(onChange).not.toHaveBeenCalled()
        expect(screen.getByText(/superan 1 MB/)).toBeTruthy()
    })

    it("deshabilitado: sin selector ni botón de quitar", () => {
        renderField({ disabled: true, value: uploadValues(pdf("a.pdf")) })
        expect(screen.queryByLabelText("Quitar a.pdf")).toBeNull()
        expect(document.querySelector("input[type=file]")).toBeNull()
    })

    it("muestra el error externo", () => {
        renderField({ error: "Adjunto obligatorio" })
        expect(screen.getByText("Adjunto obligatorio")).toBeTruthy()
    })
})

describe("AttachmentField · fuente entity", () => {
    const picker: React.ComponentProps<typeof AttachmentField>["renderEntityPicker"] = ({ onPick, trigger }) => (
        <div>
            {trigger}
            <Button type="button" onClick={() => onPick({ label: "sales.saleorder", id: 7, display: "OV-000007" })}>
                elegir OV
            </Button>
        </div>
    )

    it("sin renderEntityPicker la fuente entity no se ofrece", () => {
        renderField({ sources: ["upload", "entity"] })
        expect(screen.queryByText("Documento del ERP")).toBeNull()
    })

    it("la fuente nextcloud se ignora hasta la fase 3", () => {
        renderField({ sources: ["nextcloud"], renderEntityPicker: picker })
        expect(document.querySelector("input[type=file]")).toBeNull()
        expect(screen.queryByText("Documento del ERP")).toBeNull()
    })

    it("elegir una entidad entrega un valor entity", () => {
        const { onChange } = renderField({ sources: ["entity"], renderEntityPicker: picker })
        fireEvent.click(screen.getByText("elegir OV"))
        expect(onChange).toHaveBeenCalledWith([{ kind: "entity", label: "sales.saleorder", id: 7, display: "OV-000007" }])
    })

    it("no repite una entidad ya adjunta y avisa", () => {
        const value: AttachmentValue[] = [{ kind: "entity", label: "sales.saleorder", id: 7, display: "OV-000007" }]
        const { onChange } = renderField({ sources: ["entity"], multiple: true, value, renderEntityPicker: picker })
        fireEvent.click(screen.getByText("elegir OV"))
        expect(onChange).not.toHaveBeenCalled()
        expect(screen.getByText("OV-000007 ya está adjunto")).toBeTruthy()
    })

    it("con varias fuentes, archivo y entidad conviven en la lista", () => {
        const value: AttachmentValue[] = [
            { kind: "upload", file: pdf("plano.pdf") },
            { kind: "entity", label: "sales.saleorder", id: 7, display: "OV-000007" },
        ]
        renderField({ sources: ["upload", "entity"], multiple: true, value, renderEntityPicker: picker })
        expect(screen.getByText("plano.pdf")).toBeTruthy()
        expect(screen.getByText("OV-000007")).toBeTruthy()
    })
})

describe("AttachmentList", () => {
    const rows = [{ id: 1, name: "diseño.pdf", size: 2048, href: "https://x.test/a.pdf" }, { id: 2, name: "nota.txt", size: "1.0 KB" }]

    it("sin filas muestra el estado vacío, o nada con hideWhenEmpty", () => {
        const { rerender, container } = render(<TooltipProvider><AttachmentList attachments={[]} /></TooltipProvider>)
        expect(screen.getByText("No hay archivos adjuntos")).toBeTruthy()
        rerender(<TooltipProvider><AttachmentList attachments={[]} hideWhenEmpty /></TooltipProvider>)
        expect(container.querySelector("ul")).toBeNull()
    })

    it("fila con href abre por enlace; sin href usa onOpen", () => {
        const onOpen = vi.fn()
        render(<TooltipProvider><AttachmentList attachments={rows} onOpen={onOpen} /></TooltipProvider>)
        expect(screen.getByLabelText("Abrir diseño.pdf").getAttribute("href")).toBe("https://x.test/a.pdf")
        fireEvent.click(screen.getByLabelText("Descargar nota.txt"))
        expect(onOpen).toHaveBeenCalledWith(rows[1])
    })

    it("onRemove entrega la fila", () => {
        const onRemove = vi.fn()
        render(<TooltipProvider><AttachmentList attachments={rows} onRemove={onRemove} density="compact" /></TooltipProvider>)
        fireEvent.click(screen.getByLabelText("Quitar nota.txt"))
        expect(onRemove).toHaveBeenCalledWith(rows[1])
    })
})

describe("AttachmentField · fuente nextcloud", () => {
    const picker: React.ComponentProps<typeof AttachmentField>["renderNextcloudPicker"] = ({ onPick }) => (
        <Button type="button" onClick={() => onPick({ fileId: 12, path: "/a/arte.pdf", name: "arte.pdf", size: 2048 })}>
            elegir de Nextcloud
        </Button>
    )

    it("no ofrece Nextcloud si la integración no está activa", () => {
        renderField({ sources: ["upload", "nextcloud"], renderNextcloudPicker: picker, nextcloudEnabled: false })
        expect(screen.queryByRole("button", { name: /Desde Nextcloud/ })).toBeNull()
    })

    it("no ofrece Nextcloud sin explorador inyectado", () => {
        renderField({ sources: ["upload", "nextcloud"], nextcloudEnabled: true })
        expect(screen.queryByRole("button", { name: /Desde Nextcloud/ })).toBeNull()
    })

    it("agrega el archivo elegido como referencia nextcloud", () => {
        const { onChange } = renderField({ sources: ["upload", "nextcloud"], renderNextcloudPicker: picker, nextcloudEnabled: true })
        fireEvent.click(screen.getByRole("button", { name: /Desde Nextcloud/ }))
        fireEvent.click(screen.getByRole("button", { name: "elegir de Nextcloud" }))
        expect(onChange).toHaveBeenCalledWith([
            { kind: "nextcloud", fileId: 12, path: "/a/arte.pdf", name: "arte.pdf", size: 2048 },
        ])
    })

    it("avisa si el archivo ya está adjunto", () => {
        const value: AttachmentValue[] = [{ kind: "nextcloud", fileId: 12, path: "/a/arte.pdf", name: "arte.pdf", size: 2048 }]
        const { onChange } = renderField({ value, multiple: true, sources: ["nextcloud"], renderNextcloudPicker: picker, nextcloudEnabled: true })
        fireEvent.click(screen.getByRole("button", { name: /Desde Nextcloud/ }))
        fireEvent.click(screen.getByRole("button", { name: "elegir de Nextcloud" }))
        expect(onChange).not.toHaveBeenCalled()
        expect(screen.getByText("arte.pdf ya está adjunto")).toBeTruthy()
    })
})

