import axios, { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from "axios"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import api, { AUTH_UNAUTHORIZED_EVENT } from "../api"

const failWith = (status: number, config: InternalAxiosRequestConfig) =>
    new AxiosError(`HTTP ${status}`, undefined, config, undefined, { status, statusText: "", headers: {}, config, data: {} })

describe("api · renovación del token", () => {
    const onUnauthorized = vi.fn()

    beforeEach(() => {
        onUnauthorized.mockClear()
        localStorage.setItem("access_token", "vencido")
        localStorage.setItem("refresh_token", "r")
        window.addEventListener(AUTH_UNAUTHORIZED_EVENT, onUnauthorized)
        api.defaults.adapter = async (config) => { throw failWith(401, config) }
    })
    afterEach(() => {
        window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, onUnauthorized)
        localStorage.clear()
        vi.restoreAllMocks()
    })

    it.each([429, 502])("un %i al renovar conserva la sesión y devuelve ese fallo, no el 401", async (status) => {
        vi.spyOn(axios, "post").mockRejectedValue(failWith(status, { headers: new AxiosHeaders() }))
        await expect(api.get("/x/")).rejects.toMatchObject({ response: { status } })
        expect(localStorage.getItem("refresh_token")).toBe("r")
        expect(onUnauthorized).not.toHaveBeenCalled()
    })

    it("un 401 al renovar descarta las credenciales y avisa", async () => {
        vi.spyOn(axios, "post").mockRejectedValue(failWith(401, { headers: new AxiosHeaders() }))
        await expect(api.get("/x/")).rejects.toMatchObject({ response: { status: 401 } })
        expect(localStorage.getItem("refresh_token")).toBeNull()
        expect(onUnauthorized).toHaveBeenCalledTimes(1)
    })
})
