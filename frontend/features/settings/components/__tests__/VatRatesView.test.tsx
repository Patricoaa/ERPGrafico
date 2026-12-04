import { beforeEach, describe, expect, it, vi } from "vitest"
import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

const mocks = vi.hoisted(() => ({ update: vi.fn(), settings: {} as { default_vat_rate: unknown } }))
vi.mock("@/features/settings/hooks/useBillingSettings", () => ({
    useBillingSettings: () => ({ settings: mocks.settings, isLoading: false, updateSettings: mocks.update }),
}))
vi.mock("@/hooks/useUnsavedChangesGuard", () => ({ useUnsavedChangesGuard: vi.fn() }))

import { VatRatesView } from "../VatRatesView"

// DRF entrega el DecimalField como texto.
const server = (value: string) => ({ default_vat_rate: value })
const input = () => screen.getByRole("spinbutton", { name: "Tasa de IVA (%)" }) as HTMLInputElement

beforeEach(() => {
    vi.clearAllMocks()
    mocks.update.mockResolvedValue(undefined)
    mocks.settings = server("19.00")
})

describe("VatRatesView", () => {
    it("muestra como número la tasa que llega como texto", () => {
        render(<VatRatesView />)
        expect(input().value).toBe("19")
    })

    it("un refresco no pisa lo escrito mientras se guardaba, y se vuelve a enviar", async () => {
        let finish = () => {}
        mocks.update.mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve }))
        const view = render(<VatRatesView />)
        await userEvent.tripleClick(input())
        await userEvent.keyboard("1")
        await waitFor(() => expect(mocks.update).toHaveBeenCalledWith({ default_vat_rate: 1 }), { timeout: 3000 })
        await userEvent.type(input(), "5")
        mocks.settings = server("1.00")
        view.rerender(<VatRatesView />)
        expect(input().value).toBe("15")
        await act(async () => finish())
        await waitFor(() => expect(mocks.update).toHaveBeenLastCalledWith({ default_vat_rate: 15 }), { timeout: 3000 })
    }, 15000)

    it("abrir la vista, con los datos llegando después, no guarda nada", async () => {
        mocks.settings = undefined as unknown as { default_vat_rate: unknown }
        const view = render(<VatRatesView />)
        mocks.settings = server("10.00")
        view.rerender(<VatRatesView />)
        mocks.settings = server("12.00")
        view.rerender(<VatRatesView />)
        await new Promise((resolve) => setTimeout(resolve, 1300))
        expect(input().value).toBe("12")
        expect(mocks.update).not.toHaveBeenCalled()
    }, 15000)

    it("vacío o fuera de rango no se envía", async () => {
        render(<VatRatesView />)
        await userEvent.clear(input())
        expect(input().value).toBe("")
        await userEvent.type(input(), "101")
        await userEvent.clear(input())
        await new Promise((resolve) => setTimeout(resolve, 1300))
        expect(mocks.update).not.toHaveBeenCalledWith({ default_vat_rate: 0 })
        expect(mocks.update).not.toHaveBeenCalledWith({ default_vat_rate: 101 })
        expect(mocks.update).not.toHaveBeenCalled()
    }, 15000)
})
