import { afterEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"

import { DatePicker } from "../DatePicker"

const originalTz = process.env.TZ

afterEach(() => {
    if (originalTz === undefined) delete process.env.TZ
    else process.env.TZ = originalTz
    vi.useRealTimers()
})

describe("DatePicker: atajos", () => {
    // Los formularios guardan `toISOString().split("T")[0]`: con hora de la noche daría el día siguiente.
    it.each([
        ["Hoy", "2026-12-31"],
        ["Mañana", "2027-01-01"],
        ["Fin de mes", "2026-12-31"],
    ])("«%s» a las 23:30 entrega el día, sin hora", (label, expected) => {
        process.env.TZ = "America/Santiago"
        vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-01T02:30:00Z") })
        const onDateChange = vi.fn()
        render(<DatePicker onDateChange={onDateChange} />)

        fireEvent.click(screen.getByRole("button", { name: /Seleccionar fecha/ }))
        fireEvent.click(screen.getByRole("button", { name: label }))
        fireEvent.click(screen.getByRole("button", { name: "Aceptar" }))

        const chosen = onDateChange.mock.calls[0]![0] as Date
        expect(chosen.toISOString().split("T")[0]).toBe(expected)
        expect(chosen.getHours()).toBe(0)
    })
})
