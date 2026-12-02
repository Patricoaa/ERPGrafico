import { useEffect } from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NuqsTestingAdapter } from "nuqs/adapters/testing"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { CreditContact } from "../../api/creditsApi"

const m = vi.hoisted(() => ({ error: undefined as unknown }))
vi.mock("../../hooks/useCreditLedger", () => ({
    useCreditLedger: (_id: number, opts?: { onError?: (e: unknown) => void }) => {
        useEffect(() => { if (m.error) opts?.onError?.(m.error) }, []) // eslint-disable-line react-hooks/exhaustive-deps
        return { ledger: [], isLoading: false, refetch: vi.fn() }
    },
}))
vi.mock("../../api/creditsApi", () => ({ writeOffSaleOrder: vi.fn(), unblockContact: vi.fn(), recoverDebt: vi.fn() }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: () => true }) }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: () => null,
}))

import { CreditContactLedgerDrawer } from "../CreditContactLedgerDrawer"

const contact = { id: 5, name: "Cliente SpA", is_default_customer: false } as unknown as CreditContact

function renderDrawer(mode: "portfolio" | "blacklist") {
    return render(
        <NuqsTestingAdapter>
            <CreditContactLedgerDrawer contact={contact} open onOpenChange={vi.fn()} mode={mode} onRefresh={vi.fn()} />
        </NuqsTestingAdapter>,
    )
}

describe("CreditContactLedgerDrawer sobre EntityDrawer ledger (ADR-0170)", () => {
    beforeEach(() => { m.error = undefined })

    it("muestra el contacto y, en lista negra, las acciones en el menu", async () => {
        renderDrawer("blacklist")
        expect(screen.getByText("Cliente SpA")).toBeInTheDocument()
        expect(screen.getByText("Historial de castigos e incobrables")).toBeInTheDocument()
        await userEvent.click(screen.getByRole("button", { name: /acciones/i }))
        expect(await screen.findByText("Registrar Pago")).toBeInTheDocument()
        expect(screen.getByText("Rehabilitar Crédito")).toBeInTheDocument()
    })

    it("en cartera no hay menu de acciones", () => {
        renderDrawer("portfolio")
        expect(screen.queryByRole("button", { name: /acciones/i })).toBeNull()
    })

    it("si la carga falla muestra el error", async () => {
        m.error = new Error("boom")
        renderDrawer("portfolio")
        expect(await screen.findByText(/No se pudo cargar/)).toBeInTheDocument()
    })
})
