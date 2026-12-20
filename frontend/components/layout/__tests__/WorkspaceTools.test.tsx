import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent } from "@testing-library/react"
import { WorkspaceTools } from "../WorkspaceTools"

const mocks = vi.hoisted(() => ({
    pathname: "/sales/docs",
    moduleSettings: null as null | { moduleId: string; settings: { label: string; open: () => void } },
}))

vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname }))
vi.mock("@/components/providers/HeaderProvider", () => ({ useHeader: () => ({ moduleSettings: mocks.moduleSettings }), useAnalyticsAction: () => null }))

function renderTools(props: Partial<React.ComponentProps<typeof WorkspaceTools>> = {}) {
    const handlers = { onSearchOpen: vi.fn(), onCalculatorOpen: vi.fn(), onInboxOpen: vi.fn() }
    render(<WorkspaceTools pendingTasksCount={0} {...handlers} {...props} />)
    return handlers
}

describe("WorkspaceTools", () => {
    beforeEach(() => {
        mocks.pathname = "/sales/docs"
        mocks.moduleSettings = null
    })

    it("muestra Buscar, Calculadora y Bandeja en ese orden, sin separador inicial", () => {
        renderTools()
        const buttons = screen.getAllByRole("button").map(b => b.getAttribute("aria-label"))
        expect(buttons).toEqual(["Buscar (Ctrl\u00a0K)", "Calculadora de Costos", "Bandeja de entrada"])
        const toolbar = screen.getByRole("toolbar", { name: "Herramientas" })
        expect(toolbar).toHaveClass("gap-0.5")
        expect(toolbar.className).not.toContain("border-l")
        expect(toolbar.className).not.toContain("pl-")
        expect(screen.getByRole("button", { name: "Calculadora de Costos" })).toHaveClass("w-10", "px-2")
        expect(screen.getByRole("button", { name: "Bandeja de entrada" })).toHaveClass("w-10", "px-2")
    })

    it("cada herramienta abre su modal", () => {
        const { onSearchOpen, onCalculatorOpen, onInboxOpen } = renderTools()
        fireEvent.click(screen.getByRole("button", { name: "Buscar (Ctrl\u00a0K)" }))
        fireEvent.click(screen.getByRole("button", { name: "Calculadora de Costos" }))
        fireEvent.click(screen.getByRole("button", { name: "Bandeja de entrada" }))
        expect(onSearchOpen).toHaveBeenCalledTimes(1)
        expect(onCalculatorOpen).toHaveBeenCalledTimes(1)
        expect(onInboxOpen).toHaveBeenCalledTimes(1)
    })

    it("muestra el ⚙ del módulo activo y no los botones como pestañas con estado pulsado", () => {
        const open = vi.fn()
        mocks.moduleSettings = { moduleId: "sales", settings: { label: "Configuración de Ventas", open } }
        renderTools()
        fireEvent.click(screen.getByRole("button", { name: "Configuración de Ventas" }))
        expect(open).toHaveBeenCalled()
        for (const button of screen.getAllByRole("button")) {
            expect(button).not.toHaveAttribute("aria-pressed")
        }
    })

    it("oculta el ⚙ si la configuración publicada es de otro módulo", () => {
        mocks.moduleSettings = { moduleId: "sales", settings: { label: "Configuración de Ventas", open: vi.fn() } }
        mocks.pathname = "/settings"
        renderTools()
        expect(screen.queryByRole("button", { name: "Configuración de Ventas" })).toBeNull()
    })

    it("insignia de pendientes: 99+ sobre 99 y nada en cero", () => {
        const { unmount } = render(<WorkspaceTools pendingTasksCount={120} onSearchOpen={vi.fn()} onCalculatorOpen={vi.fn()} onInboxOpen={vi.fn()} />)
        expect(screen.getByText("99+")).toBeInTheDocument()
        unmount()
        renderTools({ pendingTasksCount: 0 })
        expect(screen.queryByText("0")).toBeNull()
    })
})
