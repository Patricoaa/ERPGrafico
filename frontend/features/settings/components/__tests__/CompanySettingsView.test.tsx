import { beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

const mocks = vi.hoisted(() => ({
    settings: {} as Record<string, unknown>,
    updateSettings: vi.fn(),
    getContact: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
    form: null as null | { getValues: () => Record<string, unknown> },
    onSave: null as null | ((values: Record<string, unknown>) => Promise<void>),
}))

vi.mock("../../hooks/useCompanySettings", () => ({
    useCompanySettings: () => ({ settings: mocks.settings, isLoading: false, updateSettings: mocks.updateSettings }),
}))
vi.mock("@/features/contacts", () => ({ contactsApi: { getContact: mocks.getContact } }))
vi.mock("@/hooks/useAutoSaveForm", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/hooks/useAutoSaveForm")>()),
    useAutoSaveForm: ({ form, onSave }: { form: { getValues: () => Record<string, unknown> }; onSave: (values: Record<string, unknown>) => Promise<void> }) => {
        mocks.form = form
        mocks.onSave = onSave
        return { status: "idle", invalidReason: null, lastSavedAt: null, retry: vi.fn() }
    },
}))
vi.mock("@/hooks/useUnsavedChangesGuard", () => ({ useUnsavedChangesGuard: vi.fn() }))
vi.mock("sonner", () => ({ toast: { success: mocks.toastSuccess, error: mocks.toastError } }))
// El selector canónico tiene su propia prueba; aquí solo importa lo que la vista le entrega y recibe.
vi.mock("@/components/selectors/AdvancedContactSelector", () => ({
    AdvancedContactSelector: (props: { value: number | null; onChange: (v: string | null) => void; ariaLabel?: string; clearable?: boolean }) => (
        <div>
            <output aria-label={props.ariaLabel}>{props.value ?? "sin contacto"}</output>
            <button type="button" onClick={() => props.onChange("7")}>elegir 7</button>
            {props.clearable && <button type="button" onClick={() => props.onChange(null)}>quitar</button>}
        </div>
    ),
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

function renderGeneral(overrides: Record<string, unknown> = {}) {
    mocks.settings = { ...BASE, ...overrides }
    render(<CompanySettingsView activeTab="general" />)
}

const pick = () => userEvent.click(screen.getByRole("button", { name: "elegir 7" }))
const unlink = () => userEvent.click(screen.getByRole("button", { name: "quitar" }))

describe("CompanySettingsView · General", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mocks.getContact.mockResolvedValue(CONTACT)
    })

    it("sin contacto muestra las dos secciones y los 8 campos", async () => {
        renderGeneral()
        expect(screen.getByRole("heading", { name: "Datos de la empresa" })).toBeInTheDocument()
        expect(screen.getByRole("heading", { name: "Información comercial" })).toBeInTheDocument()
        for (const name of [...SYNCED, ...COMMERCIAL]) expect(box(name)).toBeInTheDocument()
    })

    it("con contacto oculta los 5 campos sincronizados y deja los comerciales", async () => {
        renderGeneral({ contact: 7 })
        for (const name of SYNCED) expect(box(name)).toBeNull()
        for (const name of COMMERCIAL) expect(box(name)).toBeInTheDocument()
        expect(screen.getByRole("status", { name: "Contacto vinculado" })).toHaveTextContent("7")
    })

    it("vincular lleva los datos del contacto al formulario", async () => {
        const synced = { name: CONTACT.name, tax_id: CONTACT.tax_id, email: CONTACT.email, phone: CONTACT.phone, address: CONTACT.address }
        renderGeneral()
        await pick()
        await waitFor(() => expect(mocks.form?.getValues()).toMatchObject({ contact: 7, ...synced }))
        expect(mocks.getContact).toHaveBeenCalledWith(7)
        expect(mocks.toastSuccess).not.toHaveBeenCalled()
    })

    it("no ofrece los botones de sincronizar ni de editar la ficha", () => {
        renderGeneral({ contact: 7 })
        expect(screen.queryByRole("button", { name: "Sincronizar datos" })).toBeNull()
        expect(screen.queryByRole("button", { name: "Editar ficha de contacto" })).toBeNull()
    })

    it("si falla la consulta del contacto no muestra error: el servidor copia los datos al guardar", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {})
        mocks.getContact.mockRejectedValue(new Error("boom"))
        renderGeneral()
        await pick()
        await waitFor(() => expect(mocks.getContact).toHaveBeenCalled())
        expect(mocks.toastError).not.toHaveBeenCalled()
    })

    it("desvincular muestra los 5 campos vacíos", async () => {
        renderGeneral({ contact: 7, email: "a@b.cl", phone: "123", address: "Calle 1" })
        await unlink()
        for (const name of SYNCED) expect(box(name)).toHaveValue("")
    })

    it("formatea el RUT al escribir", async () => {
        renderGeneral({ tax_id: "" })
        await userEvent.type(screen.getByRole("textbox", { name: "RUT" }), "765432108")
        expect(box("RUT")).toHaveValue("76.543.210-8")
    })

    it("muestra el error de validación en su fila", async () => {
        renderGeneral()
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

describe("CompanySettingsView · autosave", () => {
    it("no envía el logo: el servidor solo acepta un archivo y rechazaría todo el guardado", async () => {
        renderGeneral({ logo: "http://localhost/media/company/logo.png", trade_name: "Gráfica" })
        await mocks.onSave?.(mocks.form!.getValues())
        const payload = mocks.updateSettings.mock.lastCall?.[0] as Record<string, unknown>
        expect(payload).toMatchObject({ trade_name: "Gráfica" })
        expect(payload).not.toHaveProperty("logo")
    })
})
