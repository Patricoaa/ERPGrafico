import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { TreasuryAccountWizard } from "../TreasuryAccountWizard"

const provision = vi.fn()
vi.mock("../../hooks/useMasterData", () => ({
    useBanks: () => ({ banks: [{ id: 7, name: "Banco Test" }] }),
}))
vi.mock("../../hooks/useTreasuryAccounts", () => ({
    useProvisionAccount: () => ({ provision, isProvisioning: false }),
}))
vi.mock("@/components/selectors/AccountSelector", () => ({
    AccountSelector: ({ onChange }: { onChange: (id: string) => void }) => (
        <button type="button" onClick={() => onChange("5")}>elegir cuenta</button>
    ),
}))

const next = async () => {
    const button = screen.getByRole("button", { name: /siguiente/i })
    await waitFor(() => expect(button).toBeEnabled())
    fireEvent.click(button)
}

/** The wizard resets itself one frame after opening; interacting earlier would be wiped. */
async function renderOpen(props: { onOpenChange?: (open: boolean) => void; defaultBankId?: number } = {}) {
    render(<TreasuryAccountWizard open onOpenChange={props.onOpenChange ?? vi.fn()} defaultBankId={props.defaultBankId} />)
    await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))
}

/** Fills a cash account and reaches the confirmation step. */
async function fillCashAccount() {
    fireEvent.click(screen.getByRole("button", { name: /efectivo físico/i }))
    fireEvent.change(await screen.findByPlaceholderText("Ej: BCI Corriente"), { target: { value: "Caja 1" } })
    fireEvent.click(screen.getByRole("button", { name: "elegir cuenta" }))
    await next()
    await screen.findByRole("button", { name: /solo ventas/i })
    await next()
    return screen.findByRole("button", { name: "Crear Cuenta" })
}

// Several role queries over the whole dialog: slow on a loaded runner.
describe("TreasuryAccountWizard", { timeout: 30_000 }, () => {
    beforeEach(() => {
        provision.mockReset()
        // jsdom lacks it and the Radix select calls it when opening.
        Element.prototype.scrollIntoView = vi.fn()
    })

    it("sigue abierto si la creación falla", async () => {
        provision.mockImplementation(async () => { throw new Error("400") })
        const onOpenChange = vi.fn()
        await renderOpen({ onOpenChange })
        fireEvent.click(await fillCashAccount())
        await waitFor(() => expect(provision).toHaveBeenCalled())
        await waitFor(() => expect(screen.getByRole("button", { name: "Crear Cuenta" })).toBeEnabled())
        expect(onOpenChange).not.toHaveBeenCalled()
    })

    it("se cierra al crear la cuenta", async () => {
        provision.mockResolvedValue({})
        const onOpenChange = vi.fn()
        await renderOpen({ onOpenChange })
        fireEvent.click(await fillCashAccount())
        await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    })

    it("envía el número de tarjeta en una tarjeta de crédito", async () => {
        provision.mockResolvedValue({})
        await renderOpen({ defaultBankId: 7 })
        fireEvent.click(screen.getByRole("button", { name: /línea propia/i }))
        fireEvent.change(await screen.findByPlaceholderText("Ej: BCI Corriente"), { target: { value: "Visa" } })
        fireEvent.click(screen.getByRole("button", { name: "elegir cuenta" }))
        // Choosing the type clears the bank; pick it again (the second select, after the currency).
        fireEvent.click(screen.getAllByRole("combobox")[1]!)
        fireEvent.click(await screen.findByRole("option", { name: "Banco Test" }))
        fireEvent.change(screen.getByPlaceholderText("0000 0000 0000 0000"), { target: { value: "4111" } })
        await next()
        await screen.findByRole("button", { name: /solo ventas/i })
        await next()
        fireEvent.click(await screen.findByRole("button", { name: "Crear Cuenta" }))
        await waitFor(() => expect(provision).toHaveBeenCalledWith(
            expect.objectContaining({ account_type: "CREDIT_CARD", card_number: "4111", account_number: null }),
        ))
    })
})
