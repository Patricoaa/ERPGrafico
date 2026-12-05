import type { ReactNode } from "react"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NuqsTestingAdapter } from "nuqs/adapters/testing"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { InventoryCountDetailDrawer } from "../InventoryCountDetailDrawer"

const m = vi.hoisted(() => ({
    count: { current: null as Record<string, unknown> | null },
    saveLines: vi.fn(async () => ({})),
    applyCount: vi.fn(async () => ({ document_id: 77 })),
    addLine: vi.fn(async () => ({})),
    addStorables: vi.fn(async () => ({ total_products: 5 })),
    removeLine: vi.fn(async () => ({})),
    customDisabled: { current: undefined as undefined | ((p: unknown) => boolean) },
}))

vi.mock("@/components/selectors", () => ({
    ProductSelector: ({ onChange, excludeIds, customDisabled }: {
        onChange: (v: string | null) => void
        excludeIds?: number[]
        customDisabled?: (p: unknown) => boolean
    }) => {
        m.customDisabled.current = customDisabled
        return <button type="button" data-excluded={excludeIds?.join(",")} onClick={() => onChange("9")}>Agregar producto</button>
    },
}))

vi.mock("@/features/documents", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/documents")>(),
    // Stub of the sheet: the drawer's own composition (context, sections, footer) is what is under test.
    DocumentSheet: ({ title, context, sections, footer }: {
        title?: string
        context: { label: string; value: ReactNode }[]
        sections: { title?: string; content: ReactNode }[]
        footer?: ReactNode
    }) => (
        <div>
            <h1>{title}</h1>
            {context.map((c) => <p key={c.label}>{c.label}: {c.value}</p>)}
            {sections.map((s, i) => <section key={i}>{s.title && <h3>{s.title}</h3>}{s.content}</section>)}
            <footer>{footer}</footer>
        </div>
    ),
}))
vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    usePathname: () => "/",
    useSearchParams: () => new URLSearchParams(),
}))
vi.mock("../../hooks/useInventoryCounts", () => ({
    useInventoryCount: () => ({ data: m.count.current, isLoading: false, isError: false }),
    useInventoryCountMutations: () => ({
        saveLines: m.saveLines, applyCount: m.applyCount, addLine: m.addLine, addStorables: m.addStorables,
        removeLine: m.removeLine, isSaving: false, isApplying: false, isEditingLines: false,
    }),
}))

const line = (id: number, name: string, theoretical: number, counted: number | null) => ({
    id, product: id, product_name: name, product_code: `P${id}`, theoretical_qty: theoretical,
    counted_qty: counted, unit_cost: 0, uom_name: "Un", difference: null, has_difference: false,
})
const makeCount = (status: string) => ({
    id: 5, warehouse: 1, warehouse_name: "Principal", status, status_display: status, notes: "",
    created_by: 1, created_by_name: "Ana", applied_at: null, document_id: null,
    total_products: 2, counted_products: 1, products_with_difference: 0,
    lines: [line(1, "Papel", 10, 8), line(2, "Tinta", 4, null)],
})
const setup = () => render(<NuqsTestingAdapter><InventoryCountDetailDrawer countId={5} open onOpenChange={vi.fn()} onApplied={vi.fn()} /></NuqsTestingAdapter>)

describe("InventoryCountDetailDrawer sobre EditableCollection y DocumentSheet (ADR-0170)", () => {
    beforeEach(() => { vi.clearAllMocks() })

    it("en progreso: cada línea tiene su «Stock real» editable y la sin contar parte en el teórico", () => {
        m.count.current = makeCount("IN_PROGRESS")
        setup()
        expect(screen.getByRole("heading", { name: "Conteo #5" })).toBeInTheDocument()
        expect(screen.getByLabelText("Stock real — Papel")).toHaveValue(8)
        expect(screen.getByLabelText("Stock real — Tinta")).toHaveValue(4)
        expect(screen.getByRole("button", { name: /Aplicar Conteo/ })).toBeInTheDocument()
    })

    it("solo guarda las líneas que se tocaron", async () => {
        m.count.current = makeCount("IN_PROGRESS")
        setup()
        fireEvent.change(screen.getByLabelText("Stock real — Papel"), { target: { value: "9" } })
        fireEvent.click(await screen.findByRole("button", { name: /Guardar \(1\)/ }))
        await waitFor(() => expect(m.saveLines).toHaveBeenCalledWith({ id: 5, lines: [{ line_id: 1, counted_qty: 9 }] }))
    })

    it("«Igualar a stock teórico» llena todas las líneas y aplicar pide confirmación y guarda antes de aplicar", async () => {
        m.count.current = makeCount("IN_PROGRESS")
        setup()
        fireEvent.click(screen.getByRole("button", { name: /Igualar a stock teórico/ }))
        fireEvent.click(await screen.findByRole("button", { name: /Aplicar Conteo/ }))
        expect(m.applyCount).not.toHaveBeenCalled()
        fireEvent.click(await screen.findByRole("button", { name: "Aplicar conteo" }))
        await waitFor(() => expect(m.applyCount).toHaveBeenCalledWith(5))
        expect(m.saveLines).toHaveBeenCalledWith({
            id: 5,
            lines: [{ line_id: 1, counted_qty: 10 }, { line_id: 2, counted_qty: 4 }],
        })
    })

    it("un conteo aplicado es de solo lectura y sin pie", () => {
        m.count.current = makeCount("APPLIED")
        setup()
        expect(screen.getByLabelText("Stock real — Papel")).toBeDisabled()
        expect(screen.queryByRole("button", { name: /Aplicar Conteo/ })).toBeNull()
    })

    it("«Igualar a stock teórico» está junto al buscador y la sección no lleva encabezado", () => {
        m.count.current = makeCount("IN_PROGRESS")
        setup()
        const button = screen.getByRole("button", { name: /Igualar a stock teórico/ })
        expect(button.closest("footer")).toBeNull()
        expect(screen.queryByRole("heading", { name: "Líneas de conteo" })).toBeNull()
    })

    it("quitar una línea la elimina en el servidor y descarta su cantidad sin guardar", async () => {
        m.count.current = makeCount("IN_PROGRESS")
        setup()
        fireEvent.change(screen.getByLabelText("Stock real — Papel"), { target: { value: "9" } })
        fireEvent.change(screen.getByLabelText("Stock real — Tinta"), { target: { value: "3" } })
        fireEvent.click(screen.getByRole("button", { name: "Quitar línea — Papel" }))
        await waitFor(() => expect(m.removeLine).toHaveBeenCalledWith({ id: 5, lineId: 1 }))
        expect(await screen.findByRole("button", { name: /Guardar \(1\)/ })).toBeInTheDocument()
    })

    it("agrega el producto elegido, excluyendo los que ya están, y añade todos los almacenables", async () => {
        m.count.current = makeCount("IN_PROGRESS")
        setup()
        const selector = screen.getByRole("button", { name: "Agregar producto" })
        expect(selector).toHaveAttribute("data-excluded", "1,2")
        fireEvent.click(selector)
        await waitFor(() => expect(m.addLine).toHaveBeenCalledWith({ id: 5, productId: 9 }))
        fireEvent.click(screen.getByRole("button", { name: /Añadir todos los almacenables/ }))
        await waitFor(() => expect(m.addStorables).toHaveBeenCalledWith(5))
    })

    it("sin líneas no se puede aplicar", () => {
        m.count.current = { ...makeCount("IN_PROGRESS"), lines: [], total_products: 0 }
        setup()
        expect(screen.getByRole("button", { name: /Aplicar Conteo/ })).toBeDisabled()
        expect(screen.getByText("Agrega los productos que vas a contar.")).toBeInTheDocument()
    })

    it("un conteo aplicado no permite agregar ni quitar", () => {
        m.count.current = makeCount("APPLIED")
        setup()
        expect(screen.queryByRole("button", { name: /Quitar línea/ })).toBeNull()
        expect(screen.queryByRole("button", { name: "Agregar producto" })).toBeNull()
        expect(screen.queryByRole("button", { name: /Añadir todos/ })).toBeNull()
    })

    const withNegative = () => ({ ...makeCount("IN_PROGRESS"), lines: [line(1, "Papel", 10, 8), line(2, "Tinta", -5, null)] })

    it("un stock teórico negativo no bloquea el conteo ni se guarda si no se tocó", async () => {
        m.count.current = withNegative()
        setup()
        expect(screen.getByLabelText("Stock real — Tinta")).toHaveValue(0)
        fireEvent.change(screen.getByLabelText("Stock real — Papel"), { target: { value: "9" } })
        fireEvent.click(await screen.findByRole("button", { name: /Guardar \(1\)/ }))
        await waitFor(() => expect(m.saveLines).toHaveBeenCalledWith({ id: 5, lines: [{ line_id: 1, counted_qty: 9 }] }))
    })

    it("«Igualar a stock teórico» deja sin contar las líneas con stock negativo", async () => {
        m.count.current = withNegative()
        setup()
        fireEvent.click(screen.getByRole("button", { name: /Igualar a stock teórico/ }))
        fireEvent.click(await screen.findByRole("button", { name: /Guardar \(1\)/ }))
        await waitFor(() => expect(m.saveLines).toHaveBeenCalledWith({ id: 5, lines: [{ line_id: 1, counted_qty: 10 }] }))
    })

    it("el selector no deja elegir una plantilla sin variantes por agregar", () => {
        m.count.current = makeCount("IN_PROGRESS")
        setup()
        const disabled = m.customDisabled.current!
        expect(disabled({ id: 20, has_variants: true, variants: [] })).toBe(true)
        expect(disabled({ id: 21, has_variants: true, variants: [{ id: 1 }, { id: 2 }] })).toBe(true)
        expect(disabled({ id: 22, has_variants: true, variants: [{ id: 1 }, { id: 30 }] })).toBe(false)
        expect(disabled({ id: 23, has_variants: false })).toBe(false)
    })
})
