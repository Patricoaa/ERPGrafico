import type React from "react"
import { describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"

vi.mock("@/features/sales", () => ({ SalesOrdersView: () => <div data-testid="orders-list" /> }))
vi.mock("@/features/orders", () => ({
    OrderSheet: ({ id }: { id: number }) => <div data-testid="order-sheet">{`order ${id}`}</div>,
    InvoiceSheet: () => null,
    NoteWizardTab: () => null,
}))
vi.mock("../../operator", () => ({
    useOperatorGate: () => ({ release: vi.fn(async () => undefined), setChallengeTarget: vi.fn() }),
}))
vi.mock("@/components/providers/GlobalModalProvider", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/components/providers/GlobalModalProvider")>()),
    useGlobalModalActions: () => ({ runGuarded: (fn: () => void) => fn() }),
    EntityNavigationScope: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))
vi.mock("@/lib/pos-operator", () => ({ setPosOperatorHeaders: vi.fn() }))

import { SalesOrdersModal } from "../SalesOrdersModal"

describe("SalesOrdersModal initialOrderId", () => {
    it("abre directo la OV escaneada en vez de la lista", async () => {
        render(<SalesOrdersModal open onOpenChange={vi.fn()} posSessionId={5} initialOrderId={42} />)
        expect(await screen.findByTestId("order-sheet")).toHaveTextContent("order 42")
    })

    it("sin initialOrderId muestra la lista", async () => {
        render(<SalesOrdersModal open onOpenChange={vi.fn()} posSessionId={5} />)
        expect(await screen.findByTestId("orders-list")).toBeInTheDocument()
        expect(screen.queryByTestId("order-sheet")).toBeNull()
    })
})
