import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { BankCreationWizard } from "../BankCreationWizard"

const onboardBank = vi.fn()
vi.mock("../../hooks/useBankOnboarding", () => ({
    useBankOnboarding: () => ({ onboardBank, isOnboarding: false }),
}))
vi.mock("@/features/accounting", () => ({ useAccountSearch: () => ({ accounts: [] }) }))
vi.mock("@/components/selectors/AccountSelector", () => ({
    AccountSelector: ({ label, onChange }: { label: string; onChange: (id: string) => void }) => (
        <button type="button" onClick={() => onChange("5")}>elegir {label}</button>
    ),
}))

const next = () => fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
const fill = (placeholder: string, value: string) =>
    fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } })
const heading = (name: string) => screen.findByRole("heading", { name })

async function typeBankName() {
    fill("Ej: Banco de Chile", " Banco Test ")
    next()
    await heading("Cuentas corrientes")
}

async function reachSummary() {
    next()
    await heading("Tarjetas de crédito")
    next()
    return screen.findByRole("button", { name: "Crear banco" })
}

describe("BankCreationWizard", { timeout: 30_000 }, () => {
    // Braces: a returned mock would be run by vitest as the cleanup function.
    beforeEach(() => {
        onboardBank.mockReset()
    })

    it("abre con el riel plegado", () => {
        render(<BankCreationWizard open onOpenChange={vi.fn()} />)
        expect(screen.getByRole("button", { name: "Expandir etapas" })).toBeInTheDocument()
    })

    it("no avanza sin el nombre y dice por qué", async () => {
        render(<BankCreationWizard open onOpenChange={vi.fn()} />)
        next()
        expect(await screen.findByText("Falta el nombre del banco")).toBeInTheDocument()
        expect(screen.queryByRole("heading", { name: "Cuentas corrientes" })).not.toBeInTheDocument()
    })

    it("no guarda nada antes de confirmar y envía todo en una petición", async () => {
        onboardBank.mockResolvedValue({ id: 1 })
        const onOpenChange = vi.fn()
        render(<BankCreationWizard open onOpenChange={onOpenChange} />)
        await typeBankName()

        fireEvent.click(screen.getByRole("button", { name: "Agregar cuenta corriente" }))
        next()
        expect(await screen.findByText("Ponle un nombre a la cuenta")).toBeInTheDocument()
        fill("Ej: BCI Corriente", "Corriente")
        fill("00123456", "123")
        fireEvent.click(screen.getByRole("button", { name: "elegir Cuenta contable" }))

        const create = await reachSummary()
        expect(onboardBank).not.toHaveBeenCalled()
        fireEvent.click(create)

        await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
        expect(onboardBank).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                name: "Banco Test",
                accounts: [{ name: "Corriente", account_number: "123", currency: "CLP", account: 5, tenders: [] }],
                cards: [],
            }),
        )
    })

    it("sigue abierto si el alta falla", async () => {
        onboardBank.mockImplementation(async () => { throw new Error("400") })
        const onOpenChange = vi.fn()
        render(<BankCreationWizard open onOpenChange={onOpenChange} />)
        await typeBankName()
        fireEvent.click(await reachSummary())
        await waitFor(() => expect(onboardBank).toHaveBeenCalled())
        expect(screen.getByRole("button", { name: "Crear banco" })).toBeInTheDocument()
        expect(onOpenChange).not.toHaveBeenCalled()
    })
})
