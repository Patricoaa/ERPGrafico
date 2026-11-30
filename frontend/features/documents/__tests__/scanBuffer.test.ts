import { describe, it, expect } from "vitest"
import { createScanBuffer } from "../utils/scanBuffer"

/** Empuja `text` tecla a tecla cada `gap` ms desde `start` y cierra con Enter; devuelve el resultado del Enter. */
function type(buffer: ReturnType<typeof createScanBuffer>, text: string, gap: number, start = 1000, shifted = false) {
    let t = start
    for (const ch of text) {
        if (shifted && /[A-Z]/.test(ch)) {
            buffer.push("Shift", t)
            t += 5
        }
        buffer.push(ch, t)
        t += gap
    }
    return buffer.push("Enter", t)
}

describe("createScanBuffer", () => {
    it("devuelve la ráfaga rápida al recibir Enter", () => {
        expect(type(createScanBuffer(), "ERPOV42", 10)).toBe("ERPOV42")
    })

    it("ignora el tecleo humano lento", () => {
        expect(type(createScanBuffer(), "ERPOV42", 120)).toBeNull()
    })

    it("no corta la ráfaga con Shift intercalado", () => {
        expect(type(createScanBuffer(), "ERPOV42", 10, 1000, true)).toBe("ERPOV42")
    })

    it("descarta ráfagas más cortas que el mínimo", () => {
        expect(type(createScanBuffer(), "ABCD", 10)).toBeNull()
    })

    it("tras una pausa larga solo cuenta lo posterior", () => {
        const buffer = createScanBuffer()
        buffer.push("x", 0)
        buffer.push("y", 10)
        expect(type(buffer, "ERPOT15", 10, 500)).toBe("ERPOT15")
    })

    it("se reinicia después de entregar un escaneo", () => {
        const buffer = createScanBuffer()
        expect(type(buffer, "ERPOV42", 10)).toBe("ERPOV42")
        expect(buffer.push("Enter", 1200)).toBeNull()
    })
})
