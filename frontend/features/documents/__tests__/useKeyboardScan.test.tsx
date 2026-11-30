import { renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useKeyboardScan } from "../hooks/useKeyboardScan"

function scan(text: string, target: EventTarget = window) {
    let t = 1000
    const press = (key: string) => {
        const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })
        Object.defineProperty(event, "timeStamp", { value: t })
        t += 10
        target.dispatchEvent(event)
        return event
    }
    for (const ch of text) press(ch)
    return press("Enter")
}

describe("useKeyboardScan", () => {
    afterEach(() => { document.body.innerHTML = "" })

    it("entrega cualquier ráfaga (p. ej. un código de producto) y consume el Enter si el handler la atiende", () => {
        const onScan = vi.fn().mockReturnValue(true)
        renderHook(() => useKeyboardScan(onScan))
        const enter = scan("7801234567890")
        expect(onScan).toHaveBeenCalledWith("7801234567890")
        expect(enter.defaultPrevented).toBe(true)
    })

    it("no consume el Enter si el handler no la atiende", () => {
        renderHook(() => useKeyboardScan(() => false))
        expect(scan("ABCDEF12").defaultPrevented).toBe(false)
    })

    it("con el foco en un campo de texto no actúa (el campo recibe el escaneo)", () => {
        const onScan = vi.fn().mockReturnValue(true)
        renderHook(() => useKeyboardScan(onScan))
        const input = document.createElement("input")
        document.body.appendChild(input)
        input.focus()
        scan("ERPOV20", input)
        expect(onScan).not.toHaveBeenCalled()
    })
})
