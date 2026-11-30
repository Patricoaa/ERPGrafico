import { render, screen, fireEvent } from "@testing-library/react"
import { vi, describe, it, expect, beforeEach } from "vitest"

import { useCreatePanelRoute, type UseCreatePanelRouteOptions } from "../useCreatePanelRoute"

const nav = vi.hoisted(() => ({ query: "", replace: vi.fn() }))

vi.mock("next/navigation", () => ({
    usePathname: () => "/inventory/uoms",
    useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
    useSearchParams: () => new URLSearchParams(nav.query),
}))

function Probe({ options }: { options?: UseCreatePanelRouteOptions }) {
    const panel = useCreatePanelRoute(options)
    return (
        <div>
            <span>{`open:${panel.open} tab:${panel.tab.id}`}</span>
            <button onClick={panel.close}>cerrar</button>
        </div>
    )
}

const status = () => screen.getByText(/^open:/).textContent

/** Panel de creación de la página (ADR-0168: no abre registros ni lee `?selected`). */
describe("useCreatePanelRoute", () => {
    beforeEach(() => { nav.query = ""; nav.replace.mockReset() })

    it("stays closed without ?modal and ignores ?selected / ?action", () => {
        nav.query = "selected=5&action=edit"
        render(<Probe />)
        expect(status()).toBe("open:false tab:null")
    })

    it("opens with ?modal=new and closes keeping the other params", () => {
        nav.query = "modal=new&search=kg"
        render(<Probe />)
        expect(status()).toBe("open:true tab:null")
        fireEvent.click(screen.getByText("cerrar"))
        expect(nav.replace).toHaveBeenCalledWith("/inventory/uoms?search=kg", { scroll: false })
    })

    it("uses its own createValue", () => {
        nav.query = "modal=new-device"
        render(<Probe options={{ createValue: "new-device" }} />)
        expect(status()).toBe("open:true tab:null")
        nav.query = "modal=new"
        render(<Probe options={{ createValue: "new-device" }} />)
        expect(screen.getAllByText(/^open:/)[1].textContent).toBe("open:false tab:null")
    })

    it("opens from external state and closing notifies it without touching the URL", () => {
        const onOpenChange = vi.fn()
        render(<Probe options={{ external: { open: true, onOpenChange } }} />)
        expect(status()).toBe("open:true tab:null")
        fireEvent.click(screen.getByText("cerrar"))
        expect(onOpenChange).toHaveBeenCalledWith(false)
        expect(nav.replace).not.toHaveBeenCalled()
    })

    it("never opens while disabled", () => {
        nav.query = "modal=new"
        render(<Probe options={{ enabled: false }} />)
        expect(status()).toBe("open:false tab:null")
    })
})
