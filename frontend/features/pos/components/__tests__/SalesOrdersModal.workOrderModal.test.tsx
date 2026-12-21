import type React from "react"
import { describe, expect, it, vi } from "vitest"
import { act, render, screen } from "@testing-library/react"

// La OT es un modal (ADR-0234): en el POS se abre sobre el documento, no se apila como panel.

const scope = vi.hoisted(() => ({
    open: null as null | ((label: string, id: number, data?: unknown) => void),
    // Stable, like the real one: a new function each render would restart the stack effects.
    runGuarded: (fn: () => void) => fn(),
}))

vi.mock("@/features/sales", () => ({ SalesOrdersView: () => <div data-testid="orders-list" /> }))
vi.mock("@/features/orders", () => ({
    OrderSheet: ({ id }: { id: number }) => <div data-testid="order-sheet">{`order ${id}`}</div>,
    InvoiceSheet: () => null,
    NoteWizardTab: () => null,
}))
vi.mock("@/lib/entity-drawers", () => ({
    POSSessionDrawer: () => null,
    hasEntityDrawer: () => true,
    ENTITY_DRAWERS: {
        "production.workorder": ({ id, open }: { id: number; open: boolean }) => (open ? <div data-testid="ot-modal">{`OT ${id}`}</div> : null),
        "contacts.contact": ({ id, open }: { id: number; open: boolean }) => (open ? <div data-testid="contact-panel">{`contact ${id}`}</div> : null),
    },
}))
vi.mock("../../operator", () => ({
    useOperatorGate: () => ({ release: vi.fn(async () => undefined), setChallengeTarget: vi.fn() }),
}))
vi.mock("@/components/providers/GlobalModalProvider", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/components/providers/GlobalModalProvider")>()),
    useGlobalModalActions: () => ({ runGuarded: scope.runGuarded }),
    EntityNavigationScope: ({ open, children }: { open: typeof scope.open; children: React.ReactNode }) => {
        scope.open = open
        return <>{children}</>
    },
}))
vi.mock("@/lib/pos-operator", () => ({ setPosOperatorHeaders: vi.fn() }))

import { SalesOrdersModal } from "../SalesOrdersModal"

describe("SalesOrdersModal · la OT es un modal", () => {
    it("abre la OT sobre la orden, que sigue visible y no pasa a un panel apilado", async () => {
        render(<SalesOrdersModal open onOpenChange={vi.fn()} posSessionId={5} initialOrderId={42} />)
        await screen.findByTestId("order-sheet")

        act(() => scope.open?.("production.workorder", 7))

        expect(await screen.findByTestId("ot-modal")).toHaveTextContent("OT 7")
        expect(screen.getByTestId("order-sheet").closest(".hidden")).toBeNull()
    })

    it("el resto de las fichas sí se apilan como panel y cubren la orden", async () => {
        render(<SalesOrdersModal open onOpenChange={vi.fn()} posSessionId={5} initialOrderId={42} />)
        await screen.findByTestId("order-sheet")

        act(() => scope.open?.("contacts.contact", 3))

        expect(await screen.findByTestId("contact-panel")).toBeInTheDocument()
        expect(screen.getByTestId("order-sheet").closest(".hidden")).not.toBeNull()
    })
})
