import { render, screen } from "@testing-library/react"
import { vi, describe, it, expect } from "vitest"
import { CreatePayrollDrawer } from "../CreatePayrollDrawer"

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: () => true }) }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: () => null,
}))
vi.mock("@/features/hr/api/hrApi", () => ({ getEmployees: vi.fn(async () => []) }))
vi.mock("../../hooks/usePayrollMutations", () => ({ usePayrollMutations: () => ({ savePayroll: vi.fn(), isSaving: false }) }))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ year: 2026, month: 12 }) }))

describe("CreatePayrollDrawer (EntityDrawer)", () => {
    it("muestra la operación y el pie Cancelar / Crear Liquidación", () => {
        render(<CreatePayrollDrawer open onOpenChange={vi.fn()} onSaved={vi.fn()} />)
        expect(screen.getByText("Nueva Liquidación")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Cancelar" })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Crear Liquidación" })).toHaveAttribute("type", "submit")
    })
})
