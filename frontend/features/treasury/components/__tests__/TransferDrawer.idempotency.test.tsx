import type { ReactNode } from "react"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { TransferPayload } from "../../types"
import { TransferDrawer } from "../TransferDrawer"

type TransferRequest = { payload: TransferPayload; idempotencyKey: string }

const m = vi.hoisted(() => ({ createTransfer: vi.fn<(request: TransferRequest) => Promise<void>>(), serverDate: new Date("2026-12-26T12:00:00Z") }))

vi.mock("@/features/_shared", () => ({
    EntityDrawer: ({ children, form }: { children: ReactNode; form: { id: string } }) => (
        <div>{children}<button type="submit" form={form.id}>Confirmar Traspaso</button></div>
    ),
}))
vi.mock("@/components/selectors", () => ({
    TreasuryAccountSelector: ({ label, onChange }: { label: string; onChange: (id: string) => void }) => (
        <button type="button" onClick={() => onChange(label === "Cuenta Origen" ? "1" : "2")}>{label}</button>
    ),
}))
vi.mock("@/components/shared", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/components/shared")>(),
    PeriodValidationDateInput: () => null,
}))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ serverDate: m.serverDate, isLoading: false }) }))
vi.mock("@/features/treasury/hooks/useTreasuryAccounts", () => ({ useTreasuryAccounts: () => ({ accounts: [], isLoading: false }) }))
vi.mock("@/features/treasury/hooks/useTransfer", () => ({ useTransfer: () => ({ createTransfer: m.createTransfer, isCreating: false }) }))

describe("TransferDrawer idempotency", () => {
    beforeEach(() => {
        m.createTransfer.mockReset()
        vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T12:00:00Z") })
    })
    afterEach(() => { vi.useRealTimers() })

    async function submitTwice(failure: unknown) {
        m.createTransfer.mockRejectedValue(failure)
        render(<TransferDrawer open onOpenChange={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: "Cuenta Origen" }))
        fireEvent.click(screen.getByRole("button", { name: "Cuenta Destino" }))
        fireEvent.change(screen.getByPlaceholderText("0"), { target: { value: "500" } })
        const submit = screen.getByRole("button", { name: "Confirmar Traspaso" })
        fireEvent.click(submit)
        await waitFor(() => expect(m.createTransfer).toHaveBeenCalledTimes(1))
        vi.setSystemTime(new Date("2026-12-26T12:00:07Z"))
        fireEvent.click(submit)
        await waitFor(() => expect(m.createTransfer).toHaveBeenCalledTimes(2))
        return m.createTransfer.mock.calls.map((call) => call[0])
    }

    it("renews the key after the server rejects the transfer", async () => {
        const [first, second] = await submitTwice({ response: { status: 400 } })
        expect(first?.idempotencyKey).toBeTruthy()
        expect(second?.idempotencyKey).not.toBe(first?.idempotencyKey)
    })

    it("sends the same key and body when no response arrived", async () => {
        const [first, second] = await submitTwice(new Error("Network Error"))
        expect(second).toEqual(first)
    })
})
