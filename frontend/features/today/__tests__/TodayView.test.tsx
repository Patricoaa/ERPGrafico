import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { TodayView } from "../components/TodayView"

const m = vi.hoisted(() => ({ granted: [] as string[] }))

vi.mock("@/components/shared", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/components/shared")>()),
    PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: (p: string) => m.granted.includes(p) }) }))
vi.mock("@/features/workflow", () => ({ usePendingTasksCount: () => 3 }))
vi.mock("../hooks/useToday", () => ({
    useWorkToday: () => ({ data: { date: "2026-12-25", overdue: 2, due_today: 1, mine: 4, by_stage: { PRESS: 3, PREPRESS: 1 } }, isLoading: false, isError: false, refetch: vi.fn() }),
    useOrdersToInvoice: (enabled: boolean) => ({ data: enabled ? 5 : undefined, isLoading: false, isError: false, refetch: vi.fn() }),
    useOpenPosSessions: (enabled: boolean) => ({ data: enabled ? 1 : undefined, isLoading: false, isError: false, refetch: vi.fn() }),
}))

describe("TodayView", () => {
    beforeEach(() => { m.granted = [] })

    it("el operador de producción ve atrasadas, para hoy y la cola por etapa", () => {
        m.granted = ["production.view_dashboard_production"]
        render(<TodayView />)
        expect(screen.getByRole("heading", { name: "Mi trabajo" })).toBeInTheDocument()
        expect(screen.getByRole("link", { name: /Atrasadas/ })).toHaveAttribute("href", "/production/orders?view=list&v=overdue&overdue=true")
        expect(screen.getByRole("link", { name: /Para hoy/ })).toHaveAttribute("href", "/production/orders?view=list&v=due_today&due_today=true")
        expect(screen.getByRole("link", { name: /Asignadas a mí/ })).toHaveAttribute("href", "/production/orders?view=list&v=mine&my_tasks=true")
        expect(screen.getByRole("list", { name: "Cola por etapa" })).toHaveTextContent("Impresión")
        expect(screen.queryByRole("heading", { name: "Por facturar y caja" })).not.toBeInTheDocument()
    })

    it("ventas ve lo por facturar y no la caja", () => {
        m.granted = ["sales.view_dashboard_sales"]
        render(<TodayView />)
        expect(screen.getByText("Pedidos por facturar")).toBeInTheDocument()
        expect(screen.queryByText("Cajas abiertas")).not.toBeInTheDocument()
        expect(screen.queryByRole("heading", { name: "Mi trabajo" })).not.toBeInTheDocument()
    })
})
