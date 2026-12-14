import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Subscription } from "../../hooks/useSubscriptions"
import { SubscriptionDrawer } from "../SubscriptionDrawer"
import { subscriptionSchema, type SubscriptionFormValues } from "../subscriptionDrawerSchema"

const m = vi.hoisted(() => ({ relationsCalls: [] as unknown[][], can: vi.fn<(permission: string) => boolean>(() => true) }))

vi.mock("@/features/documents", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/documents")>(),
    DocumentRelationsTab: ({ label, id }: { label: string; id: number }) => <div data-testid="relations-tab">{label}#{id}</div>,
    useDocumentRelations: (...args: unknown[]) => (m.relationsCalls.push(args), { data: { relations: [1, 2] } }),
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: m.can }) }))
vi.mock("@/features/comments", () => ({ EntitySidebar: () => null, auditTypeForLabel: () => "subscription" }))
vi.mock("@/components/providers", () => ({ useGlobalModals: () => ({ openEntity: vi.fn() }) }))
vi.mock("../../hooks/useSubscriptions", () => ({ useSubscriptionMutations: () => ({ saveSubscription: vi.fn(), isSaving: false }) }))
vi.mock("@/components/selectors/ProductSelector", () => ({ ProductSelector: ({ label }: { label: string }) => <div>{label}</div> }))
vi.mock("@/components/selectors/AdvancedContactSelector", () => ({ AdvancedContactSelector: ({ label }: { label: string }) => <div>{label}</div> }))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ dateString: "2026-12-13" }) }))
vi.mock("@/components/shared", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/components/shared")>(),
    PeriodValidationDateInput: () => null,
}))

const record: Subscription = {
    id: 7, direction: "PURCHASE", product: 3, product_name: "Arriendo bodega", product_code: "SRV-3",
    supplier: 4, supplier_id: 4, supplier_name: "Arrendador", start_date: "2026-01-01", end_date: null,
    next_period_date: "2027-01-01", amount: "100000.00", is_variable_amount: false, currency: "CLP",
    next_order_date: null,
    status: "ACTIVE", status_display: "Activa", recurrence_period: "MONTHLY", recurrence_display: "Mensual",
    payment_day_type: null, payment_day: null, payment_interval_days: null, renewal_notice_days: 30,
    default_invoice_type: "FACTURA", notes: "Bodega 2",
}

beforeEach(() => { m.relationsCalls = []; m.can.mockReset(); m.can.mockReturnValue(true) })

describe("SubscriptionDrawer (ADR-0215)", () => {
    it("alta: formulario sin pestañas", () => {
        render(<SubscriptionDrawer open onOpenChange={vi.fn()} subscription={null} />)
        expect(screen.getByText("Servicio")).toBeInTheDocument()
        expect(screen.queryByRole("tab", { name: /Relaciones/ })).not.toBeInTheDocument()
    })

    it("contrato abierto: pestañas Suscripción y Relaciones con sus OC", () => {
        render(<SubscriptionDrawer open onOpenChange={vi.fn()} subscription={record} />)
        expect(screen.getByRole("tab", { name: /Suscripción/ })).toBeInTheDocument()
        expect(screen.getByRole("tab", { name: /Relaciones/ })).toHaveTextContent("2")
        expect(m.relationsCalls).toContainEqual(["inventory.subscription", 7, { window: "recent" }])
        expect(screen.getByDisplayValue("Bodega 2")).toBeEnabled()
    })

    it("contrato cancelado: solo lectura", () => {
        render(<SubscriptionDrawer open onOpenChange={vi.fn()} subscription={{ ...record, status: "CANCELLED" }} />)
        expect(screen.getByDisplayValue("Bodega 2")).toBeDisabled()
    })
})

describe("subscriptionSchema", () => {
    const valid: SubscriptionFormValues = {
        product: "3", supplier: "4", start_date: "2026-01-01", end_date: null, amount: 100000,
        is_variable_amount: false, recurrence_period: "MONTHLY", payment_day_type: null, payment_day: null,
        payment_interval_days: null, renewal_notice_days: 30, default_invoice_type: "FACTURA", notes: "",
    }
    const issues = (v: Partial<SubscriptionFormValues>) =>
        subscriptionSchema.safeParse({ ...valid, ...v }).error?.issues.map((i) => i.path.join(".")) ?? []

    it("acepta un contrato completo", () => expect(issues({})).toEqual([]))
    it("monto fijo en cero no; variable sí", () => {
        expect(issues({ amount: 0 })).toEqual(["amount"])
        expect(issues({ amount: 0, is_variable_amount: true })).toEqual([])
    })
    it("día fijo exige el día; intervalo exige los días", () => {
        expect(issues({ payment_day_type: "FIXED_DAY" })).toEqual(["payment_day"])
        expect(issues({ payment_day_type: "INTERVAL" })).toEqual(["payment_interval_days"])
    })
    it("el término no antecede al inicio", () => expect(issues({ end_date: "2025-12-31" })).toEqual(["end_date"]))
})
