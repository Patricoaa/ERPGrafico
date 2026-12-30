import { describe, it, expect, vi, beforeEach } from "vitest"
import { act, renderHook } from "@testing-library/react"
import { POSProvider, usePOS } from "../../contexts/POSProvider"
import { useCart } from "../useCart"
import type { CartItem, CartValidationResult, Product } from "../../types"

const { getEffectiveSalePrice } = vi.hoisted(() => ({ getEffectiveSalePrice: vi.fn() }))
const OK: CartValidationResult = { valid: true, consumption: {}, shortages: [], unsellable: [] }
const wait = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms) })

vi.mock("../../operator", () => ({ useOperatorGate: () => ({ ensureOperator: () => Promise.resolve(true) }) }))
vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ rate: 19, multiplier: 1.19 }) }))
vi.mock("../../api/posApi", () => ({
    posApi: {
        getDefaultCustomer: () => Promise.resolve(null),
        validateCart: async () => { await wait(5); return OK },
        getEffectiveSalePrice: async (...a: unknown[]): Promise<unknown> => { await wait(5); return getEffectiveSalePrice(...a) as unknown },
    },
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const product = { id: 7, code: "P7", name: "Lápiz", product_type: "SERVICE", uom: 1, uom_name: "Unidad", price_mode: "FIXED" } as Product
const discounted = {
    ...product, cartItemId: "c1", qty: 2, unit_price_net: 840, unit_price_gross: 1000,
    discount_percentage: 10, discount_amount: 200, total_net: 1513, total_gross: 1800,
} as CartItem

const setup = () => renderHook(() => ({ cart: useCart(), pos: usePOS() }), { wrapper: POSProvider })

describe("useCart · cambios seguidos y descuentos", () => {
    beforeEach(() => {
        getEffectiveSalePrice.mockReset()
        getEffectiveSalePrice.mockResolvedValue({ source: "BASE", price_gross: 1000, price_net: 840 })
    })

    it("tres lecturas seguidas suman tres unidades en una sola línea", async () => {
        const { result } = setup()
        await act(async () => { await Promise.all([1, 2, 3].map(() => result.current.cart.addProductToCart(product))) })
        expect(result.current.pos.items.map(i => i.qty)).toEqual([3])
        await act(async () => { await Promise.all([1, 2, 3].map(() => result.current.cart.addProductToCart(product))) })
        expect(result.current.pos.items.map(i => i.qty)).toEqual([6])
        expect(result.current.pos.totals.total_gross).toBe(6000)
    })

    it("avisa mientras quedan cambios por aplicar", async () => {
        const { result } = setup()
        let done: Promise<void> | undefined
        act(() => { done = result.current.cart.addProductToCart(product) })
        await act(() => wait(2))
        expect(result.current.cart.isUpdating).toBe(true)
        await act(async () => { await done })
        expect(result.current.cart.isUpdating).toBe(false)
    })

    it("un fallo de precio no detiene la lectura siguiente", async () => {
        getEffectiveSalePrice.mockRejectedValueOnce(new Error("red"))
        const { result } = setup()
        await act(async () => { await Promise.all([1, 2].map(() => result.current.cart.addProductToCart(product))) })
        expect(result.current.pos.items.map(i => i.qty)).toEqual([1])
    })

    it("con varias cantidades pedidas a la vez queda la última", async () => {
        const { result } = setup()
        act(() => { result.current.pos.addItem(discounted) })
        await act(async () => { await Promise.all([3, 4, 5].map(q => result.current.cart.updateQuantity("c1", q))) })
        expect(result.current.pos.items[0].qty).toBe(5)
        // La 3 y la 4 quedaron superadas antes de empezar.
        expect(getEffectiveSalePrice).toHaveBeenCalledTimes(1)
    })

    it("un descuento puesto mientras se consulta el precio no se pierde", async () => {
        const { result } = setup()
        act(() => { result.current.pos.addItem({ ...discounted, discount_percentage: 0, discount_amount: 0 }) })
        await act(async () => {
            const pending = result.current.cart.updateQuantity("c1", 4)
            await wait(7)
            result.current.pos.updateItem("c1", { discount_percentage: 10, discount_amount: 200 })
            await pending
        })
        expect(result.current.pos.items[0]).toMatchObject({ qty: 4, discount_amount: 400, total_gross: 3600 })
    })

    it.each([
        ["cambiar la cantidad", (c: ReturnType<typeof useCart>) => c.updateQuantity("c1", 3)],
        ["volver a escanear", (c: ReturnType<typeof useCart>) => c.addProductToCart(product)],
    ])("%s conserva el porcentaje de descuento de la línea", async (_name, change) => {
        const { result } = setup()
        act(() => { result.current.pos.addItem(discounted) })
        await act(async () => { await change(result.current.cart) })
        expect(result.current.pos.items[0]).toMatchObject({ qty: 3, discount_percentage: 10, discount_amount: 300, total_gross: 2700 })
    })

    it("cambiar la unidad recalcula el total con el descuento", async () => {
        getEffectiveSalePrice.mockResolvedValue({ source: "BASE", price_gross: 5000, price_net: 4202 })
        const { result } = setup()
        act(() => { result.current.pos.addItem(discounted) })
        await act(async () => { await result.current.cart.changeUom("c1", 2, "Caja") })
        expect(result.current.pos.items[0]).toMatchObject({ uom: 2, uom_name: "Caja", discount_amount: 1000, total_gross: 9000 })
    })

    it("volver a escanear una línea en otra unidad pide el precio de esa unidad", async () => {
        getEffectiveSalePrice.mockImplementation((params: { uom_id: string }) => Promise.resolve(
            params.uom_id === "2" ? { source: "BASE", price_gross: 5000, price_net: 4202 } : { source: "BASE", price_gross: 1000, price_net: 840 },
        ))
        const { result } = setup()
        act(() => { result.current.pos.addItem({ ...discounted, uom: 2, uom_name: "Caja", qty: 1, unit_price_gross: 5000, discount_percentage: 0, discount_amount: 0 }) })
        await act(async () => { await result.current.cart.addProductToCart(product) })
        expect(result.current.pos.items[0]).toMatchObject({ qty: 2, uom: 2, uom_name: "Caja", unit_price_gross: 5000, total_gross: 10000 })
    })

    it("vaciar el carrito quita el descuento global", () => {
        const { result } = setup()
        act(() => { result.current.pos.addItem(discounted); result.current.pos.setTotalDiscountAmount(500) })
        expect(result.current.pos.totals.total_gross).toBe(1300)
        act(() => { result.current.cart.clearCart() })
        act(() => { result.current.pos.addItem(discounted) })
        expect(result.current.pos.totals.total_gross).toBe(1800)
    })

    it("quitar una línea se puede deshacer en su lugar mientras el carrito no cambie", async () => {
        const { result } = setup()
        const second = { ...discounted, cartItemId: "c2", id: 8 }
        act(() => { result.current.pos.setItems([discounted, second]) })
        act(() => { result.current.cart.removeFromCart("c1") })
        expect(result.current.cart.removedName).toBe("Lápiz")
        act(() => { result.current.cart.undoRemove() })
        expect(result.current.cart.items).toEqual([discounted, second])
        expect(result.current.cart.removedName).toBeUndefined()

        act(() => { result.current.cart.removeFromCart("c1") })
        act(() => { result.current.pos.updateItem("c2", { qty: 9 }) })
        expect(result.current.cart.removedName).toBeUndefined()
        await act(async () => { await wait(0) })
    })
})
