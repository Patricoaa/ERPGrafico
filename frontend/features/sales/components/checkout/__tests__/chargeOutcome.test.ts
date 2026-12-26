import { AxiosError, AxiosHeaders } from "axios"
import { describe, expect, it } from "vitest"
import { isUnconfirmedCharge } from "../chargeOutcome"

const http = (status: number) => {
    const config = { headers: new AxiosHeaders() }
    return new AxiosError("x", undefined, config, undefined, { status, statusText: "", headers: {}, config, data: {} })
}

describe("isUnconfirmedCharge", () => {
    it.each([425, 502, 503, 504, 524])("HTTP %i: la venta pudo quedar registrada, se conserva la clave", (status) => {
        expect(isUnconfirmedCharge(http(status))).toBe(true)
    })

    it("sin respuesta: la venta pudo quedar registrada", () => {
        expect(isUnconfirmedCharge(new AxiosError("Network Error", "ERR_NETWORK"))).toBe(true)
    })

    it.each([400, 403, 409, 500])("HTTP %i: la app respondió, el reintento lleva clave nueva", (status) => {
        expect(isUnconfirmedCharge(http(status))).toBe(false)
    })
})
