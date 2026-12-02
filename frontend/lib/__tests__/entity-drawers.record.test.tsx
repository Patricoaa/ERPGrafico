import { render, screen } from "@testing-library/react"
import { vi, describe, it, expect, beforeEach } from "vitest"
import { ENTITY_DRAWERS } from "../entity-drawers"

const m = vi.hoisted(() => ({ record: null as unknown, isError: false, isPlaceholderData: false, calls: [] as Array<unknown[]> }))

vi.mock("next/dynamic", () => ({
    // Cada drawer perezoso se sustituye por un stub que expone las props que importan.
    default: () => function DrawerStub(props: Record<string, unknown>) {
        const record = props.employee ?? props.initialData ?? props.account ?? props.absence ?? props.movement ?? props.provider ?? props.device ?? props.bank ?? props.method ?? props.concept ?? props.contact ?? props.account ?? props.terminal ?? props.employee ?? props.initialData
        return <div data-testid="drawer">{JSON.stringify({ record, mode: props.mode ?? null, ...(props.id !== undefined ? { id: props.id } : {}), ...(props.recordPending !== undefined ? { recordPending: props.recordPending } : {}) })}</div>
    },
}))
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }))
vi.mock("@/hooks/useRecordById", () => ({
    useRecordById: (endpoint: string, id: number | null, opts?: { placeholderData?: unknown }) => {
        m.calls.push(opts ? [endpoint, id, opts] : [endpoint, id])
        const record = m.record ?? opts?.placeholderData ?? null
        return { record, isLoading: !record && !m.isError, isError: m.isError, isPlaceholderData: !m.record && !!opts?.placeholderData }
    },
}))
vi.mock("@/components/shared", () => ({ SkeletonShell: ({ ariaLabel }: { ariaLabel: string }) => <div aria-label={ariaLabel} /> }))

const drawer = (label: string, props: { id: number; data?: unknown }) =>
    ENTITY_DRAWERS[label]({ id: props.id, data: props.data, open: true, onOpenChange: vi.fn() })

describe("ENTITY_DRAWERS por registro (ADR-0152)", () => {
    beforeEach(() => { m.record = null; m.isError = false; m.isPlaceholderData = false; m.calls = [] })

    it.each([
        ["inventory.warehouse", "/inventory/warehouses"],
        ["inventory.uom", "/inventory/uoms"],
        ["inventory.category", "/inventory/categories"],
        ["inventory.attribute", "/inventory/attributes"],
        ["inventory.uomcategory", "/inventory/uom-categories"],
        ["settings.group", "/core/groups"],
        ["hr.payrollconcept", "/hr/concepts"],
        ["treasury.terminalprovider", "/treasury/terminal-providers"],
        ["treasury.terminaldevice", "/treasury/terminal-devices"],
        ["hr.absence", "/hr/absences"],
        ["contacts.contact", "/contacts"],
        ["accounting.account", "/accounting/accounts"],
        ["hr.employee", "/hr/employees"],
        ["core.user", "/core/users"],
        ["treasury.treasuryaccount", "/treasury/accounts"],
        ["treasury.terminal", "/treasury/pos-terminals"],
        ["treasury.posterminal", "/treasury/pos-terminals"],
    ])("%s (ADR-0170): siempre pide el detalle, con la fila como placeholder", (label, endpoint) => {
        const row = { id: 5, name: "Central" }
        const { rerender } = render(<>{drawer(label, { id: 5, data: row })}</>)
        expect(m.calls[0]).toEqual([endpoint, 5, { placeholderData: row }])
        expect(JSON.parse(screen.getByTestId("drawer").textContent ?? "{}")).toMatchObject({ record: row, recordPending: true })

        m.record = { ...row, edit_lock: { locked: false } }
        rerender(<>{drawer(label, { id: 5, data: row })}</>)
        expect(JSON.parse(screen.getByTestId("drawer").textContent ?? "{}")).toMatchObject({ recordPending: false })
    })

    it.each([
        ["hr.employeemovement", "/hr/employee-movements"],
        ["treasury.bank", "/treasury/banks"],
        ["treasury.paymentmethod", "/treasury/payment-methods"],
    ])("%s: con la fila no consulta y abre en edición", (label, _endpoint) => {
        render(<>{drawer(label, { id: 3, data: { id: 3, name: "x" } })}</>)
        expect(m.calls).toEqual([[_endpoint, null]])
        expect(screen.getByTestId("drawer").textContent).toBe(JSON.stringify({ record: { id: 3, name: "x" }, mode: null }))
    })

    it("una regla de precio abre el producto al que pertenece (ADR-0164: no hay vista de reglas)", () => {
        m.record = { id: 7, name: "Mayorista", product: 42 }
        render(<>{drawer("inventory.pricingrule", { id: 7 })}</>)
        expect(m.calls[0]).toEqual(["/inventory/pricing-rules", 7])
        expect(JSON.parse(screen.getByTestId("drawer").textContent ?? "{}")).toMatchObject({ id: 42 })
    })

    it("un producto con la fila del listado igual se carga por id: la fila no trae pricing ni LdM", () => {
        render(<>{drawer("inventory.product", { id: 38, data: { id: 38, name: "Fila", price_mode: "OPEN" } })}</>)
        expect(JSON.parse(screen.getByTestId("drawer").textContent ?? "{}")).toEqual({ mode: null, id: 38 })
    })

    it("solo con id carga el registro por su endpoint y muestra el esqueleto mientras tanto", () => {
        const { rerender } = render(<>{drawer("hr.employee", { id: 8 })}</>)
        expect(m.calls[0].slice(0, 2)).toEqual(["/hr/employees", 8])
        expect(screen.queryByTestId("drawer")).toBeNull()
        expect(screen.getByLabelText("Cargando empleado")).toBeInTheDocument()

        m.record = { id: 8, name: "Eva" }
        rerender(<>{drawer("hr.employee", { id: 8 })}</>)
        expect(screen.getByTestId("drawer").textContent).toContain("Eva")
    })

    it("si la carga falla no monta el formulario (nunca cae en creación)", () => {
        m.isError = true
        const { container } = render(<>{drawer("inventory.warehouse", { id: 5 })}</>)
        expect(container).toBeEmptyDOMElement()
    })
})
