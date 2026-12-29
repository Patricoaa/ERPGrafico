import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import type { FiscalMatchCardData } from "../FiscalMatchCandidateCard"
import { FiscalMatchLinkedCard } from "../FiscalMatchLinkedCard"

const card: FiscalMatchCardData = { id: 81, label: "Venta TUU #81", counterparty: "Caja 1", date: "2026-11-10", datetime: "2026-11-10T11:40:00-03:00", amount: "9990.00" }

describe("FiscalMatchLinkedCard", () => {
    it("registro unido: abre su ficha y se puede quitar; en espera, «Se quitará» con «Deshacer»", async () => {
        const user = userEvent.setup()
        const [onOpen, onRemove, onUndo] = [vi.fn(), vi.fn(), vi.fn()]
        const props = { card, onOpen, onRemove, onUndo }
        const { rerender } = render(<FiscalMatchLinkedCard {...props} state="linked" />)
        expect(screen.getByText(/9\.990/)).toBeInTheDocument()
        await user.click(screen.getByRole("button", { name: "Venta TUU #81" }))
        expect(onOpen).toHaveBeenCalled()
        await user.click(screen.getByRole("button", { name: "Quitar Venta TUU #81" }))
        expect(onRemove).toHaveBeenCalled()
        rerender(<FiscalMatchLinkedCard {...props} state="toRemove" />)
        expect(screen.getByText("Se quitará")).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: /Quitar/ })).not.toBeInTheDocument()
        await user.click(screen.getByRole("button", { name: "Deshacer Venta TUU #81" }))
        expect(onUndo).toHaveBeenCalled()
    })

    it("por unir: lo dice en texto junto a sus advertencias", () => {
        render(<FiscalMatchLinkedCard card={{ ...card, warnings: [{ code: "OTHER_DAY", label: "Otro día", blocking: false }] }} state="selected" onUndo={vi.fn()} />)
        expect(screen.getByText("Por unir")).toBeInTheDocument()
        expect(screen.getByText("Otro día")).toBeInTheDocument()
    })

    it("error del guardado y pago por elegir", () => {
        render(
            <FiscalMatchLinkedCard
                card={card}
                state="error"
                error="Pago ya tomado"
                payment={{ options: [{ id: 7, amount: "9990.00", created_at: "2026-11-10T11:39:00-03:00", method: "Tarjeta", same_amount: true }], value: null, onChange: vi.fn(), missing: true }}
            />,
        )
        expect(screen.getAllByRole("alert")[0]).toHaveTextContent("Pago ya tomado")
        expect(screen.getByText("Elige el pago")).toBeInTheDocument()
    })

    it("solo lectura: sin «Quitar» ni «Deshacer»", () => {
        const { rerender } = render(<FiscalMatchLinkedCard card={card} state="linked" readOnly onRemove={vi.fn()} onUndo={vi.fn()} />)
        expect(screen.queryByRole("button")).not.toBeInTheDocument()
        rerender(<FiscalMatchLinkedCard card={card} state="selected" readOnly onUndo={vi.fn()} />)
        expect(screen.queryByRole("button")).not.toBeInTheDocument()
    })
})
