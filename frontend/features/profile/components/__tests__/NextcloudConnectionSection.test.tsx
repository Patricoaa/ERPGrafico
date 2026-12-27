import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextcloudConnectionSection } from "../NextcloudConnectionSection"

const state = {
    enabled: true,
    account: { connected: false, login_name: "", connected_at: null, last_used_at: null } as Record<string, unknown>,
    isWaiting: false,
    startConnect: vi.fn(),
    disconnect: vi.fn(),
    cancelWaiting: vi.fn(),
}

vi.mock("@/hooks/useNextcloud", () => ({
    useNextcloudStatus: () => ({ enabled: state.enabled, baseUrl: "http://nube.test", isLoading: false }),
    useNextcloudAccount: () => ({
        account: state.account,
        startConnect: state.startConnect,
        isStarting: false,
        isWaiting: state.isWaiting,
        cancelWaiting: state.cancelWaiting,
        disconnect: state.disconnect,
        isDisconnecting: false,
    }),
}))

beforeEach(() => {
    state.enabled = true
    state.account = { connected: false, login_name: "", connected_at: null, last_used_at: null }
    state.isWaiting = false
    state.startConnect = vi.fn()
    state.disconnect = vi.fn().mockResolvedValue(undefined)
    state.cancelWaiting = vi.fn()
})

describe("NextcloudConnectionSection", () => {
    it("no se muestra si la integración no está activa", () => {
        state.enabled = false
        const { container } = render(<NextcloudConnectionSection />)
        expect(container.firstChild).toBeNull()
    })

    it("se titula por lo que hace, no como la integración de la empresa", () => {
        render(<NextcloudConnectionSection />)
        expect(screen.getByText("Abrir archivos en mi equipo")).toBeTruthy()
        expect(screen.getByText(/Es opcional: sin ella se abren en el navegador/)).toBeTruthy()
    })

    it("conectar abre la pestaña de autorización con la URL del servidor", async () => {
        const tab = { opener: {}, location: { href: "" }, close: vi.fn() }
        vi.stubGlobal("open", vi.fn(() => tab))
        state.startConnect.mockResolvedValue({ login_url: "http://nube.test/login/v2/flow/abc" })
        render(<NextcloudConnectionSection />)
        fireEvent.click(screen.getByRole("button", { name: /Conectar/ }))
        await waitFor(() => expect(tab.location.href).toBe("http://nube.test/login/v2/flow/abc"))
        expect(tab.opener).toBeNull()
    })

    it("si no se pudo iniciar, cierra la pestaña en blanco", async () => {
        const tab = { opener: {}, location: { href: "" }, close: vi.fn() }
        vi.stubGlobal("open", vi.fn(() => tab))
        state.startConnect.mockRejectedValue(new Error("falló"))
        render(<NextcloudConnectionSection />)
        fireEvent.click(screen.getByRole("button", { name: /Conectar/ }))
        await waitFor(() => expect(tab.close).toHaveBeenCalled())
    })

    it("mientras espera la autorización permite cancelar", () => {
        state.isWaiting = true
        render(<NextcloudConnectionSection />)
        expect(screen.getByText("Esperando tu autorización")).toBeTruthy()
        fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
        expect(state.cancelWaiting).toHaveBeenCalled()
    })

    it("conectado muestra el usuario y pide confirmar antes de desconectar", async () => {
        state.account = { connected: true, login_name: "ana", connected_at: "2026-12-16T10:00:00Z", last_used_at: null }
        render(<NextcloudConnectionSection />)
        expect(screen.getByText("Conectado como ana")).toBeTruthy()
        fireEvent.click(screen.getByRole("button", { name: "Desconectar" }))
        expect(state.disconnect).not.toHaveBeenCalled()
        fireEvent.click(await screen.findByRole("button", { name: "Desconectar", hidden: false }))
    })
})
