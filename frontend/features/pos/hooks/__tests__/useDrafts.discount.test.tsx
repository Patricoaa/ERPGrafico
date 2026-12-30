import { describe, it, expect, vi, beforeEach } from "vitest"
import { act, renderHook } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { useState, type ReactNode } from "react"
import { POSProvider, usePOS } from "../../contexts/POSProvider"
import { useDrafts } from "../useDrafts"
import type { CartItem, POSSession } from "../../types"

const { createDraft, getDraft } = vi.hoisted(() => ({ createDraft: vi.fn(), getDraft: vi.fn() }))

vi.mock("../../operator", () => ({
    useOperatorGate: () => ({ ensureOperator: () => Promise.resolve(true), bindTarget: vi.fn(), release: () => Promise.resolve() }),
}))
vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ rate: 19, multiplier: 1.19 }) }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock("../../api/posApi", () => ({
    posApi: {
        createDraft, getDraft,
        getDefaultCustomer: () => Promise.resolve(null),
        getDrafts: () => Promise.resolve([]),
        getProduct: () => Promise.resolve({ id: 7, name: "Lápiz" }),
    },
}))

function Wrapper({ children }: { children: ReactNode }) {
    const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }))
    return <QueryClientProvider client={client}><POSProvider>{children}</POSProvider></QueryClientProvider>
}

const line = {
    id: 7, cartItemId: "c1", qty: 2, uom: 1, unit_price_net: 840, unit_price_gross: 1000, total_net: 1513, total_gross: 1800,
    discount_percentage: 10, discount_amount: 200,
} as CartItem
const stored = { product_id: 7, quantity: 2, uom_id: 1, unit_price_net: 840, unit_price_gross: 1000 }

const setup = async () => {
    const hook = renderHook(() => ({ drafts: useDrafts(), pos: usePOS() }), { wrapper: Wrapper })
    await act(async () => { hook.result.current.pos.setCurrentSession({ id: 5 } as POSSession); await Promise.resolve() })
    return hook
}

describe("useDrafts · descuentos", () => {
    beforeEach(() => {
        createDraft.mockReset().mockResolvedValue({ id: 42 })
        getDraft.mockReset()
    })

    it("guarda el descuento global y el de cada línea", async () => {
        const { result } = await setup()
        act(() => { result.current.pos.setItems([line, { ...line, cartItemId: "c2", discount_percentage: 0, discount_amount: 0 }]); result.current.pos.setTotalDiscountAmount(500) })
        await act(async () => { await result.current.drafts.saveDraft(undefined, true) })
        const payload = createDraft.mock.calls[0][0] as { total_discount_amount: number; items: Record<string, unknown>[] }
        expect(payload.total_discount_amount).toBe(500)
        expect(payload.items[0]).toMatchObject({ discount_percentage: 10, discount_amount: 200 })
        expect(payload.items[1]).not.toHaveProperty("discount_amount")
    })

    it("al cargar un borrador recupera sus descuentos", async () => {
        getDraft.mockResolvedValue({
            id: 9, name: "B", wizard_state: null, customer: null, total_discount_amount: "300.00",
            items: [{ ...stored, discount_percentage: 10, discount_amount: 200 }],
        })
        const { result } = await setup()
        await act(async () => { await result.current.drafts.loadDraft(9) })
        expect(result.current.pos.items[0]).toMatchObject({ discount_percentage: 10, discount_amount: 200, total_gross: 1800 })
        expect(result.current.pos.totals.total_gross).toBe(1500)
    })

    it("un borrador sin descuento no hereda el del carrito anterior", async () => {
        getDraft.mockResolvedValue({ id: 9, name: "B", wizard_state: null, customer: null, items: [stored] })
        const { result } = await setup()
        act(() => { result.current.pos.setTotalDiscountAmount(500) })
        await act(async () => { await result.current.drafts.loadDraft(9) })
        expect(result.current.pos.totalDiscountAmount).toBe(0)
        expect(result.current.pos.totals.total_gross).toBe(2000)
    })
})

describe("useDrafts · estado del guardado", () => {
    beforeEach(() => { createDraft.mockReset().mockRejectedValue(new Error("sin red")); getDraft.mockReset() })

    it("si falla queda en error hasta que se guarde, y otro borrador empieza limpio", async () => {
        const { result } = await setup()
        const save = () => act(async () => { await result.current.drafts.saveDraft(undefined, true) })
        act(() => { result.current.pos.setItems([line]) })
        expect(result.current.drafts.saveState.status).toBe("idle")
        await save()
        expect(result.current.drafts.saveState.status).toBe("error")
        createDraft.mockResolvedValue({ id: 42 })
        await save()
        expect(result.current.drafts.saveState).toMatchObject({ status: "saved", savedAt: expect.any(Number) as number })

        getDraft.mockResolvedValue({ id: 9, name: "B", wizard_state: null, customer: null, items: [stored] })
        await act(async () => { await result.current.drafts.loadDraft(9) })
        expect(result.current.drafts.saveState.status).toBe("idle")
    })
})
