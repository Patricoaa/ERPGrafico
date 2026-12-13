import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { BankCreationWizard } from "../BankCreationWizard"

const onboardBank = vi.fn()
vi.mock("../../hooks/useBankOnboarding", () => ({
    useBankOnboarding: () => ({ onboardBank, isOnboarding: false }),
}))
vi.mock("@/features/accounting", () => ({ useAccountSearch: () => ({ accounts: [] }) }))
vi.mock("@/components/selectors/AccountSelector", () => ({ AccountSelector: () => null }))

const click = async (name: RegExp | string) => {
    const button = await screen.findByRole("button", { name })
    await waitFor(() => expect(button).toBeEnabled())
    fireEvent.click(button)
}

async function reachSummary(onOpenChange: (open: boolean) => void) {
    render(<BankCreationWizard open onOpenChange={onOpenChange} />)
    // The wizard resets itself one frame after opening.
    await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))
    fireEvent.change(screen.getByPlaceholderText("Ej: Banco de Chile"), { target: { value: " Banco Test " } })
    await click(/siguiente/i)
    await screen.findByRole("button", { name: /agregar cuenta corriente/i })
    await click(/siguiente/i)
    await screen.findByRole("button", { name: /agregar tarjeta/i })
    await click(/siguiente/i)
    await screen.findByRole("button", { name: "Crear todo" })
}

describe("BankCreationWizard", { timeout: 30_000 }, () => {
    // Braces: a returned mock would be run by vitest as the cleanup function.
    beforeEach(() => {
        onboardBank.mockReset()
    })

    it("no guarda nada antes de confirmar y envía todo en una petición", async () => {
        onboardBank.mockResolvedValue({ id: 1 })
        const onOpenChange = vi.fn()
        await reachSummary(onOpenChange)
        expect(onboardBank).not.toHaveBeenCalled()
        await click("Crear todo")
        await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
        expect(onboardBank).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ name: "Banco Test", accounts: [], cards: [] }),
        )
    })

    it("sigue abierto si el alta falla", async () => {
        onboardBank.mockImplementation(async () => { throw new Error("400") })
        const onOpenChange = vi.fn()
        await reachSummary(onOpenChange)
        await click("Crear todo")
        await waitFor(() => expect(onboardBank).toHaveBeenCalled())
        expect(screen.getByRole("button", { name: "Crear todo" })).toBeInTheDocument()
        expect(onOpenChange).not.toHaveBeenCalled()
    })
})
