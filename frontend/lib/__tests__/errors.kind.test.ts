import { describe, expect, it } from "vitest"
import { errorKind, getErrorMessage, loadErrorCopy } from "../errors"

const http = (status: number) => ({ response: { status, data: {} } })

describe("errorKind", () => {
    it("sin respuesta es red", () => {
        expect(errorKind({ message: "Network Error", response: undefined })).toBe("network")
        expect(errorKind(new Error("Network Error"))).toBe("network")
    })
    it("clasifica por estado HTTP", () => {
        expect(errorKind(http(401))).toBe("unauthorized")
        expect(errorKind(http(403))).toBe("forbidden")
        expect(errorKind(http(404))).toBe("not_found")
        expect(errorKind(http(500))).toBe("server")
        expect(errorKind(http(400))).toBe("other")
    })
})

describe("loadErrorCopy", () => {
    it("no ofrece reintentar cuando falta el permiso", () => {
        const copy = loadErrorCopy(http(403))
        expect(copy.retry).toBe(false)
        expect(copy.description).toMatch(/permiso/)
    })
    it("solo habla de conexión cuando es la red", () => {
        expect(loadErrorCopy(http(500)).description).not.toMatch(/conexión/)
        expect(loadErrorCopy({ response: undefined }).description).toMatch(/conexión/)
    })
})

describe("getErrorMessage — red", () => {
    it("traduce «Network Error»", () => {
        expect(getErrorMessage(new Error("Network Error"))).toMatch(/conexión/)
    })
})
