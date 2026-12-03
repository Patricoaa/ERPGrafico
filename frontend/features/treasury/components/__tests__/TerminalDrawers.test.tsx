import { fireEvent, render, screen } from "@testing-library/react"
import { vi, describe, it, expect, beforeEach } from "vitest"
import { DeviceDrawer } from "../DeviceDrawer"
import { ProviderDrawer } from "../ProviderDrawer"
import type { PaymentTerminalDevice, PaymentTerminalProvider } from "../../types"

const m = vi.hoisted(() => ({ can: vi.fn<(permission: string) => boolean>(() => true) }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: m.can }) }))
vi.mock("@/features/comments", () => ({ EntitySidebar: () => null, auditTypeForLabel: () => null }))
vi.mock("@/components/providers", () => ({ useGlobalModals: () => ({ openEntity: vi.fn() }) }))
vi.mock("@/components/selectors/AccountSelector", () => ({ AccountSelector: () => null }))
vi.mock("@/components/selectors/TreasuryAccountSelector", () => ({ TreasuryAccountSelector: () => null }))
vi.mock("@/components/selectors/AdvancedContactSelector", () => ({ AdvancedContactSelector: () => null }))
vi.mock("@/components/selectors/ProductSelector", () => ({ ProductSelector: () => null }))
vi.mock("../../hooks/useTerminalProviders", () => ({
    useTerminalProviders: () => ({ providers: [], createProvider: vi.fn(), updateProvider: vi.fn(), deleteProvider: vi.fn() }),
    useTerminalDevices: () => ({ devices: [], createDevice: vi.fn(), updateDevice: vi.fn(), deleteDevice: vi.fn() }),
}))

const device: PaymentTerminalDevice = { id: 2, name: "TUU Caja 01", provider: 1, serial_number: "SN-1", status: "ACTIVE", is_active: true }
const provider: PaymentTerminalProvider = {
    id: 1, name: "TUU", provider_type: "TUU", supplier: 3, commission_expense_account: 4, commission_iva_account: 5,
    receivable_account: 6, bank_treasury_account: null, default_deposit_account: null, commission_product: null, has_api_key: false, is_active: true,
}
const openMenu = () => fireEvent.pointerDown(screen.getByRole("button", { name: "Acciones" }), { button: 0, ctrlKey: false })

describe("DeviceDrawer sobre EntityDrawer (ADR-0170)", () => {
    beforeEach(() => { m.can.mockReset(); m.can.mockReturnValue(true) })

    it("creación: «Nuevo Terminal de cobro» y pie «Crear Terminal de cobro»", () => {
        render(<DeviceDrawer open onOpenChange={vi.fn()} />)
        expect(screen.getByText("Nuevo Terminal de cobro")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Crear Terminal de cobro" })).toBeInTheDocument()
    })

    it("con registro: «Guardar cambios» y el ⋮ ofrece Eliminar", () => {
        render(<DeviceDrawer open onOpenChange={vi.fn()} device={device} />)
        expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeEnabled()
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Eliminar" })).toBeInTheDocument()
    })

    it("sin permiso: aviso y campos deshabilitados", () => {
        m.can.mockReturnValue(false)
        render(<DeviceDrawer open onOpenChange={vi.fn()} device={device} />)
        expect(screen.getByText("No tienes permiso para editar terminal de cobro")).toBeInTheDocument()
        expect(screen.getByDisplayValue("TUU Caja 01")).toBeDisabled()
    })
})

describe("ProviderDrawer sobre EntityDrawer (ADR-0170)", () => {
    beforeEach(() => { m.can.mockReset(); m.can.mockReturnValue(true) })

    it("creación: pie «Crear Proveedor de terminal de cobro»", () => {
        render(<ProviderDrawer open onOpenChange={vi.fn()} />)
        expect(screen.getByRole("button", { name: "Crear Proveedor de terminal de cobro" })).toBeInTheDocument()
    })

    it("con registro: «Guardar cambios» y el ⋮ ofrece Archivar (el backend no permite borrar proveedores)", () => {
        render(<ProviderDrawer open onOpenChange={vi.fn()} provider={provider} />)
        expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeEnabled()
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Archivar" })).toBeInTheDocument()
        expect(screen.queryByRole("menuitem", { name: "Eliminar" })).not.toBeInTheDocument()
    })

    it("sin permiso: aviso y campos deshabilitados", () => {
        m.can.mockReturnValue(false)
        render(<ProviderDrawer open onOpenChange={vi.fn()} provider={provider} />)
        expect(screen.getByText("No tienes permiso para editar proveedor de terminal de cobro")).toBeInTheDocument()
        expect(screen.getByDisplayValue("TUU")).toBeDisabled()
    })
})
