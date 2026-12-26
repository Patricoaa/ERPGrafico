import { fireEvent, render, screen } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { vi, describe, it, expect, beforeEach } from "vitest"
import type { BOM } from "../../types"
import { BOMDrawer } from "../BOMDrawer"

const m = vi.hoisted(() => ({ can: vi.fn<(permission: string) => boolean>(() => true), loadingVariants: false }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: m.can }) }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: () => null,
}))
vi.mock("@/features/documents", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/documents")>(),
    useDocumentOutput: () => ({ preview: vi.fn(), download: vi.fn(), print: vi.fn(), previewState: {} }),
    DocumentPreviewModal: () => null,
}))
vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ multiplier: 1.19, rate: 19 }) }))
vi.mock("../../hooks", async (importOriginal) => ({
    ...await importOriginal<typeof import("../../hooks")>(),
    useUoMs: () => ({ data: [], isLoading: false }),
    useAllowedDteTypes: () => ({ data: ["FACTURA"], isLoading: false }),
    useProductionVariants: (id?: number) => ({ variants: [], isVariantsLoading: !!id && m.loadingVariants }),
    useInvalidateBomDetail: () => vi.fn(),
}))
vi.mock("@/components/selectors/ProductSelector", () => ({ ProductSelector: ({ label, onSelect }: { label?: string; onSelect?: (p: unknown) => void }) =>
        label === "Producto a fabricar" ? <input aria-label="elegir producto" onClick={() => onSelect?.({ id: 9, name: "Agenda", has_variants: true })} /> : null,
}))
vi.mock("@/components/selectors/AdvancedContactSelector", () => ({ AdvancedContactSelector: () => null }))
vi.mock("@/components/selectors/UoMSelector", () => ({ UoMSelector: () => null }))

const bom = { id: 5, name: "LdM base", active: true, product: 1, product_name: "Cuaderno", yield_quantity: 1, yield_uom: 1, lines: [], service_lines: [] } as unknown as BOM
const setup = (props: Partial<React.ComponentProps<typeof BOMDrawer>> = {}) =>
    render(<QueryClientProvider client={new QueryClient()}><BOMDrawer open onOpenChange={vi.fn()} onSuccess={vi.fn()} bomToEdit={bom} {...props} /></QueryClientProvider>)

describe("BOMDrawer sobre EntityDrawer master (ADR-0170)", () => {
    beforeEach(() => { m.can.mockReset(); m.can.mockReturnValue(true); m.loadingVariants = false })

    it("creación: pie «Crear LdM» y costos", async () => {
        setup({ bomToEdit: undefined })
        expect(await screen.findByRole("button", { name: /Crear LdM/ })).toBeInTheDocument()
        expect(screen.getByText(/Costo total/)).toBeInTheDocument()
    })

    it("con registro: «Guardar Cambios» y salida PDF en el ⋮", async () => {
        setup()
        expect(await screen.findByRole("button", { name: "Guardar Cambios" })).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Acciones" })).toBeInTheDocument()
    })

    it("consulta el permiso real de la LdM", async () => {
        setup()
        await screen.findByRole("button", { name: "Guardar Cambios" })
        expect(m.can).toHaveBeenCalledWith("production.change_billofmaterials")
    })

    it("sin permiso: aviso, sin pie de guardado", async () => {
        m.can.mockReturnValue(false)
        setup()
        expect(await screen.findByText(/No tienes permiso para editar/)).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: "Guardar Cambios" })).toBeNull()
    })

    it("elegir un producto con variantes no tapa ni vuelve a montar el formulario", async () => {
        m.loadingVariants = true
        setup({ bomToEdit: undefined })
        const name = await screen.findByPlaceholderText("Ej: Versión Estándar 2024")
        fireEvent.click(screen.getByLabelText("elegir producto"))
        expect(await screen.findByText("Variante (opcional)")).toBeInTheDocument()
        expect(screen.getByPlaceholderText("Ej: Versión Estándar 2024")).toBe(name)
        expect(document.querySelector("[data-skeleton-shell]")).toBeNull()
    })
})
