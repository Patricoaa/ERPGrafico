import { describe, expect, it, vi } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useReopenConfirm } from "../useReopenConfirm"

function Harness({ mutation }: { mutation: (p: { id: number; reason?: string }) => Promise<unknown> }) {
    const { confirmAndExecute, dialog } = useReopenConfirm(mutation, { periodType: "contable" })
    return (
        <>
            <button onClick={() => confirmAndExecute(7)}>Reabrir</button>
            {dialog}
        </>
    )
}

describe("useReopenConfirm", () => {
    it("opens a modal with the period type and runs the mutation with the optional reason", async () => {
        const mutation = vi.fn().mockResolvedValue(undefined)
        render(<Harness mutation={mutation} />)
        expect(screen.queryByText("Reabrir período contable")).toBeNull()

        await userEvent.click(screen.getByRole("button", { name: "Reabrir" }))
        expect(await screen.findByText("Reabrir período contable")).toBeInTheDocument()

        await userEvent.type(screen.getByLabelText("Motivo de la reapertura"), "Corrección")
        await userEvent.click(screen.getByRole("button", { name: /Confirmar reapertura/ }))

        await waitFor(() => expect(mutation).toHaveBeenCalledWith({ id: 7, reason: "Corrección" }))
    })

    it("confirms without a reason", async () => {
        const mutation = vi.fn().mockResolvedValue(undefined)
        render(<Harness mutation={mutation} />)
        await userEvent.click(screen.getByRole("button", { name: "Reabrir" }))
        await userEvent.click(await screen.findByRole("button", { name: /Confirmar reapertura/ }))
        await waitFor(() => expect(mutation).toHaveBeenCalledWith({ id: 7, reason: undefined }))
    })

    it("cancel does not run the mutation", async () => {
        const mutation = vi.fn().mockResolvedValue(undefined)
        render(<Harness mutation={mutation} />)
        await userEvent.click(screen.getByRole("button", { name: "Reabrir" }))
        await userEvent.click(await screen.findByRole("button", { name: /Cancelar/ }))
        expect(mutation).not.toHaveBeenCalled()
    })
})
