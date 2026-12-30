import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import SalesError from "../../sales/error"

describe("pantalla de error de un módulo", () => {
    it("nombra el módulo, registra el error y permite reintentar", () => {
        const log = vi.spyOn(console, "error").mockImplementation(() => {})
        const error = new Error("Falló la carga")
        const reset = vi.fn()

        render(<SalesError error={error} reset={reset} />)

        expect(screen.getByText("Error en Ventas")).toBeInTheDocument()
        expect(screen.getByText("Falló la carga")).toBeInTheDocument()
        expect(log).toHaveBeenCalledWith(error)
        fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
        expect(reset).toHaveBeenCalledOnce()
        log.mockRestore()
    })
})
