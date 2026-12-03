import { render, screen } from "@testing-library/react"
import { NuqsTestingAdapter } from "nuqs/adapters/testing"
import { describe, expect, it, vi } from "vitest"
import type { Payroll } from "@/types/hr"

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: () => true }) }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: () => null,
}))

import { PayrollPaymentsDrawer } from "../PayrollPaymentsDrawer"

const payroll = { id: 9, display_id: "LIQ-9", period_label: "Noviembre 2026" } as unknown as Payroll

describe("PayrollPaymentsDrawer sobre EntityDrawer ledger (ADR-0170)", () => {
    it("muestra la liquidacion, la tabla de pagos y no ofrece guardar ni menu", () => {
        render(
            <NuqsTestingAdapter>
                <PayrollPaymentsDrawer open onOpenChange={vi.fn()} payroll={payroll} allPayments={[]} />
            </NuqsTestingAdapter>,
        )
        expect(screen.getByText("Pagos — LIQ-9")).toBeInTheDocument()
        expect(screen.getByText("Noviembre 2026")).toBeInTheDocument()
        expect(screen.getByText("Fecha")).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: /Guardar/ })).toBeNull()
        expect(screen.queryByRole("button", { name: /acciones/i })).toBeNull()
    })
})
