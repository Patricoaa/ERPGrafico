import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { FiscalMatchCandidateCard, type FiscalMatchCardData } from "../FiscalMatchCandidateCard"

const card = (over: Partial<FiscalMatchCardData> = {}): FiscalMatchCardData => ({
    id: 81,
    label: "Venta TUU #81",
    counterparty: "Caja 1",
    date: "2026-11-10",
    datetime: "2026-11-10T11:40:00-03:00",
    amount: "9990.00",
    score: 95,
    warnings: [],
    ...over,
})

describe("FiscalMatchCandidateCard", () => {
    it("muestra etiqueta, contraparte, total y el chip de coincidencia", () => {
        render(<FiscalMatchCandidateCard part="tuu" card={card()} selected={false} onToggle={vi.fn()} />)
        expect(screen.getByText("Venta TUU #81")).toBeInTheDocument()
        expect(screen.getByText("Caja 1")).toBeInTheDocument()
        expect(screen.getByText("95 % coincidencia")).toBeInTheDocument()
        expect(screen.getByText(/9\.990/)).toBeInTheDocument()
    })

    it("seleccionar con un clic; la tarjeta elegida se anuncia", async () => {
        const user = userEvent.setup()
        const onToggle = vi.fn()
        const { rerender } = render(<FiscalMatchCandidateCard part="rcv" card={card()} selected={false} onToggle={onToggle} />)
        await user.click(screen.getByRole("checkbox", { name: /Venta TUU #81/ }))
        expect(onToggle).toHaveBeenCalled()
        rerender(<FiscalMatchCandidateCard part="rcv" card={card()} selected onToggle={onToggle} />)
        expect(screen.getByRole("checkbox", { name: /Venta TUU #81/ })).toHaveAttribute("aria-checked", "true")
    })

    it("una advertencia bloqueante deshabilita la tarjeta con su motivo", async () => {
        const user = userEvent.setup()
        const onToggle = vi.fn()
        render(
            <FiscalMatchCandidateCard
                part="tuu"
                card={card({ warnings: [{ code: "TYPE_INCOMPATIBLE", label: "Efectivo solo en boletas", blocking: true }] })}
                selected={false}
                onToggle={onToggle}
            />,
        )
        const el = screen.getByRole("checkbox", { name: /Venta TUU #81/ })
        expect(el).toHaveAttribute("aria-disabled", "true")
        expect(screen.getByText("Efectivo solo en boletas")).toBeInTheDocument()
        await user.click(el)
        expect(onToggle).not.toHaveBeenCalled()
    })

    it("advertencias no bloqueantes como chips; la tarjeta sigue seleccionable", () => {
        render(
            <FiscalMatchCandidateCard
                part="rcv"
                card={card({ score: 55, warnings: [{ code: "OTHER_AMOUNT", label: "Otro monto", blocking: false }] })}
                selected={false}
                onToggle={vi.fn()}
            />,
        )
        expect(screen.getByText("Otro monto")).toBeInTheDocument()
        expect(screen.getByRole("checkbox", { name: /Venta TUU #81/ })).not.toHaveAttribute("aria-disabled")
    })

    it("solo lectura: sin selección", () => {
        render(<FiscalMatchCandidateCard part="rcv" card={card()} selected={false} readOnly onToggle={vi.fn()} />)
        expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
    })

    it("el puntaje, las advertencias y el motivo de bloqueo llegan como descripción accesible", () => {
        render(
            <FiscalMatchCandidateCard
                part="tuu"
                card={card({ warnings: [{ code: "OTHER_DAY", label: "Otro día", blocking: false }, { code: "TYPE_INCOMPATIBLE", label: "Efectivo solo en boletas", blocking: true }] })}
                selected={false}
                onToggle={vi.fn()}
            />,
        )
        const el = screen.getByRole("checkbox", { name: /Venta TUU #81/ })
        expect(el).toHaveAccessibleDescription(/95 % coincidencia/)
        expect(el).toHaveAccessibleDescription(/Otro día/)
        expect(el).toHaveAccessibleDescription(/No se puede unir: Efectivo solo en boletas/)
    })
})
