import { describe, it, expect, vi, beforeEach } from "vitest"
import { act, renderHook } from "@testing-library/react"
import { useCart } from "../useCart"
import type { CartItem, Product } from "../../types"

const addItem = vi.fn()
const updateItem = vi.fn()
const getEffectiveSalePrice = vi.fn()
const showApiError = vi.fn()
const state: { items: CartItem[] } = { items: [] }

vi.mock("../../contexts/POSProvider", () => ({
    usePOS: () => ({
        items: state.items,
        addItem,
        updateItem,
        removeItem: vi.fn(),
        clearCart: vi.fn(),
        totals: {},
        products: [],
        uoms: [{ id: 1, name: "Unidad" }],
        bomCache: {},
        componentCache: {},
        updateBomCache: vi.fn(),
        updateComponentCache: vi.fn(),
        currentDraftId: 1,
    }),
}))
vi.mock("../../operator", () => ({ useOperatorGate: () => ({ ensureOperator: async () => true }) }))
vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ rate: 19, multiplier: 1.19 }) }))
vi.mock("../../api/posApi", () => ({
    posApi: { getEffectiveSalePrice: (...a: unknown[]): unknown => getEffectiveSalePrice(...a) },
}))
vi.mock("../../utils/stock-calculator", () => ({
    validateStock: async () => ({ valid: true }),
    calculateConsumption: async () => ({}),
}))
vi.mock("@/lib/errors", () => ({ showApiError: (...a: unknown[]): void => { showApiError(...a) } }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const product = (over: Partial<Product> = {}): Product => ({
    id: 7, code: "P7", name: "Tarjetas", product_type: "SERVICE", uom: 1, uom_name: "Unidad", ...over,
} as Product)

describe("useCart · precio (ADR-0163)", () => {
    beforeEach(() => {
        addItem.mockReset(); updateItem.mockReset(); getEffectiveSalePrice.mockReset(); showApiError.mockReset()
        state.items = []
    })

    it("si el precio falla no agrega la línea y muestra el error", async () => {
        getEffectiveSalePrice.mockRejectedValue(new Error("409"))
        const { result } = renderHook(() => useCart())
        await act(async () => { await result.current.addProductToCart(product({ price_mode: "FIXED" })) })
        expect(addItem).not.toHaveBeenCalled()
        expect(showApiError).toHaveBeenCalledTimes(1)
    })

    it("OPEN se agrega en 0 con price_mode OPEN", async () => {
        getEffectiveSalePrice.mockResolvedValue({ source: "OPEN", price_gross: null, price_net: null })
        const { result } = renderHook(() => useCart())
        await act(async () => { await result.current.addProductToCart(product({ price_mode: "OPEN" })) })
        expect(addItem).toHaveBeenCalledTimes(1)
        expect(addItem.mock.calls[0][0]).toMatchObject({ unit_price_gross: 0, unit_price_net: 0, price_mode: "OPEN" })
    })

    it("fijo se agrega con el precio del backend", async () => {
        getEffectiveSalePrice.mockResolvedValue({ source: "BASE", price_gross: 1450, price_net: 1218 })
        const { result } = renderHook(() => useCart())
        await act(async () => { await result.current.addProductToCart(product({ price_mode: "FIXED" })) })
        expect(addItem.mock.calls[0][0]).toMatchObject({ unit_price_gross: 1450, unit_price_net: 1218 })
    })

    it("cambiar la cantidad de una línea OPEN conserva el precio y no consulta", async () => {
        state.items = [{
            ...product({ price_mode: "OPEN" }), cartItemId: "c1", qty: 1, uom: 1,
            unit_price_net: 840, unit_price_gross: 1000, total_net: 840, total_gross: 1000,
        } as CartItem]
        const { result } = renderHook(() => useCart())
        await act(async () => { await result.current.updateQuantity("c1", 3) })
        expect(getEffectiveSalePrice).not.toHaveBeenCalled()
        expect(updateItem).toHaveBeenCalledWith("c1", expect.objectContaining({ qty: 3, unit_price_gross: 1000, total_gross: 3000 }))
    })

    it("si el precio falla al cambiar la cantidad la línea no cambia", async () => {
        state.items = [{
            ...product({ price_mode: "FIXED" }), cartItemId: "c1", qty: 1, uom: 1,
            unit_price_net: 1218, unit_price_gross: 1450, total_net: 1218, total_gross: 1450,
        } as CartItem]
        getEffectiveSalePrice.mockRejectedValue(new Error("red"))
        const { result } = renderHook(() => useCart())
        await act(async () => { await result.current.updateQuantity("c1", 2) })
        expect(updateItem).not.toHaveBeenCalled()
        expect(showApiError).toHaveBeenCalledTimes(1)
    })
})
