import { render, screen, fireEvent } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { vi, describe, it, expect, beforeEach } from "vitest"
import { FileText } from "lucide-react"

import { WorkspaceTabBar } from "../WorkspaceTabBar"

const modals = vi.hoisted(() => ({
    tabs: [] as Array<{ key: string; kind: "entity" | "tool"; title: string; name?: string; description: string; icon: unknown; active: boolean }>,
    activateTab: vi.fn(),
    closeTab: vi.fn(),
    closeTabs: vi.fn(),
    showPage: vi.fn(),
}))

vi.mock("@/components/providers/GlobalModalProvider", () => ({ useGlobalModals: () => modals }))

const page = { title: "Órdenes de Venta", description: "Pedidos de clientes", icon: FileText }
const tab = (key: string, title: string, active = false) => ({ key, kind: "entity" as const, title, description: `Documento ${title}`, icon: FileText, active })

/** ADR-0101: la barra de trabajo es el primer panel; todas las pestañas comparten estilo. */
describe("WorkspaceTabBar", () => {
    beforeEach(() => {
        modals.tabs = []
        modals.activateTab.mockReset(); modals.closeTab.mockReset(); modals.closeTabs.mockReset(); modals.showPage.mockReset()
    })

    it("always shows the page chosen in the rail as the first tab, active when nothing else is open", () => {
        render(<WorkspaceTabBar page={page} />)
        const [pageTab] = screen.getAllByRole("tab")
        expect(pageTab).toHaveTextContent("Órdenes de Venta")
        expect(pageTab).toHaveAttribute("aria-selected", "true")
        expect(screen.getByRole("heading", { level: 1, name: "Órdenes de Venta" })).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: /Cerrar Órdenes de Venta/ })).toBeNull()
    })

    it("lists the open documents after it; the page tab goes back to the list without closing them", () => {
        modals.tabs = [tab("sales.saleorder:1", "OV-1"), tab("billing.invoice:9", "FAC-9", true)]
        render(<WorkspaceTabBar page={page} />)

        const tabs = screen.getAllByRole("tab")
        expect(tabs.map((t) => t.getAttribute("aria-selected"))).toEqual(["false", "false", "true"])
        expect(tabs[2]).toHaveAttribute("tabindex", "0")
        expect(tabs[0]).toHaveAttribute("tabindex", "-1")

        fireEvent.click(tabs[1])
        expect(modals.activateTab).toHaveBeenCalledWith("sales.saleorder:1")

        fireEvent.click(tabs[0])
        expect(modals.showPage).toHaveBeenCalledTimes(1)

        fireEvent.click(screen.getByRole("button", { name: "Cerrar FAC-9" }))
        expect(modals.closeTab).toHaveBeenCalledWith("billing.invoice:9")
    })

    it("la activa lleva fondo y línea superior; las inactivas no tienen caja y se separan entre sí", () => {
        modals.tabs = [tab("a.b:1", "A-1", true), tab("a.b:2", "A-2"), tab("a.b:3", "A-3")]
        const { container } = render(<WorkspaceTabBar page={page} />)

        const [pageTab, activeTab, idleTab, lastTab] = screen.getAllByRole("tab").map((el) => el.parentElement as HTMLElement)
        const surface = (el: HTMLElement) => el.querySelector("[data-tab-surface]")
        expect(surface(activeTab)).toHaveClass("bg-card", "border-t-2", "border-primary")
        expect(activeTab.querySelector('[role="tab"]')).toHaveClass("font-medium")
        for (const idle of [pageTab, idleTab, lastTab]) {
            expect(surface(idle)).toHaveClass("group-hover/tab:bg-background")
            expect(surface(idle)?.className.split(/\s+/)).not.toContain("bg-card")
        }
        expect(idleTab.querySelector("[data-tab-separator]")).toBeNull() // va tras la activa
        expect(lastTab.querySelector("[data-tab-separator]")).not.toBeNull()
        expect(container.querySelector("[data-page-divider]")).not.toBeNull()
        for (const el of [activeTab, idleTab, lastTab]) expect(el).toHaveClass("min-w-28")
        expect(screen.getByRole("tablist")).toHaveClass("overflow-x-auto", "hidden", "md:flex")
    })

    it("nombra cada documento con su nombre y código", () => {
        modals.tabs = [{ ...tab("contacts.contact:22", "CON-22", true), name: "ANTALIS" }]
        render(<WorkspaceTabBar page={page} />)
        expect(screen.getAllByRole("tab")[1]).toHaveTextContent("ANTALIS · CON-22")
        expect(screen.getByRole("button", { name: "Cerrar ANTALIS · CON-22" })).toBeInTheDocument()
    })

    it("el menú de pestañas lista todo y cierra las demás de una vez", async () => {
        const user = userEvent.setup()
        modals.tabs = [tab("a.b:1", "A-1", true), tab("a.b:2", "A-2"), tab("a.b:3", "A-3")]
        render(<WorkspaceTabBar page={page} />)

        await user.click(screen.getByRole("button", { name: "Pestañas abiertas (4)" }))
        expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(
            ["Órdenes de Venta", "A-1", "A-2", "A-3", "Cerrar la actual", "Cerrar las demás"])
        await user.click(screen.getByRole("menuitem", { name: "Cerrar las demás" }))
        expect(modals.closeTabs).toHaveBeenCalledWith(["a.b:2", "a.b:3"])
    })

    it("la cruz de cierre no pinta fondo al pasar el ratón", () => {
        modals.tabs = [tab("a.b:1", "A-1", true)]
        render(<WorkspaceTabBar page={page} />)
        const close = screen.getByRole("button", { name: "Cerrar A-1" })
        expect(close).toHaveClass("hover:!bg-transparent")
        expect(close.className).not.toContain("hover:bg-foreground/10")
    })

    it("admite N pestañas: se comprimen y la activa se desplaza a la vista", () => {
        const scrollIntoView = vi.fn()
        Object.defineProperty(Element.prototype, "scrollIntoView", { configurable: true, value: scrollIntoView })
        modals.tabs = Array.from({ length: 12 }, (_, i) => tab(`a.b:${i}`, `D-${i}`, i === 11))
        render(<WorkspaceTabBar page={page} />)
        expect(screen.getAllByRole("tab")).toHaveLength(13)
        expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" })
    })

    it("has no module navigation links nor a permanent calculator button", () => {
        render(<WorkspaceTabBar page={page} />)
        expect(screen.queryByRole("link")).toBeNull()
        expect(screen.queryByRole("button", { name: /Calculadora/ })).toBeNull()
    })

    it("moves focus with the arrow keys and closes the focused document tab with Delete", () => {
        modals.tabs = [tab("a.b:1", "A-1", true), tab("a.b:2", "A-2")]
        render(<WorkspaceTabBar page={page} />)
        const [first, second] = screen.getAllByRole("tab")

        first.focus()
        fireEvent.keyDown(first, { key: "Delete" })
        expect(modals.closeTab).not.toHaveBeenCalled() // la pestaña de la página no se cierra

        fireEvent.keyDown(first, { key: "ArrowRight" })
        expect(second).toHaveFocus()
        fireEvent.keyDown(second, { key: "Delete" })
        expect(modals.closeTab).toHaveBeenCalledWith("a.b:1")
    })

    it("closes a tab with the middle button", () => {
        modals.tabs = [tab("a.b:1", "A-1", true)]
        render(<WorkspaceTabBar page={page} />)
        fireEvent(screen.getAllByRole("tab")[1], new MouseEvent("auxclick", { bubbles: true, button: 1 }))
        expect(modals.closeTab).toHaveBeenCalledWith("a.b:1")
    })

    it("hosts breadcrumbs, actions and tools at the far right, and the nav button on the left", () => {
        render(
            <WorkspaceTabBar
                page={page}
                breadcrumbs={[{ label: "Banco", href: "/banks/1" }, { label: "Cartola" }]}
                actions={<span>Nuevo</span>}
                tools={<div>herramientas</div>}
                leading={<span>Menú</span>}
            />
        )
        expect(screen.getByRole("link", { name: "Banco" })).toHaveAttribute("href", "/banks/1")
        expect(screen.getByText("Cartola")).toBeInTheDocument()
        const actions = screen.getByText("Nuevo")
        const tools = screen.getByText("herramientas")
        expect(actions.compareDocumentPosition(tools) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(screen.getByText("Menú")).toBeInTheDocument()
    })

    it("shows a skeleton while the view has not published its header", () => {
        render(<WorkspaceTabBar page={null} />)
        expect(screen.getAllByRole("tab")).toHaveLength(1)
    })
})
