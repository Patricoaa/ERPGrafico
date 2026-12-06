import { render, screen } from "@testing-library/react"
import { vi, describe, it, expect, beforeEach } from "vitest"
import { AccountRecordDrawer } from "../AccountRecordDrawer"
import type { Account } from "../../types"

const m = vi.hoisted(() => ({ drawer: vi.fn() }))

vi.mock("../../hooks/useAccounts", () => ({ useAccounts: () => ({ accounts: [{ id: 1 }, { id: 2 }] }) }))
vi.mock("@/features/finance", () => ({
    AccountDrawer: (props: { account: { id: number }; accounts: unknown[]; recordPending: boolean }) => {
        m.drawer(props)
        return <div>drawer:{props.account.id}:{props.accounts.length}:{String(props.recordPending)}</div>
    },
}))

const account = { id: 7, code: "1.1" } as Account

describe("AccountRecordDrawer (ADR-0152, ADR-0170)", () => {
    beforeEach(() => m.drawer.mockReset())

    it("monta la cuenta con el plan de cuentas completo", async () => {
        render(<AccountRecordDrawer account={account} open onOpenChange={vi.fn()} />)
        expect(await screen.findByText("drawer:7:2:false")).toBeInTheDocument()
    })

    it("pasa recordPending mientras llega el detalle", async () => {
        render(<AccountRecordDrawer account={account} recordPending open onOpenChange={vi.fn()} />)
        expect(await screen.findByText("drawer:7:2:true")).toBeInTheDocument()
    })
})
