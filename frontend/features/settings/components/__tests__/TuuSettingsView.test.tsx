import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"

const refetch = vi.fn()
const refetchProviders = vi.fn()
const updateProvider = vi.fn()
const removeProviderApiKey = vi.fn()
const state = vi.hoisted(() => ({
    settings: undefined as unknown,
    isError: true,
    providers: [] as unknown[],
    providersLoading: false,
    providersError: null as unknown,
    permissions: true,
}))

vi.mock("@/features/treasury", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/treasury")>(),
    useTerminalSyncSettings: () => ({ settings: state.settings, isLoading: false, isError: state.isError, refetch }),
    useUpdateTerminalSyncSettings: () => ({ updateSettings: vi.fn(), isUpdating: false }),
    useTerminalProviders: () => ({
        providers: state.providers, isLoading: state.providersLoading, error: state.providersError,
        refetch: refetchProviders, updateProvider, removeProviderApiKey,
    }),
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: () => state.permissions }) }))
vi.mock("@/hooks/useAutoSaveForm", () => ({
    useAutoSaveForm: () => ({ status: "idle", invalidReason: null, lastSavedAt: null, retry: vi.fn() }),
}))
vi.mock("@/hooks/useUnsavedChangesGuard", () => ({ useUnsavedChangesGuard: vi.fn() }))

import { TuuSettingsView } from "../TuuSettingsView"

const syncSettings = {
    id: 1, enabled: false, interval_value: 1, interval_unit: "DAYS" as const, run_hour: 3, lookback_days: 7,
    history_start_date: null, max_retries: 3, retry_delay_minutes: 10, last_run: null,
}

const provider = (over: Record<string, unknown> = {}) => ({
    id: 1, name: "TUU Local", provider_type: "TUU", has_api_key: false, masked_key: null, used_this_month: 0,
    is_active: true, ...over,
})

const NO_PROVIDERS = "No hay proveedores de terminal de cobro."
const NO_KEY = "Ningún proveedor tiene API key de TUU."

function typeKeyAndSubmit(button: string) {
    const dialog = screen.getByRole("dialog")
    fireEvent.change(dialog.querySelector('input[type="password"]') as HTMLInputElement, { target: { value: "abc" } })
    fireEvent.click(within(dialog).getByRole("button", { name: button }))
}

beforeEach(() => {
    refetch.mockReset()
    refetchProviders.mockReset()
    updateProvider.mockReset().mockResolvedValue(undefined)
    removeProviderApiKey.mockReset().mockResolvedValue(undefined)
    state.settings = syncSettings
    state.isError = false
    state.providers = [provider({ has_api_key: true })]
    state.providersLoading = false
    state.providersError = null
    state.permissions = true
})

describe("TuuSettingsView · sincronización", () => {
    it("shows an error state with retry when settings fail to load, keeping the API keys", () => {
        state.settings = undefined
        state.isError = true
        render(<TuuSettingsView />)
        expect(screen.getByText("No se pudo cargar la configuración del terminal de cobro")).toBeTruthy()
        expect(screen.getByText("TUU Local")).toBeTruthy()
        fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
        expect(refetch).toHaveBeenCalledTimes(1)
    })

    it("el panel cargado desplaza su contenido internamente dentro del layout del módulo", () => {
        const { container } = render(<TuuSettingsView />)
        const scroller = container.firstElementChild
        expect(scroller?.className).toEqual(expect.stringContaining("overflow-y-auto"))
        expect(scroller?.className).toEqual(expect.stringContaining("min-h-0"))
        expect(scroller?.className).toEqual(expect.stringContaining("flex-1"))
        expect(screen.getByRole("heading", { name: "Sincronización automática" })).toBeTruthy()
        expect(screen.queryByText("Última ejecución")).toBeNull()
        expect(screen.getByRole("link", { name: "Terminal de cobro → Importaciones" })).toHaveAttribute("href", "/treasury/terminal-cobro/imports")
    })

    it("muestra la hora de ejecución solo cuando la unidad es Días", () => {
        const days = render(<TuuSettingsView />)
        expect(screen.getByText("Hora de ejecución")).toBeTruthy()
        days.unmount()
        state.settings = { ...syncSettings, interval_unit: "MINUTES", interval_value: 30 }
        render(<TuuSettingsView />)
        expect(screen.queryByText("Hora de ejecución")).toBeNull()
    })
})

describe("TuuSettingsView · API keys", () => {
    it("sin proveedores avisa, enlaza a Proveedores y no permite asociar", () => {
        state.providers = []
        const onNavigate = vi.fn()
        render(<TuuSettingsView onNavigate={onNavigate} />)
        expect(screen.getByText(NO_PROVIDERS)).toBeTruthy()
        const link = screen.getByRole("link", { name: "Ir a Proveedores" })
        expect(link).toHaveAttribute("href", "/treasury/terminal-cobro/providers")
        expect(screen.getByRole("button", { name: "Asociar API key" })).toBeDisabled()
        fireEvent.click(link)
        expect(onNavigate).toHaveBeenCalledTimes(1)
    })

    it("con proveedores sin key avisa que ninguno la tiene", () => {
        state.providers = [provider({ provider_type: "MANUAL" })]
        render(<TuuSettingsView />)
        expect(screen.getByText(NO_KEY)).toBeTruthy()
        expect(screen.queryByText(NO_PROVIDERS)).toBeNull()
    })

    it("configurado no muestra avisos y explica que la key es por cuenta", () => {
        render(<TuuSettingsView />)
        expect(screen.queryByText(NO_KEY)).toBeNull()
        expect(screen.queryByText(NO_PROVIDERS)).toBeNull()
        expect(screen.getByText("Activa")).toBeTruthy()
        expect(screen.getByText("Una API key por cuenta TUU; sirve para todos sus terminales.")).toBeTruthy()
    })

    it("muestra la key enmascarada, el estado y el consumo, como SimpleAPI", () => {
        state.providers = [provider({ has_api_key: true, masked_key: "••••-C123", used_this_month: 12 })]
        render(<TuuSettingsView />)
        const headers = screen.getAllByRole("columnheader").map((h) => h.textContent)
        expect(headers).toEqual(["Proveedor", "API key", "Estado", "Consumo"])
        expect(screen.getByText("••••-C123")).toBeTruthy()
        expect(screen.getByText("12 este mes")).toBeTruthy()
    })

    it("las API keys van al final, después de la sincronización", () => {
        render(<TuuSettingsView />)
        const titles = screen.getAllByRole("heading").map((h) => h.textContent)
        expect(titles.indexOf("API keys")).toBeGreaterThan(titles.indexOf("Sincronización automática"))
    })

    it("mientras cargan los proveedores no afirma que no hay ninguno", () => {
        state.providers = []
        state.providersLoading = true
        render(<TuuSettingsView />)
        expect(screen.queryByText(NO_PROVIDERS)).toBeNull()
    })

    it("si fallan los proveedores muestra el error con reintento, sin aviso", () => {
        state.providers = []
        state.providersError = new Error("x")
        render(<TuuSettingsView />)
        expect(screen.queryByText(NO_PROVIDERS)).toBeNull()
        expect(screen.getByText("No se pudieron cargar los proveedores de terminal")).toBeTruthy()
        fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
        expect(refetchProviders).toHaveBeenCalledTimes(1)
    })

    it("asociar marca el proveedor como TUU y guarda la key", async () => {
        state.providers = [provider({ provider_type: "MANUAL" })]
        render(<TuuSettingsView />)
        fireEvent.click(screen.getByRole("button", { name: "Asociar API key" }))
        typeKeyAndSubmit("Asociar")
        await waitFor(() => expect(updateProvider).toHaveBeenCalledWith({ id: 1, data: { provider_type: "TUU", api_key: "abc" } }))
    })

    it("reemplazar envía solo la key", async () => {
        render(<TuuSettingsView />)
        fireEvent.click(screen.getByText("TUU Local"))
        typeKeyAndSubmit("Reemplazar")
        await waitFor(() => expect(updateProvider).toHaveBeenCalledWith({ id: 1, data: { api_key: "abc" } }))
    })

    it("una key repetida queda como error del campo y el modal sigue abierto", async () => {
        const message = "Esta API key ya está asignada al proveedor Otro."
        updateProvider.mockRejectedValue({ isAxiosError: true, response: { status: 400, data: { error: { details: { api_key: [message] } } } } })
        render(<TuuSettingsView />)
        fireEvent.click(screen.getByText("TUU Local"))
        typeKeyAndSubmit("Reemplazar")
        await waitFor(() => expect(screen.getByText(message)).toBeTruthy())
        expect(screen.getByRole("dialog")).toBeTruthy()
    })

    it("quitar pide confirmación y borra la key", async () => {
        render(<TuuSettingsView />)
        fireEvent.click(screen.getByText("TUU Local"))
        fireEvent.click(screen.getByRole("button", { name: "Quitar" }))
        expect(removeProviderApiKey).not.toHaveBeenCalled()
        fireEvent.click(screen.getByRole("button", { name: "Quitar API key" }))
        await waitFor(() => expect(removeProviderApiKey).toHaveBeenCalledWith(1))
    })

    it("sin permiso muestra el estado pero no deja asociar ni abrir", () => {
        state.permissions = false
        render(<TuuSettingsView />)
        expect(screen.getByText("Activa")).toBeTruthy()
        expect(screen.queryByRole("button", { name: "Asociar API key" })).toBeNull()
        fireEvent.click(screen.getByText("TUU Local"))
        expect(screen.queryByRole("dialog")).toBeNull()
    })
})
