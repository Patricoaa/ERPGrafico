import { Button } from "@/components/ui/button"
import { describe, it, expect, vi } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { CostCalculatorModal } from "@/components/tools/CostCalculatorModal"
import { GlobalModalProvider } from "@/components/providers/GlobalModalProvider"

// Como lo entrega el listado (`ProductListSerializer`): sin `available_uoms`.
const PRODUCT = {
    id: 1, name: "Papel couché", internal_code: "PC-1", cost_price: 1000, product_type: "STORABLE",
    track_inventory: true, uom: 3, uom_name: "Unidad",
}
const UOMS = [
    { id: 3, name: "Unidad", abbreviation: "un", category: 1, ratio: "1", is_active: true },
    { id: 4, name: "Ciento", abbreviation: "ct", category: 1, ratio: "100", is_active: true },
]

vi.mock("next/navigation", () => ({ usePathname: () => "/inventory/products", useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }))
vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ rate: 19, multiplier: 1.19 }) }))
vi.mock("@/features/inventory/hooks/useProducts", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useProducts: () => ({ products: [PRODUCT], isLoading: false }),
}))
vi.mock("@/features/inventory/hooks/useCategories", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useCategories: () => ({ categories: [], isLoading: false }),
}))
vi.mock("@/features/inventory/hooks/useUoMs", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useUoMs: () => ({ uoms: UOMS, isLoading: false }),
}))
vi.mock("@/components/selectors", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    ProductGridPicker: ({ onProductClick }: { onProductClick: (p: unknown) => void }) => (
        <Button type="button" onClick={() => onProductClick(PRODUCT)}>agregar-papel</Button>
    ),
}))

function renderCalculator(open: boolean) {
    return <GlobalModalProvider><CostCalculatorModal open={open} onOpenChange={() => {}} /></GlobalModalProvider>
}

describe("CostCalculatorModal", () => {
    it("se abre como modal 2xl, no como panel lateral", async () => {
        render(renderCalculator(true))
        const panel = await screen.findByRole("dialog", { name: /calculadora de costos/i })
        expect(panel).toHaveClass("sm:max-w-[1400px]")
        expect(panel).not.toHaveAttribute("data-side")
    })

    it("agrega un producto aunque el listado no traiga available_uoms", async () => {
        const user = userEvent.setup()
        render(renderCalculator(true))
        await user.click(await screen.findByRole("button", { name: "agregar-papel" }))
        expect(screen.getByText("Papel couché")).toBeInTheDocument()
        expect(screen.queryByText(/sin unidad de medida/i)).not.toBeInTheDocument()
    })

    it("conserva los productos elegidos al cerrar y volver a abrir", async () => {
        const user = userEvent.setup()
        const change = vi.fn()
        const { rerender } = render(<GlobalModalProvider><CostCalculatorModal open onOpenChange={change} /></GlobalModalProvider>)
        await user.click(await screen.findByRole("button", { name: "agregar-papel" }))
        expect(screen.getByText("Papel couché")).toBeInTheDocument()
        rerender(<GlobalModalProvider><CostCalculatorModal open={false} onOpenChange={change} /></GlobalModalProvider>)
        await waitFor(() => expect(screen.queryByText("Papel couché")).not.toBeInTheDocument())
        rerender(<GlobalModalProvider><CostCalculatorModal open onOpenChange={change} /></GlobalModalProvider>)
        expect(await screen.findByText("Papel couché")).toBeInTheDocument()
    })
})
