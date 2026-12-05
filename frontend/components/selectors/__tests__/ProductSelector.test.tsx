import { render, screen, fireEvent, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { vi, describe, it, expect, beforeEach } from "vitest"
import React from "react"

import { ProductSelector } from "../ProductSelector"
import type { Product } from "@/types/entities"

const { getMock } = vi.hoisted(() => ({ getMock: vi.fn() }))

vi.mock("@/lib/api", () => ({
    default: {
        get: getMock,
    },
}))

const storable: Product = {
    id: 1,
    code: "S1",
    name: "Materia Prima",
    product_type: "STORABLE",
    price_mode: "FIXED",
    list_price_gross: 119,
}
const manufacturable: Product = {
    id: 2,
    code: "M1",
    name: "Producto Fabricado",
    product_type: "MANUFACTURABLE",
    price_mode: "OPEN",
    list_price_gross: null,
}
const service: Product = {
    id: 3,
    code: "SV1",
    name: "Servicio Externo",
    product_type: "SERVICE",
    price_mode: "FIXED",
    list_price_gross: 357,
}

const queryClient = () =>
    new QueryClient({ defaultOptions: { queries: { retry: false } } })

const renderSelector = (props: React.ComponentProps<typeof ProductSelector>) =>
    render(
        <QueryClientProvider client={queryClient()}>
            <ProductSelector {...props} />
        </QueryClientProvider>
    )

const listUrl = () => {
    const url = getMock.mock.calls.find((call) => String(call[0]).includes("/inventory/products/?"))
    return url ? (url[0] as string) : ""
}

const queryOf = (url: string) => new URLSearchParams(url.split("?")[1])

const simulateBackendFilter = (results: Product[], url: string): Product[] => {
    const q = queryOf(url)
    const exact = q.get("product_type")
    const inList = q.get("product_type__in")?.split(",") ?? []
    if (exact) return results.filter((p) => p.product_type === exact)
    if (inList.length > 0) return results.filter((p) => inList.includes(p.product_type))
    return results
}

const openSelector = async (results: Product[], expectedText?: string) => {
    getMock.mockImplementation((url: string) =>
        Promise.resolve({ data: { results: simulateBackendFilter(results, url) } })
    )
    fireEvent.click(screen.getByRole("combobox"))
    if (expectedText) {
        await waitFor(() => {
            expect(screen.getByText(expectedText)).toBeInTheDocument()
        })
    }
}

beforeEach(() => {
    getMock.mockReset()
})

describe("ProductSelector productTypes query mapping", () => {
    it("sends a single product_type param for a single type", async () => {
        renderSelector({ onChange: vi.fn(), productTypes: ["MANUFACTURABLE"] })
        await openSelector([manufacturable])
        const q = queryOf(listUrl())
        expect(q.get("product_type")).toBe("MANUFACTURABLE")
        expect(q.get("product_type__in")).toBeNull()
        expect(q.get("parent_template__isnull")).toBe("true")
    })

    it("sends product_type__in (comma encoded) for multiple types", async () => {
        renderSelector({ onChange: vi.fn(), productTypes: ["STORABLE", "MANUFACTURABLE"] })
        await openSelector([storable, manufacturable])
        const url = listUrl()
        expect(url).toContain("%2C")
        expect(queryOf(url).get("product_type__in")).toBe("STORABLE,MANUFACTURABLE")
    })

    it("sends can_be_purchased=true when enabled", async () => {
        renderSelector({ onChange: vi.fn(), canBePurchased: true })
        await openSelector([service])
        expect(queryOf(listUrl()).get("can_be_purchased")).toBe("true")
    })

    it("sends can_be_sold=true when enabled", async () => {
        renderSelector({ onChange: vi.fn(), canBeSold: true })
        await openSelector([storable])
        expect(queryOf(listUrl()).get("can_be_sold")).toBe("true")
    })
})

describe("ProductSelector client-side behavior", () => {
    it("applies customFilter to the fetched set", async () => {
        renderSelector({
            onChange: vi.fn(),
            customFilter: (p) => p.product_type === "STORABLE",
        })
        await openSelector([storable, manufacturable, service], "Materia Prima")
        expect(screen.queryByText("Producto Fabricado")).not.toBeInTheDocument()
        expect(screen.queryByText("Servicio Externo")).not.toBeInTheDocument()
    })

    it("shows EmptyState when there are no results", async () => {
        renderSelector({ onChange: vi.fn() })
        await openSelector([], "No se encontraron productos")
    })
})

describe("ProductSelector popover presentation", () => {
    it("does not render the product code", async () => {
        renderSelector({ onChange: vi.fn() })
        await openSelector([storable], "Materia Prima")
        expect(screen.queryByText("S1")).not.toBeInTheDocument()
    })

    it("shows net cost in purchase context and sale price incl. IVA in sale context", async () => {
        const withCost: Product = { ...storable, cost_price: 40 }

        const purchase = renderSelector({ onChange: vi.fn(), context: "purchase" })
        await openSelector([withCost], "Materia Prima")
        expect(screen.getByText("costo neto")).toBeInTheDocument()
        purchase.unmount()

        renderSelector({ onChange: vi.fn(), context: "sale" })
        await openSelector([withCost], "Materia Prima")
        expect(screen.getByText("IVA inc.")).toBeInTheDocument()
    })

    it("fixed shows list_price_gross IVA inc. and OPEN shows Precio abierto", async () => {
        renderSelector({ onChange: vi.fn(), context: "sale" })
        await openSelector([storable, manufacturable], "Materia Prima")
        expect(screen.getByText(/\$119/)).toBeInTheDocument()
        expect(screen.getByText("Precio abierto")).toBeInTheDocument()
    })

    it("hides the create button by default", async () => {
        renderSelector({ onChange: vi.fn() })
        await openSelector([storable], "Materia Prima")
        expect(screen.queryByRole("button", { name: "Nuevo producto" })).not.toBeInTheDocument()
    })

    it("renders the create button when creatable", async () => {
        renderSelector({ onChange: vi.fn(), creatable: true })
        await openSelector([storable], "Materia Prima")
        expect(screen.getByRole("button", { name: "Nuevo producto" })).toBeInTheDocument()
    })
})

describe("ProductSelector BOM material regression", () => {
    it("requests ONLY STORABLE for BOM materials and renders only that set", async () => {
        renderSelector({ onChange: vi.fn(), productTypes: ["STORABLE"] })
        await openSelector([storable, manufacturable, service], "Materia Prima")
        const q = queryOf(listUrl())
        expect(q.get("product_type")).toBe("STORABLE")
        expect(q.get("product_type__in")).toBeNull()
        expect(screen.queryByText("Producto Fabricado")).not.toBeInTheDocument()
        expect(screen.queryByText("Servicio Externo")).not.toBeInTheDocument()
    })

    it("renders a MANUFACTURABLE value outside the filter set in the trigger (edit mode)", async () => {
        getMock.mockImplementation((url: string) => {
            if (url.includes("/inventory/products/2/")) {
                return Promise.resolve({ data: manufacturable })
            }
            return Promise.resolve({ data: { results: [storable] } })
        })
        renderSelector({ onChange: vi.fn(), value: manufacturable.id, productTypes: ["STORABLE"] })
        await waitFor(() => {
            expect(screen.getByText("Producto Fabricado")).toBeInTheDocument()
        })
        fireEvent.click(screen.getByRole("combobox"))
        await waitFor(() => {
            expect(screen.getByText("Materia Prima")).toBeInTheDocument()
        })
        expect(screen.queryByText("Producto Fabricado")).toBeInTheDocument()
        expect(screen.queryByText("Servicio Externo")).not.toBeInTheDocument()
    })
})

describe("ProductSelector simple-only predicate (partners)", () => {
    const simpleManufacturable: Product = {
        ...manufacturable,
        requires_advanced_manufacturing: false,
        mfg_auto_finalize: false,
    }
    const advancedManufacturable: Product = {
        ...manufacturable,
        name: "Fab Avanzada",
        id: 4,
        requires_advanced_manufacturing: true,
    }
    const expressManufacturable: Product = {
        ...manufacturable,
        name: "Fab Express",
        id: 5,
        mfg_auto_finalize: true,
    }

    it("excludes advanced and express manufacturables via customFilter", async () => {
        const simpleOnly = (p: Product) =>
            !(
                p.product_type === "MANUFACTURABLE" &&
                (p.requires_advanced_manufacturing || p.mfg_auto_finalize)
            )
        renderSelector({
            onChange: vi.fn(),
            productTypes: ["STORABLE", "MANUFACTURABLE"],
            customFilter: simpleOnly,
        })
        await openSelector(
            [storable, simpleManufacturable, advancedManufacturable, expressManufacturable],
            "Materia Prima"
        )
        expect(screen.getByText("Producto Fabricado")).toBeInTheDocument()
        expect(screen.queryByText("Fab Avanzada")).not.toBeInTheDocument()
        expect(screen.queryByText("Fab Express")).not.toBeInTheDocument()
    })
})

describe("ProductSelector: alta sobre una lista ya elegida", () => {
    beforeEach(() => {
        getMock.mockReset()
    })

    it("pide al servidor las 200 filas que declara, no la página por defecto", async () => {
        renderSelector({ onChange: vi.fn() })
        await openSelector([storable], "Materia Prima")
        expect(queryOf(listUrl()).get("page_size")).toBe("200")
    })

    it("el diálogo de variantes no ofrece las excluidas", async () => {
        const template: Product = {
            ...storable,
            id: 10,
            name: "Papel",
            has_variants: true,
            variants: [
                { id: 11, name: "Papel A4", variant_display_name: "Papel A4" },
                { id: 12, name: "Papel A3", variant_display_name: "Papel A3" },
            ] as Product["variants"],
        }
        getMock.mockResolvedValue({ data: { results: [template] } })
        renderSelector({ value: null, onChange: vi.fn(), excludeIds: [11] })
        fireEvent.click(screen.getByRole("combobox"))
        fireEvent.click(await screen.findByText("Papel"))

        expect(await screen.findByText("Papel A3")).toBeInTheDocument()
        expect(screen.queryByText("Papel A4")).toBeNull()
    })
})
