import { describe, it, expect, vi, beforeEach } from "vitest"
import { act, renderHook } from "@testing-library/react"
import { POSProvider, usePOS } from "../../contexts/POSProvider"
import { useCart } from "../useCart"
import type { CartItem, CartValidationItem, CartValidationResult, Product } from "../../types"

const { getEffectiveSalePrice, validateCart, toastError } = vi.hoisted(() => ({
    getEffectiveSalePrice: vi.fn(),
    validateCart: vi.fn<(items: CartValidationItem[], draftId: number | null) => Promise<CartValidationResult>>(),
    toastError: vi.fn(),
}))
const OK: CartValidationResult = { valid: true, consumption: {}, shortages: [], unsellable: [] }
const wait = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms) })

vi.mock("../../operator", () => ({ useOperatorGate: () => ({ ensureOperator: () => Promise.resolve(true) }) }))
vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ rate: 19, multiplier: 1.19 }) }))
vi.mock("../../api/posApi", () => ({
    posApi: {
        getDefaultCustomer: () => Promise.resolve(null),
        validateCart,
        getEffectiveSalePrice: async (...a: unknown[]): Promise<unknown> => { await wait(5); return getEffectiveSalePrice(...a) as unknown },
    },
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: toastError, info: vi.fn() } }))

const product = { id: 7, code: "P7", name: "Lápiz", product_type: "SERVICE", uom: 1, uom_name: "Unidad", price_mode: "FIXED" } as Product
const discounted = {
    ...product, cartItemId: "c1", qty: 2, unit_price_net: 840, unit_price_gross: 1000,
    discount_percentage: 10, discount_amount: 200, total_net: 1513, total_gross: 1800,
} as CartItem

const setup = () => renderHook(() => ({ cart: useCart(), pos: usePOS() }), { wrapper: POSProvider })

describe("useCart · cambios seguidos y descuentos", () => {
    beforeEach(() => {
        toastError.mockReset()
        validateCart.mockReset()
        validateCart.mockImplementation(async () => { await wait(5); return OK })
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

    it("un fallo de precio pasajero no pierde lecturas", async () => {
        getEffectiveSalePrice.mockRejectedValueOnce(new Error("red"))
        const { result } = setup()
        await act(async () => { await Promise.all([1, 2].map(() => result.current.cart.addProductToCart(product))) })
        expect(result.current.pos.items.map(i => i.qty)).toEqual([2])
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
            result.current.pos.updateItem("c1", { discount_percentage: 10, discount_amount: 400, total_gross: 3600 })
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

describe("useCart · carrito optimista (ADR-0274)", () => {
    /** Servidor con `stock` unidades y un precio que baja desde 10. */
    const server = (stock: number) => async (items: CartValidationItem[]): Promise<CartValidationResult> => {
        await wait(5)
        const required = items.reduce((sum, i) => sum + i.quantity, 0)
        if (required > stock) return { ...OK, valid: false, shortages: [{ component_id: 7, component_name: "Lápiz", required_qty: required, available_qty: stock }] }
        const prices = items.flatMap((i, line) => i.with_price
            ? [{ line, source: "BASE", ...(i.quantity >= 10 ? { price_gross: 800, price_net: 672 } : { price_gross: 1000, price_net: 840 }) }]
            : [])
        return { ...OK, prices }
    }
    const catalog = { ...product, effective_price: 1000 } as Product
    const quantities = (pos: ReturnType<typeof usePOS>) => pos.items.map(i => i.qty)

    beforeEach(() => {
        toastError.mockReset()
        getEffectiveSalePrice.mockReset()
        validateCart.mockReset()
        validateCart.mockImplementation(server(100))
    })

    it("la línea se ve antes de que responda el servidor, y una sola petición trae stock y precio", async () => {
        const { result } = setup()
        let done: Promise<void> | undefined
        await act(async () => { done = result.current.cart.addProductToCart(catalog); await wait(0) })
        expect(result.current.pos.items[0]).toMatchObject({ qty: 1, unit_price_gross: 1000, total_gross: 1000 })
        expect(result.current.cart.isUpdating).toBe(true)
        await act(async () => { await done })
        expect(result.current.cart.isUpdating).toBe(false)
        expect(validateCart).toHaveBeenCalledTimes(1)
        expect(getEffectiveSalePrice).not.toHaveBeenCalled()
    })

    it("los toques hechos durante una petición viajan juntos en la siguiente", async () => {
        const { result } = setup()
        await act(async () => {
            const first = result.current.cart.addProductToCart(catalog)
            await wait(1)
            await Promise.all([first, ...[1, 2, 3, 4].map(() => result.current.cart.addProductToCart(catalog))])
        })
        expect(quantities(result.current.pos)).toEqual([5])
        expect(validateCart.mock.calls.map(([items]) => items[0].quantity)).toEqual([1, 5])
    })

    it("si el stock no alcanza para todos los toques, queda lo que sí alcanza y avisa una vez", async () => {
        validateCart.mockImplementation(server(3))
        const { result } = setup()
        await act(async () => { await Promise.all([1, 2, 3, 4, 5].map(() => result.current.cart.addProductToCart(catalog))) })
        expect(quantities(result.current.pos)).toEqual([3])
        expect(result.current.pos.totals.total_gross).toBe(3000)
        expect(toastError).toHaveBeenCalledTimes(1)
        expect(result.current.cart.isUpdating).toBe(false)
    })

    it("un producto rechazado no se lleva a los demás del mismo lote", async () => {
        const off = { ...catalog, id: 8, name: "Apagado" } as Product
        validateCart.mockImplementation(async (items) => {
            if (!items.some(i => i.product_id === 8)) return server(100)(items)
            await wait(5)
            return { ...OK, valid: false, unsellable: [{ product_id: 8, reason: "Apagado" }] }
        })
        const { result } = setup()
        await act(async () => { await Promise.all([catalog, off, catalog].map(p => result.current.cart.addProductToCart(p))) })
        expect(result.current.pos.items.map(i => [i.id, i.qty])).toEqual([[7, 2]])
        expect(toastError.mock.calls).toEqual([["Apagado"]])
    })

    it("una cantidad rechazada vuelve a la última confirmada", async () => {
        validateCart.mockImplementation(server(3))
        const { result } = setup()
        act(() => { result.current.pos.addItem(discounted) })
        await act(async () => { await result.current.cart.updateQuantity("c1", 9) })
        expect(result.current.pos.items[0]).toMatchObject({ qty: 2, discount_amount: 200, total_gross: 1800 })
    })

    it("con dos líneas excedidas se puede bajar cualquiera, y subir sigue comprobándose", async () => {
        validateCart.mockImplementation(server(3))
        getEffectiveSalePrice.mockResolvedValue({ source: "BASE", price_gross: 1000, price_net: 840 })
        const { result } = setup()
        act(() => { result.current.pos.setItems([{ ...discounted, qty: 9 }, { ...discounted, cartItemId: "c2", id: 8, qty: 9 }]) })
        await act(async () => { await result.current.cart.updateQuantity("c1", 5) })
        expect(quantities(result.current.pos)).toEqual([5, 9])
        expect(toastError).not.toHaveBeenCalled()
        await act(async () => { await result.current.cart.updateQuantity("c1", 6) })
        expect(quantities(result.current.pos)).toEqual([5, 9])
        expect(toastError).toHaveBeenCalledTimes(1)
    })

    it("deshacer una línea quitada antes de confirmarse la vuelve a comprobar", async () => {
        validateCart.mockImplementation(server(3))
        const { result } = setup()
        act(() => { result.current.pos.addItem(discounted) })
        await act(async () => {
            const pending = result.current.cart.updateQuantity("c1", 9)
            await wait(1)
            result.current.cart.removeFromCart("c1")
            await pending
        })
        expect(result.current.pos.items).toEqual([])
        await act(async () => { result.current.cart.undoRemove(); await wait(20) })
        expect(quantities(result.current.pos)).toEqual([2])
        expect(toastError).toHaveBeenCalledTimes(1)
    })

    it("toma el precio por cantidad del servidor", async () => {
        const { result } = setup()
        act(() => { result.current.pos.addItem({ ...discounted, discount_percentage: 0, discount_amount: 0 }) })
        await act(async () => { await result.current.cart.updateQuantity("c1", 10) })
        expect(result.current.pos.items[0]).toMatchObject({ qty: 10, unit_price_gross: 800, total_gross: 8000 })
    })

    it("un precio escrito a mano durante la consulta no se pisa", async () => {
        const { result } = setup()
        await act(async () => {
            const pending = result.current.cart.addProductToCart(catalog)
            await wait(1)
            result.current.pos.updateItem(result.current.pos.getItems()[0].cartItemId, { unit_price_gross: 500, unit_price_net: 420, total_gross: 500 })
            await pending
        })
        expect(result.current.pos.items[0]).toMatchObject({ unit_price_gross: 500, total_gross: 500 })
    })

    it("quitar la línea o vaciar el carrito durante la consulta no la devuelve", async () => {
        validateCart.mockImplementation(server(0))
        const { result } = setup()
        await act(async () => {
            const pending = result.current.cart.addProductToCart(catalog)
            await wait(1)
            result.current.pos.clearCart()
            await pending
        })
        expect(result.current.pos.items).toEqual([])
        expect(toastError).not.toHaveBeenCalled()
    })

    it("agregar durante un cambio de unidad espera a que termine", async () => {
        getEffectiveSalePrice.mockImplementation(async () => { await wait(5); return { source: "BASE", price_gross: 5000, price_net: 4202 } })
        const { result } = setup()
        act(() => { result.current.pos.addItem({ ...discounted, discount_percentage: 0, discount_amount: 0 }) })
        await act(async () => {
            await Promise.all([result.current.cart.changeUom("c1", 2, "Caja"), result.current.cart.addProductToCart(catalog)])
        })
        expect(result.current.pos.items[0]).toMatchObject({ uom: 2, qty: 3 })
        expect(validateCart.mock.lastCall?.[0]).toMatchObject([{ uom_id: 2, quantity: 3, with_price: true }])
    })
})
