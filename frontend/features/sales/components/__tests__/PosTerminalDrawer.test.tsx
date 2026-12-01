import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { vi, describe, it, expect, beforeEach } from "vitest"
import { PosTerminalDrawer } from "../PosTerminalDrawer"
import type { Terminal } from "@/features/treasury"

const m = vi.hoisted(() => ({
    can: vi.fn<(permission: string) => boolean>(() => true),
    saveTerminal: vi.fn(async () => undefined),
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: m.can }) }))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: ({ entityType }: { entityType: string }) => <div data-testid="rail">{entityType}</div>,
}))
vi.mock("@/features/documents", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/documents")>(),
    useDocumentRelations: () => ({ data: undefined }),
    relationsTotal: () => 0,
    DocumentRelationsTab: () => <div>relaciones</div>,
}))
vi.mock("@/features/treasury", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/treasury")>(),
    usePaymentMethods: () => ({ methods: [] }),
    useTerminalDevices: () => ({ devices: [] }),
}))
vi.mock("../../hooks/usePosTerminals", () => ({
    usePosTerminals: () => ({ saveTerminal: m.saveTerminal, terminals: [], toggleActive: vi.fn(), deleteTerminal: vi.fn() }),
}))
vi.mock("../../hooks/usePosTerminalRecordActions", () => ({
    usePosTerminalRecordActions: () => ({ ctx: { onEdit: vi.fn(), onToggleActive: vi.fn(), onDelete: vi.fn() }, dialogs: null }),
}))

const caja = { id: 4, code: "T-1", name: "Mostrador", location: "", is_active: true, allowed_payment_methods: [], pos_session_locked: false } as Terminal
const openMenu = () => fireEvent.pointerDown(screen.getByRole("button", { name: "Acciones" }), { button: 0, ctrlKey: false })

describe("PosTerminalDrawer sobre EntityDrawer master (ADR-0170)", () => {
    beforeEach(() => { m.can.mockReset(); m.can.mockReturnValue(true); m.saveTerminal.mockClear() })

    it("creación: pie «Crear Punto de Venta» y sin pestañas", () => {
        render(<PosTerminalDrawer open onOpenChange={vi.fn()} terminal={null} />)
        expect(screen.getByRole("button", { name: "Crear Punto de Venta" })).toBeInTheDocument()
        expect(screen.queryByRole("tab", { name: /Relaciones/ })).toBeNull()
    })

    it("con registro: pestañas, riel y ⋮ con Desactivar y Eliminar", () => {
        render(<PosTerminalDrawer open onOpenChange={vi.fn()} terminal={caja} />)
        expect(screen.getByRole("tab", { name: /Configuración/ })).toBeInTheDocument()
        expect(screen.getByRole("tab", { name: /Relaciones/ })).toBeInTheDocument()
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Desactivar" })).toBeInTheDocument()
        expect(screen.getByRole("menuitem", { name: "Eliminar" })).toBeInTheDocument()
    })

    it("sin permiso: aviso, campos deshabilitados y relaciones navegable", () => {
        m.can.mockReturnValue(false)
        render(<PosTerminalDrawer open onOpenChange={vi.fn()} terminal={caja} />)
        expect(screen.getByText("No tienes permiso para editar caja pos")).toBeInTheDocument()
        expect(screen.getByDisplayValue("Mostrador")).toBeDisabled()
        expect(screen.getByRole("tab", { name: /Relaciones/ })).toBeEnabled()
    })

    it("con sesión POS abierta: aviso propio, campos y guardado bloqueados", () => {
        render(<PosTerminalDrawer open onOpenChange={vi.fn()} terminal={{ ...caja, pos_session_locked: true }} />)
        expect(screen.getByText("Sesión POS abierta")).toBeInTheDocument()
        expect(screen.getByDisplayValue("Mostrador")).toBeDisabled()
        expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeDisabled()
    })

    it("guarda con el id y cierra", async () => {
        const onOpenChange = vi.fn()
        render(<PosTerminalDrawer open onOpenChange={onOpenChange} terminal={caja} />)
        fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }))
        await waitFor(() => expect(m.saveTerminal).toHaveBeenCalledWith(expect.objectContaining({ id: 4 })))
        await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    })
})
