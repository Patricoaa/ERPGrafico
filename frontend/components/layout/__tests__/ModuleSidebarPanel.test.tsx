import { render, screen, fireEvent, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, it, expect, vi, beforeEach } from "vitest"
import type { NavigationConfig } from "@/components/providers/HeaderProvider"

import { ModuleSidebarPanel } from "../ModuleSidebarPanel"

const mocks = vi.hoisted(() => ({
    can: vi.fn((permission: string | null) => permission !== "__deny__"),
    pathname: "/sales/docs",
}))

vi.mock("next/navigation", () => ({
    usePathname: () => mocks.pathname,
    useRouter: () => ({ push: vi.fn() }),
}))
vi.mock("@/contexts/BrandingProvider", () => ({
    useBranding: () => ({ logo: null, company: { trade_name: "ACME S.A." } }),
}))
vi.mock("@/contexts/AuthContext", () => ({
    useAuth: () => ({ user: { username: "pato" }, can: mocks.can, logout: vi.fn() }),
}))
vi.mock("@/hooks/useThemeSync", () => ({
    useThemeSync: () => ({ changeTheme: vi.fn(), isSyncing: false }),
}))
vi.mock("@/components/providers/GlobalModalProvider", () => ({
    useGlobalModals: () => ({ tabs: [] }),
    useGlobalModalActions: () => ({ openEntity: vi.fn(), runGuarded: (action: () => void) => action() }),
}))
vi.mock("@/features/notifications/hooks/useNotifications", () => ({ useNotifications: () => {} }))
vi.mock("@/features/workflow", () => ({ getTasks: () => Promise.resolve([]) }))
vi.mock("@/hooks/useUniversalSearch", () => ({ useUniversalSearch: () => ({ results: [], isLoading: false }) }))
vi.mock("@/components/shared", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/components/shared")>()
    return {
        ...actual,
        UniversalSearch: ({ renderTrigger }: { renderTrigger?: (open: () => void) => React.ReactNode }) => (
            <>{renderTrigger?.(() => {})}</>
        ),
    }
})

const navigation: NavigationConfig = {
    moduleName: "Ventas",
    tabs: [{ value: "docs", label: "Documentos", href: "/sales/docs" }],
    activeValue: "docs",
}

const renderPanel = (props: Partial<React.ComponentProps<typeof ModuleSidebarPanel>> = {}) =>
    render(
        <ModuleSidebarPanel
            currentModuleId="sales"
            navigation={navigation}
            onProfileOpen={vi.fn()}
            {...props}
        />
    )

/** ADR-0162: el orden de los bloques es parte del contrato del panel. */
describe("ModuleSidebarPanel", () => {
    beforeEach(() => {
        mocks.can.mockImplementation(() => true)
        mocks.pathname = "/sales/docs"
    })

    it("shows the company identity in the header, with the name and initials fallback when there is no logo", () => {
        renderPanel()
        expect(screen.getByText("ACME S.A.")).toBeInTheDocument()
        expect(screen.getByText("AC")).toBeInTheDocument()
        expect(screen.getByRole("link", { name: "Inicio" })).toBeInTheDocument()
    })

    it("lleva «Inicio» al módulo donde trabaja la persona, no a uno fijo (ADR-0242)", () => {
        const granted = ["sales.view_dashboard_sales", "sales.add_saleorder"]
        mocks.can.mockImplementation((permission) => !!permission && granted.includes(permission))
        renderPanel()
        expect(screen.getByRole("link", { name: "Inicio" })).toHaveAttribute("href", "/sales/docs")
    })

    it("deja Buscar y Bandeja en el riel y pinta el Punto de Venta en el pie, sobre Configuración", () => {
        renderPanel()
        expect(screen.queryByText("Buscar")).toBeNull()
        expect(screen.queryByText("Bandeja de entrada")).toBeNull()
        const pos = screen.getByRole("button", { name: "Punto de Venta" })
        const config = screen.getByRole("link", { name: "Configuración" })
        const cuenta = screen.getByRole("button", { name: /pato/i })
        expect(screen.getByRole("button", { name: "Contabilidad" }).compareDocumentPosition(pos) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(pos.compareDocumentPosition(config) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(config.compareDocumentPosition(cuenta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it("lists every module as a first-level accordion with no direct link", () => {
        renderPanel()
        const nav = screen.getByRole("navigation", { name: "Módulos y vistas" })
        const moduleLabels = ["Contabilidad", "Ventas", "Contactos", "Inventario", "Producción", "Tesorería", "Compras", "Finanzas", "RRHH", "Seguridad"]
        for (const label of moduleLabels) {
            expect(within(nav).getByRole("button", { name: label })).toHaveAttribute("aria-expanded")
            expect(within(nav).queryByRole("link", { name: label })).toBeNull()
        }
        expect(within(nav).getByRole("button", { name: "Ventas" })).toHaveAttribute("aria-expanded", "true")
        expect(within(nav).getByRole("link", { name: "Documentos" })).toHaveAttribute("aria-current", "page")
    })

    it("collapses and expands the active module's views from the first level", () => {
        renderPanel()
        const nav = screen.getByRole("navigation", { name: "Módulos y vistas" })
        const active = within(nav).getByRole("button", { name: "Ventas" })
        fireEvent.click(active)
        expect(active).toHaveAttribute("aria-expanded", "false")
        expect(within(nav).queryByRole("link", { name: "Documentos" })).toBeNull()
        fireEvent.click(active)
        expect(active).toHaveAttribute("aria-expanded", "true")
        expect(within(nav).getByRole("link", { name: "Documentos" })).toHaveAttribute("aria-current", "page")
    })

    it("expands any inactive module, collapsing the open one, without navigating", () => {
        renderPanel()
        const nav = screen.getByRole("navigation", { name: "Módulos y vistas" })
        const accounting = within(nav).getByRole("button", { name: "Contabilidad" })
        expect(accounting).toHaveAttribute("aria-expanded", "false")
        expect(within(nav).queryByRole("link", { name: "Plan de Cuentas" })).toBeNull()

        fireEvent.click(accounting)
        expect(accounting).toHaveAttribute("aria-expanded", "true")
        expect(within(nav).getByRole("link", { name: "Plan de Cuentas" })).toHaveAttribute("href", "/accounting/ledger")
        // Un solo módulo abierto a la vez: abrir Contabilidad cierra Ventas
        expect(within(nav).getByRole("button", { name: "Ventas" })).toHaveAttribute("aria-expanded", "false")

        fireEvent.click(accounting)
        expect(accounting).toHaveAttribute("aria-expanded", "false")
        expect(within(nav).queryByRole("link", { name: "Plan de Cuentas" })).toBeNull()
    })

    it("hides modules and POS without permission", () => {
        mocks.can.mockImplementation((permission: string | null) => permission !== "sales.view_dashboard_sales" && permission !== "inventory.view_dashboard_inventory")
        renderPanel()
        expect(screen.queryByText("Punto de Venta")).toBeNull()
        expect(screen.queryByRole("button", { name: "Inventario" })).toBeNull()
        expect(screen.getByRole("button", { name: "Contabilidad" })).toBeInTheDocument()
    })

    it("ya no lista la calculadora (vive en el riel) y mantiene Punto de Venta, Configuración y el usuario en el pie", () => {
        renderPanel()
        expect(screen.queryByText("Calculadora de Costos")).toBeNull()
        expect(screen.getByRole("button", { name: "Punto de Venta" })).toBeInTheDocument()
        expect(screen.getByRole("link", { name: "Configuración" })).toHaveAttribute("href", "/settings")
        const cuenta = screen.getByRole("button", { name: /pato/i })
        expect(cuenta).toBeInTheDocument()
        expect(cuenta.querySelector(".lucide-chevron-right")).toBeNull()
    })

    it("colapsado deja solo iconos con nombre accesible y abre las vistas en un panel", async () => {
        const user = userEvent.setup()
        renderPanel({ collapsed: true, onToggleCollapsed: vi.fn() })
        expect(screen.queryByRole("link", { name: "Documentos" })).toBeNull()
        await user.click(screen.getByRole("button", { name: "Ventas" }))
        expect(screen.getByRole("link", { name: "Documentos" })).toHaveAttribute("href", "/sales/docs")
        expect(screen.getByRole("button", { name: "Expandir menú" })).toBeInTheDocument()
    })

    it("el botón de contraer solo existe cuando el riel es colapsable", () => {
        const onToggle = vi.fn()
        renderPanel({ onToggleCollapsed: onToggle })
        fireEvent.click(screen.getByRole("button", { name: "Contraer menú" }))
        expect(onToggle).toHaveBeenCalledTimes(1)
    })
})
