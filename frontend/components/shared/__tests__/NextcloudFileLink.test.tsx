import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextcloudFileLink } from "../NextcloudFileLink"

const state = {
    baseUrl: "http://192.168.1.135:30027",
    connected: true,
    openLocal: vi.fn(),
}
const launch = vi.fn<(url: string, onNotOpened: () => void) => void>()
const toastMessage = vi.fn<(message: string, options?: unknown) => void>()

vi.mock("@/hooks/useNextcloud", () => ({
    useNextcloudStatus: () => ({ enabled: true, baseUrl: state.baseUrl, isLoading: false }),
    useNextcloudAccount: () => ({ account: { connected: state.connected, login_name: "ana" } }),
    useOpenNextcloudFile: () => ({ mutateAsync: state.openLocal, isPending: false }),
}))
vi.mock("@/lib/nextcloud-open", () => ({ launchLocalLink: (url: string, onNotOpened: () => void) => { launch(url, onNotOpened) } }))
vi.mock("sonner", () => ({ toast: { message: (message: string, options?: unknown) => { toastMessage(message, options) }, error: vi.fn() } }))

const open = vi.fn()

beforeEach(() => {
    state.connected = true
    state.baseUrl = "http://192.168.1.135:30027"
    state.openLocal = vi.fn()
    launch.mockReset()
    toastMessage.mockReset()
    open.mockReset()
    vi.stubGlobal("open", open)
})

describe("NextcloudFileLink", () => {
    it("sin conexión: el nombre abre la web y se ofrece conectar", () => {
        state.connected = false
        render(<NextcloudFileLink fileId={12} name="arte.cdr" />)
        expect(screen.getByRole("link", { name: "arte.cdr" }).getAttribute("href")).toBe("http://192.168.1.135:30027/f/12")
        expect(screen.getByRole("link", { name: /Conectar Nextcloud/ }).getAttribute("href")).toBe("/profile/account/preferences")
    })

    it("conectado: ofrece abrir en el navegador siempre", () => {
        render(<NextcloudFileLink fileId={12} name="arte.cdr" />)
        expect(screen.getByRole("link", { name: /en el navegador/ }).getAttribute("href")).toBe("http://192.168.1.135:30027/f/12")
    })

    it("conectado: abrir localmente lanza el nc:// y ofrece el navegador si no se abre", async () => {
        state.openLocal.mockResolvedValue({ web_url: "http://web/f/12", local_url: "nc://open/ana@h/a.cdr?token=t", reason: null })
        render(<NextcloudFileLink fileId={12} name="arte.cdr" />)
        fireEvent.click(screen.getByRole("button", { name: "arte.cdr" }))
        await waitFor(() => expect(launch).toHaveBeenCalled())
        expect(launch.mock.calls[0][0]).toBe("nc://open/ana@h/a.cdr?token=t")
        launch.mock.calls[0]?.[1]()
        expect(toastMessage).toHaveBeenCalled()
        expect(open).not.toHaveBeenCalled()
    })

    it.each([
        ["no_access", /no está compartido/],
        ["revoked", /ya no es válida/],
        ["not_connected", /Conecta tu Nextcloud/],
        ["error", /No se pudo preparar/],
    ])("sin enlace local (%s) abre la web y explica por qué", async (reason, text) => {
        state.openLocal.mockResolvedValue({ web_url: "http://web/f/12", local_url: null, reason })
        render(<NextcloudFileLink fileId={12} name="arte.cdr" />)
        fireEvent.click(screen.getByRole("button", { name: "arte.cdr" }))
        await waitFor(() => expect(open).toHaveBeenCalledWith("http://web/f/12", "_blank", "noopener,noreferrer"))
        expect(launch).not.toHaveBeenCalled()
        expect(toastMessage.mock.calls[0][0]).toMatch(text)
    })

    it("si falla la llamada, igual abre la web", async () => {
        state.openLocal.mockRejectedValue(new Error("caído"))
        render(<NextcloudFileLink fileId={12} name="arte.cdr" />)
        fireEvent.click(screen.getByRole("button", { name: "arte.cdr" }))
        await waitFor(() => expect(open).toHaveBeenCalledWith("http://192.168.1.135:30027/f/12", "_blank", "noopener,noreferrer"))
    })

    it("sin servidor configurado muestra solo el nombre", () => {
        state.baseUrl = ""
        render(<NextcloudFileLink fileId={12} name="arte.cdr" />)
        expect(screen.queryByRole("link")).toBeNull()
        expect(screen.getByText("arte.cdr")).toBeTruthy()
    })
})
