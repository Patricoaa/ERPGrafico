import { act, fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { AnnulWorkOrderModal } from "../AnnulWorkOrderModal"

const m = vi.hoisted(() => ({ query: {} as Record<string, unknown> }))
vi.mock("../../hooks/useWorkOrderAnnulImpact", () => ({ useWorkOrderAnnulImpact: () => m.query }))

const impact = (over = {}) => ({
    data: { blocked_reason: null, purchase_orders_affected: [], open_tasks_count: 0, ...over },
    isLoading: false, isError: false,
})
const onConfirm = vi.fn().mockResolvedValue(undefined)
const onClose = vi.fn()
const open = () => render(<AnnulWorkOrderModal orderId={7} onClose={onClose} onConfirm={onConfirm} />)
const confirmButton = () => screen.getByRole("button", { name: /Anular OT/ })

beforeEach(() => vi.clearAllMocks())

describe("AnnulWorkOrderModal", () => {
    it("muestra las OC y tareas afectadas, y anula con el motivo", async () => {
        m.query = impact({
            purchase_orders_affected: [{ id: 1, display_id: "OC-12", status: "CONFIRMED" }],
            open_tasks_count: 2,
        })
        open()
        expect(screen.getByText("OC-12")).toBeInTheDocument()
        expect(screen.getByText(/recepciones, facturas y pagos/)).toBeInTheDocument()
        expect(screen.getByText("Se cerrarán 2 tareas pendientes.")).toBeInTheDocument()
        expect(confirmButton()).toBeDisabled()

        fireEvent.change(screen.getByRole("textbox"), { target: { value: "Cliente desistió" } })
        await act(async () => fireEvent.click(confirmButton()))
        expect(onConfirm).toHaveBeenCalledWith("Cliente desistió")
        expect(onClose).toHaveBeenCalled()
    })

    it("si no se puede anular explica por qué, sin pedir motivo, y deja volver", () => {
        m.query = impact({ blocked_reason: "No se puede anular: ya hay consumos." })
        open()
        expect(screen.getByText("No se puede anular: ya hay consumos.")).toBeInTheDocument()
        expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
        expect(confirmButton()).toBeDisabled()
        fireEvent.click(screen.getByRole("button", { name: "Volver" }))
        expect(onClose).toHaveBeenCalled()
    })

    it("no deja confirmar mientras revisa, y permite seguir si la revisión falla", () => {
        m.query = { data: undefined, isLoading: true, isError: false }
        const { rerender } = open()
        fireEvent.change(screen.getByRole("textbox"), { target: { value: "x" } })
        expect(confirmButton()).toBeDisabled()

        m.query = { data: undefined, isLoading: false, isError: true }
        rerender(<AnnulWorkOrderModal orderId={7} onClose={onClose} onConfirm={onConfirm} />)
        expect(screen.getByText(/No se pudo revisar/)).toBeInTheDocument()
        expect(confirmButton()).toBeEnabled()
    })
})
