import { useState } from "react"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { QuantityStepper, type QuantityStepperProps } from "./QuantityStepper"

const field = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Cantidad de Resma" })
const less = () => screen.getByRole("button", { name: "Quitar uno de Resma" })
const more = () => screen.getByRole("button", { name: "Agregar uno de Resma" })

function setup(props: Partial<QuantityStepperProps> = {}) {
    const onChange = vi.fn()
    render(<QuantityStepper value={5} label="Resma" onChange={onChange} {...props} />)
    return onChange
}

describe("QuantityStepper", () => {
    it("aplica lo escrito solo al salir, no en cada tecla", () => {
        const onChange = setup()
        fireEvent.change(field(), { target: { value: "" } })
        fireEvent.change(field(), { target: { value: "250" } })
        expect(field().value).toBe("250")
        expect(onChange).not.toHaveBeenCalled()
        fireEvent.blur(field())
        expect(onChange.mock.calls).toEqual([[250]])
    })

    it("Enter aplica una sola vez y saca el foco del campo", () => {
        const onChange = setup()
        field().focus()
        fireEvent.change(field(), { target: { value: "2,5" } })
        fireEvent.keyDown(field(), { key: "Enter" })
        expect(onChange.mock.calls).toEqual([[2.5]])
        expect(document.activeElement).toBe(more())
    })

    it("Escape, un campo vacío o un código de barras conservan la cantidad", () => {
        const onChange = setup()
        fireEvent.change(field(), { target: { value: "9" } })
        fireEvent.keyDown(field(), { key: "Escape" })
        expect(field().value).toBe("5")
        for (const value of ["", "0", "7801234567890"]) {
            fireEvent.change(field(), { target: { value } })
            fireEvent.blur(field())
        }
        expect(onChange).not.toHaveBeenCalled()
        expect(field().value).toBe("5")
    })

    it("− se detiene en 1 sin perder el foco", () => {
        const onChange = setup({ value: 1 })
        less().focus()
        fireEvent.click(less())
        expect(onChange).not.toHaveBeenCalled()
        expect(less().getAttribute("aria-disabled")).toBe("true")
        expect(document.activeElement).toBe(less())
    })

    it("+ se detiene en el máximo", () => {
        const onChange = setup({ value: 12, max: 12 })
        fireEvent.click(more())
        fireEvent.keyDown(field(), { key: "ArrowUp" })
        expect(onChange).not.toHaveBeenCalled()
    })

    it("tres toques seguidos suman tres aunque el servidor tarde", async () => {
        const resolvers: (() => void)[] = []
        const onChange = vi.fn(() => new Promise<void>(resolve => { resolvers.push(resolve) }))
        setup({ onChange })
        for (let i = 0; i < 3; i++) fireEvent.click(more())
        expect(onChange.mock.calls).toEqual([[6], [7], [8]])
        expect(field().value).toBe("8")
        // El cambio se rechazó (`value` no varió): vuelve a la cantidad vigente.
        await act(async () => { resolvers.forEach(resolve => { resolve() }); await Promise.resolve() })
        expect(field().value).toBe("5")
    })

    it("en modo táctil los botones responden a click, que también dan teclado y lector de pantalla", () => {
        const onEdit = vi.fn()
        const onChange = setup({ onEdit })
        fireEvent.pointerDown(more())
        expect(onChange).not.toHaveBeenCalled()
        fireEvent.click(more())
        expect(onChange).toHaveBeenCalledWith(6)
        fireEvent.click(screen.getByRole("button", { name: /^Cantidad de Resma/ }))
        expect(onEdit).toHaveBeenCalled()
    })

    it("sigue a un valor controlado", () => {
        const Host = () => {
            const [value, setValue] = useState(1)
            return <QuantityStepper value={value} label="Resma" onChange={setValue} />
        }
        render(<Host />)
        fireEvent.click(more())
        fireEvent.click(more())
        expect(field().value).toBe("3")
    })
})
