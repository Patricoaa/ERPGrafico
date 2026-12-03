import type { ReactNode } from "react"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NuqsTestingAdapter } from "nuqs/adapters/testing"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { InventoryCountDetailDrawer } from "../InventoryCountDetailDrawer"

const m = vi.hoisted(() => ({
    count: { current: null as Record<string, unknown> | null },
    saveLines: vi.fn(async () => ({})),
    applyCount: vi.fn(async () => ({ document_id: 77 })),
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
            {sections.map((s, i) => <section key={i}>{s.content}</section>)}
            {footer}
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
    useInventoryCountMutations: () => ({ saveLines: m.saveLines, applyCount: m.applyCount, isSaving: false, isApplying: false }),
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
    beforeEach(() => { m.saveLines.mockClear(); m.applyCount.mockClear() })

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

    it("«Igual a Stock Teórico» llena todas las líneas y aplicar pide confirmación y guarda antes de aplicar", async () => {
        m.count.current = makeCount("IN_PROGRESS")
        setup()
        fireEvent.click(screen.getByRole("button", { name: /Igual a Stock Teórico/ }))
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
})
