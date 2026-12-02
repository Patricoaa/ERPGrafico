import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { vi, describe, it, expect, beforeEach } from "vitest"
import ContactDrawer from "../ContactDrawer"
import type { Contact } from "../../types"

const m = vi.hoisted(() => ({
    can: vi.fn<(permission: string) => boolean>(() => true),
    createContact: vi.fn(async (v: unknown) => ({ id: 99, ...(v as object) })),
    updateContact: vi.fn(async (a: { id: number }) => ({ id: a.id })),
    defaultCustomer: null as { id: number; name: string } | null,
    taxError: null as string | null,
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: m.can }) }))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: ({ entityType }: { entityType: string }) => <div data-testid="rail">{entityType}</div>,
}))
vi.mock("@/features/documents", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/documents")>(),
    DocumentRelationsTab: () => <div>Relaciones del contacto</div>,
}))
vi.mock("@/components/providers", () => ({ useGlobalModals: () => ({ openEntity: vi.fn() }) }))
vi.mock("../../hooks/useContacts", () => ({
    useContactMutations: () => ({ createContact: m.createContact, updateContact: m.updateContact, archiveContact: vi.fn(), isCreating: false, isUpdating: false }),
    useContactInsights: () => ({ data: { sales: { count: 2, orders: [] }, purchases: { count: 0, orders: [] }, work_orders: { count: 0, orders: [] } } }),
    useContact: () => ({ data: undefined }),
    useContactCreditLedger: () => ({ data: [], isLoading: false }),
}))
vi.mock("../../hooks/useContactDefaults", () => ({
    useDefaultCustomer: () => ({ defaultCustomer: m.defaultCustomer }),
    useDefaultVendor: () => ({ defaultVendor: null }),
}))
vi.mock("@/lib/errors", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/lib/errors")>(),
    getFieldErrorMessage: () => m.taxError,
}))
vi.mock("../contact/InsightsTable", () => ({ InsightsTable: ({ title }: { title: string }) => <div>{title}</div> }))
vi.mock("../contact/CreditLedgerTable", () => ({ CreditLedgerTable: () => <div>Cuenta corriente</div> }))

const ana = { id: 7, name: "Ana Pérez", tax_id: "11.111.111-1", email: "", phone: "", address: "", city: "", payment_terms: "CONTADO", is_active: true, is_default_customer: false, is_default_vendor: false, active_roles: [], is_partner: false } as unknown as Contact
const openMenu = () => fireEvent.pointerDown(screen.getByRole("button", { name: "Acciones" }), { button: 0, ctrlKey: false })

describe("ContactDrawer sobre EntityDrawer master (ADR-0170)", () => {
    beforeEach(() => {
        m.can.mockReset(); m.can.mockReturnValue(true)
        m.createContact.mockClear(); m.updateContact.mockClear(); m.defaultCustomer = null; m.taxError = null
    })

    it("creación: «Nuevo Contacto», pie «Crear Contacto», sin pestañas de historial", () => {
        render(<ContactDrawer open onOpenChange={vi.fn()} contact={null} />)
        expect(screen.getByText("Nuevo Contacto")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Crear Contacto" })).toBeInTheDocument()
        expect(screen.queryByRole("tab", { name: /Cliente/ })).toBeNull()
    })

    it("con registro: «Guardar cambios», riel del contacto y ⋮ con Archivar sin Editar", () => {
        render(<ContactDrawer open onOpenChange={vi.fn()} contact={ana} />)
        expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeEnabled()
        expect(screen.getByTestId("rail")).toHaveTextContent("contact")
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Archivar" })).toBeInTheDocument()
        expect(screen.queryByRole("menuitem", { name: "Editar" })).toBeNull()
    })

    it("un contacto por defecto no ofrece Archivar (igual que la fila)", () => {
        render(<ContactDrawer open onOpenChange={vi.fn()} contact={{ ...ana, is_default_customer: true }} />)
        // Without actions the frame shows no ⋮ menu at all.
        expect(screen.queryByRole("button", { name: "Acciones" })).toBeNull()
    })

    it("sin permiso: aviso y campos deshabilitados, pero las pestañas de historial se abren", () => {
        m.can.mockReturnValue(false)
        render(<ContactDrawer open onOpenChange={vi.fn()} contact={ana} />)
        expect(screen.getByText("No tienes permiso para editar contacto")).toBeInTheDocument()
        expect(screen.getByDisplayValue("Ana Pérez")).toBeDisabled()
        fireEvent.mouseDown(screen.getByRole("tab", { name: /Cliente/ }))
        fireEvent.click(screen.getByRole("tab", { name: /Cliente/ }))
        expect(screen.getByText(/Historial de Ventas/)).toBeInTheDocument()
    })

    it("sin permiso: «Cliente por defecto» no se puede marcar (el fieldset no frena clics en div)", () => {
        m.can.mockReturnValue(false)
        render(<ContactDrawer open onOpenChange={vi.fn()} contact={ana} />)
        fireEvent.click(screen.getByText("Cliente por defecto"))
        expect(screen.getByRole("radio", { name: /Cliente por defecto/ })).toHaveAttribute("aria-checked", "false")
    })

    it("con el detalle pendiente tampoco se puede marcar", () => {
        render(<ContactDrawer open onOpenChange={vi.fn()} contact={ana} recordPending />)
        fireEvent.click(screen.getByText("Cliente por defecto"))
        expect(screen.getByRole("radio", { name: /Cliente por defecto/ })).toHaveAttribute("aria-checked", "false")
    })

    it("guarda con el id del contacto y cierra", async () => {
        const onOpenChange = vi.fn()
        render(<ContactDrawer open onOpenChange={onOpenChange} contact={ana} />)
        fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }))
        await waitFor(() => expect(m.updateContact).toHaveBeenCalledWith(expect.objectContaining({ id: 7 })))
        await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    })

    it("pide confirmar el reemplazo del cliente por defecto y solo entonces guarda", async () => {
        m.defaultCustomer = { id: 1, name: "Casa Matriz" }
        render(<ContactDrawer open onOpenChange={vi.fn()} contact={ana} />)
        fireEvent.click(screen.getByText("Cliente por defecto"))
        fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }))
        expect(await screen.findByText("Casa Matriz")).toBeInTheDocument()
        expect(m.updateContact).not.toHaveBeenCalled()
        fireEvent.click(screen.getByRole("button", { name: "Confirmar cambio" }))
        await waitFor(() => expect(m.updateContact).toHaveBeenCalledTimes(1))
    })

    it("RUT duplicado: el error del servidor queda bajo el campo", async () => {
        m.taxError = "Ya existe un contacto con este RUT"
        m.updateContact.mockRejectedValueOnce(new Error("dup"))
        render(<ContactDrawer open onOpenChange={vi.fn()} contact={ana} />)
        fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }))
        expect(await screen.findByText("Ya existe un contacto con este RUT")).toBeInTheDocument()
    })
})
