import { renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { openEntityMock, hasEntityDrawerMock, toastErrorMock } = vi.hoisted(() => ({
    openEntityMock: vi.fn(),
    hasEntityDrawerMock: vi.fn(),
    toastErrorMock: vi.fn(),
}))

vi.mock("@/components/providers/GlobalModalProvider", () => ({
    useGlobalModals: () => ({ openEntity: openEntityMock }),
}))
vi.mock("@/lib/entity-drawers", () => ({ hasEntityDrawer: hasEntityDrawerMock }))
vi.mock("sonner", () => ({ toast: { error: toastErrorMock } }))

import { useDocumentScanner } from "../hooks/useDocumentScanner"

/** Dispara keydown en window con timeStamp controlado (jsdom no permite fijarlo por constructor). */
function press(key: string, timeStamp: number, target: EventTarget = window) {
    const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })
    Object.defineProperty(event, "timeStamp", { value: timeStamp })
    target.dispatchEvent(event)
    return event
}

function scan(text: string, gap = 10, target: EventTarget = window) {
    let t = 1000
    for (const ch of text) {
        press(ch, t, target)
        t += gap
    }
    return press("Enter", t, target)
}

describe("useDocumentScanner", () => {
    beforeEach(() => {
        openEntityMock.mockReset()
        toastErrorMock.mockReset()
        hasEntityDrawerMock.mockReset().mockReturnValue(true)
        renderHook(() => useDocumentScanner())
    })

    afterEach(() => {
        document.body.innerHTML = ""
    })

    it("abre la OT escaneada", () => {
        const enter = scan("ERPOT15")
        expect(openEntityMock).toHaveBeenCalledTimes(1)
        expect(openEntityMock).toHaveBeenCalledWith("production.workorder", 15)
        expect(enter.defaultPrevented).toBe(true)
    })

    it("no actúa con el foco en un input", () => {
        const input = document.createElement("input")
        document.body.appendChild(input)
        input.focus()
        scan("ERPOT15", 10, input)
        expect(openEntityMock).not.toHaveBeenCalled()
        expect(toastErrorMock).not.toHaveBeenCalled()
    })

    it("el Enter del escaneo no llega al elemento enfocado (p. ej. una fila que abre con Enter)", () => {
        const row = document.createElement("div")
        row.tabIndex = 0
        const rowEnter = vi.fn()
        row.addEventListener("keydown", (e) => { if (e.key === "Enter") rowEnter() })
        document.body.appendChild(row)
        row.focus()
        scan("ERPOT15", 10, row)
        expect(openEntityMock).toHaveBeenCalledWith("production.workorder", 15)
        expect(rowEnter).not.toHaveBeenCalled()
    })

    it("con un checkbox enfocado el escaneo sí abre (no es un campo de texto)", () => {
        const checkbox = document.createElement("input")
        checkbox.type = "checkbox"
        document.body.appendChild(checkbox)
        checkbox.focus()
        scan("ERPOT15", 10, checkbox)
        expect(openEntityMock).toHaveBeenCalledWith("production.workorder", 15)
    })

    it("con un input numérico enfocado no actúa", () => {
        const input = document.createElement("input")
        input.type = "number"
        document.body.appendChild(input)
        input.focus()
        scan("ERPOT15", 10, input)
        expect(openEntityMock).not.toHaveBeenCalled()
    })

    it("avisa un código ERP no reconocido", () => {
        scan("ERPXX1")
        expect(openEntityMock).not.toHaveBeenCalled()
        expect(toastErrorMock).toHaveBeenCalledWith("Código no reconocido")
    })

    it("avisa si el tipo no tiene ficha", () => {
        hasEntityDrawerMock.mockReturnValue(false)
        scan("ERPOV42")
        expect(openEntityMock).not.toHaveBeenCalled()
        expect(toastErrorMock).toHaveBeenCalled()
    })

    it("ignora el tecleo lento", () => {
        scan("ERPOV42", 150)
        expect(openEntityMock).not.toHaveBeenCalled()
    })

    it("no reacciona a ráfagas que no son códigos ERP (p. ej. un código de barras)", () => {
        scan("7801234567890")
        expect(openEntityMock).not.toHaveBeenCalled()
        expect(toastErrorMock).not.toHaveBeenCalled()
    })
})
