import { describe, it, expect, vi, beforeEach } from "vitest"
import { act, renderHook } from "@testing-library/react"
import { useCart } from "../useCart"
import type { CartItem, Product } from "../../types"

const addItem = vi.fn()
const updateItem = vi.fn()
const removeItem = vi.fn()
const getEffectiveSalePrice = vi.fn()
const showApiError = vi.fn()
const state: { items: CartItem[] } = { items: [] }

vi.mock("../../contexts/POSProvider", () => ({
    usePOS: () => ({
        items: state.items,
        getItems: () => state.items,
        addItem,
        updateItem,
        removeItem,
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
        addItem.mockReset(); updateItem.mockReset(); removeItem.mockReset(); getEffectiveSalePrice.mockReset(); showApiError.mockReset()
        state.items = []
        addItem.mockImplementation((line: CartItem) => { state.items = [...state.items, line] })
        updateItem.mockImplementation((id: string, next: Partial<CartItem>) => {
            state.items = state.items.map(i => i.cartItemId === id ? { ...i, ...next } : i)
        })
        removeItem.mockImplementation((id: string) => { state.items = state.items.filter(i => i.cartItemId !== id) })
    })

    it("si el precio falla la línea no queda en el carrito y se muestra el error", async () => {
        getEffectiveSalePrice.mockRejectedValue(new Error("409"))
        const { result } = renderHook(() => useCart())
        await act(async () => { await result.current.addProductToCart(product({ price_mode: "FIXED" })) })
        expect(state.items).toEqual([])
        expect(showApiError).toHaveBeenCalledTimes(1)
    })

    it("OPEN se agrega en 0 con price_mode OPEN", async () => {
        const { result } = renderHook(() => useCart())
        await act(async () => { await result.current.addProductToCart(product({ price_mode: "OPEN" })) })
        expect(addItem).toHaveBeenCalledTimes(1)
        expect(addItem.mock.calls[0][0]).toMatchObject({ unit_price_gross: 0, unit_price_net: 0, price_mode: "OPEN" })
        expect(getEffectiveSalePrice).not.toHaveBeenCalled()
    })

    it("fijo se agrega con el precio del backend", async () => {
        getEffectiveSalePrice.mockResolvedValue({ source: "BASE", price_gross: 1450, price_net: 1218 })
        const { result } = renderHook(() => useCart())
        await act(async () => { await result.current.addProductToCart(product({ price_mode: "FIXED", effective_price: 1400 })) })
        // Al instante, el del catálogo; al confirmar, el del servidor.
        expect(addItem.mock.calls[0][0]).toMatchObject({ unit_price_gross: 1400 })
        expect(state.items[0]).toMatchObject({ unit_price_gross: 1450, unit_price_net: 1218, total_gross: 1450 })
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
        expect(state.items[0]).toMatchObject({ qty: 1, unit_price_gross: 1450, total_gross: 1450 })
        expect(showApiError).toHaveBeenCalledTimes(1)
    })

    describe("cambiar la variante de una línea", () => {
        const line = (over: Partial<CartItem>): CartItem => ({
            ...product({ parent_template: 5 }), cartItemId: "c1", qty: 3, uom: 1, uom_name: "Unidad",
            unit_price_net: 840, unit_price_gross: 1000, total_net: 2521, total_gross: 3000, ...over,
        } as CartItem)
        const other = product({ id: 8, name: "Tarjetas (Couché)", parent_template: 5, price_mode: "FIXED" })

        it("conserva cantidad y descuento, y toma el precio de la nueva", async () => {
            state.items = [line({ discount_percentage: 10, discount_amount: 300 })]
            getEffectiveSalePrice.mockResolvedValue({ source: "BASE", price_gross: 2000, price_net: 1681 })
            const { result } = renderHook(() => useCart())
            await act(async () => { await result.current.changeVariant("c1", other) })
            expect(getEffectiveSalePrice).toHaveBeenCalledWith({ product_id: "8", quantity: "3", uom_id: "1" })
            expect(updateItem).toHaveBeenCalledWith("c1", expect.objectContaining({
                id: 8, name: "Tarjetas (Couché)", cartItemId: "c1", qty: 3, unit_price_gross: 2000, discount_amount: 600, total_gross: 5400,
            }))
            expect(removeItem).not.toHaveBeenCalled()
        })

        it("se suma a la línea que ya vende esa variante", async () => {
            state.items = [line({}), line({ id: 8, cartItemId: "c2", qty: 2 })]
            getEffectiveSalePrice.mockResolvedValue({ source: "BASE", price_gross: 2000, price_net: 1681 })
            const { result } = renderHook(() => useCart())
            await act(async () => { await result.current.changeVariant("c1", other) })
            expect(updateItem).toHaveBeenCalledWith("c2", expect.objectContaining({ id: 8, qty: 5, total_gross: 10000 }))
            expect(removeItem).toHaveBeenCalledWith("c1")
        })

        it("descarta los materiales planificados con la LdM anterior y conserva el resto", async () => {
            state.items = [line({ manufacturing_data: { description: "Logo azul", materials_draft: [{ id: 1 }] } })]
            getEffectiveSalePrice.mockResolvedValue({ source: "BASE", price_gross: 2000, price_net: 1681 })
            const { result } = renderHook(() => useCart())
            await act(async () => { await result.current.changeVariant("c1", other) })
            expect(updateItem.mock.calls[0][1]).toMatchObject({ manufacturing_data: { description: "Logo azul", materials_draft: undefined } })
        })

        it("si el precio falla la línea no cambia, y elegir la misma no hace nada", async () => {
            state.items = [line({})]
            getEffectiveSalePrice.mockRejectedValue(new Error("red"))
            const { result } = renderHook(() => useCart())
            await act(async () => { await result.current.changeVariant("c1", product()) })
            expect(getEffectiveSalePrice).not.toHaveBeenCalled()
            await act(async () => { await result.current.changeVariant("c1", other) })
            expect(updateItem).not.toHaveBeenCalled()
        })
    })
})
