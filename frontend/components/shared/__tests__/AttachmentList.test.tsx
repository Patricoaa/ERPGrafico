import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { TooltipProvider } from "@/components/ui/tooltip"
import { AttachmentList } from "../AttachmentList"

function renderList(attachments: Parameters<typeof AttachmentList>[0]["attachments"]) {
    return render(
        <TooltipProvider>
            <AttachmentList attachments={attachments} onOpen={vi.fn()} />
        </TooltipProvider>,
    )
}

describe("AttachmentList", () => {
    it("ofrece descarga en un archivo guardado", () => {
        renderList([{ id: 1, name: "orden.pdf", size: 10 }])
        expect(screen.getByRole("button", { name: "Descargar orden.pdf" })).toBeInTheDocument()
    })

    it("no ofrece descarga en una referencia con nameSlot (Nextcloud, entidad)", () => {
        renderList([{ id: 2, name: "ref", nameSlot: <span>ref</span> }])
        expect(screen.queryByRole("button", { name: /Descargar/ })).not.toBeInTheDocument()
    })
})
