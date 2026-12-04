import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"

const mocks = vi.hoisted(() => ({
    settings: {} as Record<string, unknown>,
    updateSettings: vi.fn(),
    getContacts: vi.fn(),
    getContact: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
    triggerClassName: "",
    form: null as null | { getValues: () => Record<string, unknown> },
}))

vi.mock("@/features/settings", () => ({
    useCompanySettings: () => ({ settings: mocks.settings, isLoading: false, updateSettings: mocks.updateSettings }),
}))
vi.mock("@/features/contacts", () => ({
    default: () => null,
    contactsApi: { getContacts: mocks.getContacts, getContact: mocks.getContact },
    useContact: () => ({ data: undefined }),
}))
vi.mock("@/hooks/useAutoSaveForm", () => ({
    useAutoSaveForm: ({ form }: { form: { getValues: () => Record<string, unknown> } }) => {
        mocks.form = form
        return { status: "idle", invalidReason: null, lastSavedAt: null, retry: vi.fn() }
    },
}))
vi.mock("@/hooks/useUnsavedChangesGuard", () => ({ useUnsavedChangesGuard: vi.fn() }))
vi.mock("sonner", () => ({ toast: { success: mocks.toastSuccess, error: mocks.toastError } }))
// Radix Select no es operable en jsdom: se sustituye por un <select> nativo.
vi.mock("@/components/ui/select", () => ({
    Select: ({ value, onValueChange, children }: { value: string; onValueChange: (v: string) => void; children: ReactNode }) => (
        <select aria-label="Contacto vinculado" value={value} onChange={(e) => onValueChange(e.target.value)}>{children}</select>
    ),
    SelectTrigger: ({ className = "" }: { className?: string }) => {
        mocks.triggerClassName = className
        return null
    },
    SelectValue: () => null,
    SelectContent: ({ children }: { children: ReactNode }) => <>{children}</>,
    SelectItem: ({ value, children }: { value: string; children: ReactNode }) => <option value={value}>{children}</option>,
}))

import { CompanySettingsView } from "../CompanySettingsView"

const SYNCED = ["Razón social", "RUT", "Dirección", "Email de contacto", "Teléfono"]
const COMMERCIAL = ["Nombre de fantasía", "Giro / actividad", "Sitio web"]
const CONTACT = { id: 7, name: "Gráfica SpA", tax_id: "76.543.210-8", email: "a@b.cl", phone: "123", address: "Calle 1" }
const BASE = {
    name: "Mi Empresa", trade_name: "", tax_id: "11.111.111-1", address: "", phone: "", email: "", website: "",
    logo_url: "", logo: null, brand_color: "", business_activity: "", contact: null,
}

const box = (name: string) => screen.queryByRole("textbox", { name })

async function renderGeneral(overrides: Record<string, unknown> = {}) {
    mocks.settings = { ...BASE, ...overrides }
    render(<CompanySettingsView activeTab="general" />)
    await screen.findByRole("option", { name: "Gráfica SpA (76.543.210-8)" })
}

const selectContact = (value: string) =>
    fireEvent.change(screen.getByRole("combobox", { name: "Contacto vinculado" }), { target: { value } })

describe("CompanySettingsView · General", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mocks.getContacts.mockResolvedValue([CONTACT])
        mocks.getContact.mockResolvedValue(CONTACT)
    })

    it("sin contacto muestra las dos secciones y los 8 campos", async () => {
        await renderGeneral()
        expect(screen.getByRole("heading", { name: "Datos de la empresa" })).toBeInTheDocument()
        expect(screen.getByRole("heading", { name: "Información comercial" })).toBeInTheDocument()
        for (const name of [...SYNCED, ...COMMERCIAL]) expect(box(name)).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Sincronizar datos" })).toBeDisabled()
        expect(screen.queryByRole("button", { name: "Editar ficha de contacto" })).toBeNull()
    })

    it("con contacto oculta los 5 campos sincronizados y deja los comerciales", async () => {
        await renderGeneral({ contact: 7 })
        for (const name of SYNCED) expect(box(name)).toBeNull()
        for (const name of COMMERCIAL) expect(box(name)).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Editar ficha de contacto" })).toBeInTheDocument()
    })

    it("vincular y sincronizar llevan los datos del contacto al formulario", async () => {
        const synced = { name: CONTACT.name, tax_id: CONTACT.tax_id, email: CONTACT.email, phone: CONTACT.phone, address: CONTACT.address }
        await renderGeneral()
        selectContact("7")
        await waitFor(() => expect(mocks.form?.getValues()).toMatchObject({ contact: 7, ...synced }))
        mocks.getContact.mockResolvedValue({ ...CONTACT, phone: "999" })
        await userEvent.click(screen.getByRole("button", { name: "Sincronizar datos" }))
        await waitFor(() => expect(mocks.form?.getValues()).toMatchObject({ phone: "999" }))
        expect(mocks.toastSuccess).toHaveBeenCalledWith("Datos sincronizados desde el contacto")
    })

    it("el select de contacto trunca nombres largos sin tapar los botones", async () => {
        await renderGeneral()
        expect(mocks.triggerClassName.split(" ")).toEqual(expect.arrayContaining([
            "overflow-hidden", "*:data-[slot=select-value]:block", "*:data-[slot=select-value]:min-w-0", "*:data-[slot=select-value]:truncate",
        ]))
    })

    it("elegir un contacto lo consulta sin toast", async () => {
        await renderGeneral()
        selectContact("7")
        await waitFor(() => expect(mocks.getContact).toHaveBeenCalledWith(7))
        expect(mocks.toastSuccess).not.toHaveBeenCalled()
    })

    it("desvincular muestra los 5 campos vacíos", async () => {
        await renderGeneral({ contact: 7, email: "a@b.cl", phone: "123", address: "Calle 1" })
        selectContact("none")
        for (const name of SYNCED) expect(box(name)).toHaveValue("")
    })

    it("formatea el RUT al escribir", async () => {
        await renderGeneral({ tax_id: "" })
        await userEvent.type(screen.getByRole("textbox", { name: "RUT" }), "765432108")
        expect(box("RUT")).toHaveValue("76.543.210-8")
    })

    it("contacto vinculado fuera de la lista no rompe la vista", async () => {
        await renderGeneral({ contact: 99 })
        for (const name of SYNCED) expect(box(name)).toBeNull()
        expect(screen.getByRole("button", { name: "Sincronizar datos" })).toBeEnabled()
    })

    it("si falla la consulta, solo la sincronización manual muestra error", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {})
        mocks.getContact.mockRejectedValue(new Error("boom"))
        await renderGeneral()
        selectContact("7")
        await waitFor(() => expect(screen.getByRole("button", { name: "Sincronizar datos" })).toBeEnabled())
        expect(mocks.toastError).not.toHaveBeenCalled()
        await userEvent.click(screen.getByRole("button", { name: "Sincronizar datos" }))
        await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith("Error al sincronizar datos"))
    })

    it("muestra el error de validación en su fila", async () => {
        await renderGeneral()
        const email = screen.getByRole("textbox", { name: "Email de contacto" })
        await userEvent.type(email, "no-es-email")
        await userEvent.tab()
        expect(await screen.findByRole("alert")).toHaveTextContent("Email inválido")
        expect(email).toHaveAttribute("aria-invalid", "true")
    })
})

describe("CompanySettingsView · Identidad visual", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mocks.getContacts.mockResolvedValue([])
        mocks.updateSettings.mockResolvedValue(undefined)
    })

    const renderBranding = (overrides: Record<string, unknown> = {}) => {
        mocks.settings = { ...BASE, ...overrides }
        render(<CompanySettingsView activeTab="branding" />)
    }

    it("sin logo ofrece subirlo y no eliminarlo", () => {
        renderBranding()
        expect(screen.getByRole("button", { name: "Subir logo" })).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: "Eliminar logo" })).toBeNull()
    })

    it("con logo permite cambiarlo y eliminarlo", async () => {
        renderBranding({ logo: "/media/x.png" })
        expect(screen.getByRole("button", { name: "Cambiar" })).toBeInTheDocument()
        await userEvent.click(screen.getByRole("button", { name: "Eliminar logo" }))
        expect(mocks.updateSettings).toHaveBeenCalledWith({ logo: null, logo_url: "" })
    })

    it("identidad visual muestra URL y color en filas", () => {
        renderBranding()
        expect(screen.getByRole("heading", { name: "Logo" })).toBeInTheDocument()
        expect(screen.getByRole("heading", { name: "Color de marca" })).toBeInTheDocument()
        expect(box("URL externa")).toBeInTheDocument()
        expect(box("Color de marca (hexadecimal)")).toBeInTheDocument()
    })

    it("un color inválido muestra su error", async () => {
        renderBranding()
        await userEvent.type(screen.getByRole("textbox", { name: "Color de marca (hexadecimal)" }), "azul")
        await userEvent.tab()
        expect(await screen.findByRole("alert")).toHaveTextContent("Use un color hexadecimal")
    })
})
