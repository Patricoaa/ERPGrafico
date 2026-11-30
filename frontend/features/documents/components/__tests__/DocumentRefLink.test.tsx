import { render, screen, fireEvent } from "@testing-library/react"
import { vi, describe, it, expect, beforeEach } from "vitest"

import { DocumentRefLink } from "../DocumentRefLink"

const { openEntityMock, pushMock } = vi.hoisted(() => ({ openEntityMock: vi.fn(), pushMock: vi.fn() }))

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: pushMock, replace: vi.fn() }) }))
vi.mock("@/components/providers/GlobalModalProvider", () => ({
    useGlobalModalActions: () => ({ openEntity: openEntityMock, runGuarded: (action: () => void) => action() }),
}))
vi.mock("@/lib/entity-drawers", () => ({
    hasEntityDrawer: (label: string) => ["contacts.contact", "sales.saleorder"].includes(label),
}))

/** ADR-0168: el enlace a un documento es un `<a href>` real que abre en sitio con clic normal. */
describe("DocumentRefLink", () => {
    beforeEach(() => { openEntityMock.mockReset(); pushMock.mockReset() })

    it("is a real link to the document's ?open URL", () => {
        render(<DocumentRefLink label="sales.saleorder" id={9} display="OV-9" />)
        expect(screen.getByRole("link", { name: "OV-9" })).toHaveAttribute("href", "/sales/dtes/orders?open=sales.saleorder:9")
    })

    it("a plain click opens the tab in place and does not bubble to a clickable row", () => {
        const rowClick = vi.fn()
        render(
            <div onClick={rowClick}>
                <DocumentRefLink label="contacts.contact" id={7} display="Cliente" mono={false} />
            </div>,
        )

        fireEvent.click(screen.getByRole("link", { name: "Cliente" }))

        expect(openEntityMock).toHaveBeenCalledWith("contacts.contact", 7, undefined, undefined, { display: "Cliente" })
        expect(pushMock).not.toHaveBeenCalled()
        expect(rowClick).not.toHaveBeenCalled()
    })

    it("a ctrl/cmd click is left to the browser (new tab) and does not open in place", () => {
        render(<DocumentRefLink label="sales.saleorder" id={9} display="OV-9" />)

        const notPrevented = fireEvent.click(screen.getByRole("link", { name: "OV-9" }), { ctrlKey: true })

        expect(notPrevented).toBe(true)
        expect(openEntityMock).not.toHaveBeenCalled()
    })

    it("reads a backend DocumentRef and opens its `open` record", () => {
        render(<DocumentRefLink documentRef={{ label: "sales.saledelivery", id: 4, display_id: "DES-4", open: { label: "sales.saleorder", id: 5 } }} />)
        expect(screen.getByRole("link", { name: "DES-4" })).toHaveAttribute("href", "/sales/dtes/orders?open=sales.saleorder:5")
    })

    it("shows a type the app cannot open as plain text", () => {
        render(<DocumentRefLink label="unknown.thing" id={1} display="X-1" />)
        expect(screen.queryByRole("link")).toBeNull()
        expect(screen.getByText("X-1")).toBeInTheDocument()
    })
})
