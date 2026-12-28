import { describe, it, expect, vi, beforeEach } from "vitest"
import { act, renderHook } from "@testing-library/react"
import { useCart } from "../useCart"
import type { CartItem, CartValidationItem, CartValidationResult, Product } from "../../types"

const { addItem, validateCart, toastError, showApiError } = vi.hoisted(() => ({
    addItem: vi.fn(),
    validateCart: vi.fn<(items: CartValidationItem[]) => Promise<CartValidationResult>>(),
    toastError: vi.fn(),
    showApiError: vi.fn(),
}))
const item = { id: 7, cartItemId: "a", qty: 2, uom: 1, name: "Tarjeta" } as unknown as CartItem

vi.mock("../../contexts/POSProvider", () => ({
    usePOS: () => ({
        items: [item], getItems: () => [item], addItem, updateItem: vi.fn(), removeItem: vi.fn(), clearCart: vi.fn(), totals: {}, products: [],
        uoms: [], bomCache: {}, componentCache: {}, updateBomCache: vi.fn(), updateComponentCache: vi.fn(), currentDraftId: 1,
    }),
}))
vi.mock("../../operator", () => ({ useOperatorGate: () => ({ ensureOperator: () => Promise.resolve(true) }) }))
vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ rate: 19, multiplier: 1.19 }) }))
vi.mock("../../api/posApi", () => ({ posApi: { validateCart, getEffectiveSalePrice: vi.fn() } }))
vi.mock("@/lib/errors", () => ({ showApiError }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: toastError, info: vi.fn() } }))

const OK: CartValidationResult = { valid: true, consumption: {}, shortages: [], unsellable: [] }
const REASON = "«Tarjeta» no está disponible para venta."
const OFF: CartValidationResult = { ...OK, valid: false, unsellable: [{ product_id: 7, reason: REASON }] }

describe("useCart · productos que no se venden (#851)", () => {
    beforeEach(() => { vi.clearAllMocks() })

    it("no agrega un producto apagado y dice por qué", async () => {
        validateCart.mockResolvedValue(OFF)
        const { result } = renderHook(() => useCart())
        await act(async () => { await result.current.addProductToCart({ id: 8, name: "Otra", uom: 1 } as Product) })
        expect(addItem).not.toHaveBeenCalled()
        expect(toastError).toHaveBeenCalledWith(REASON)
    })

    it("antes de cobrar deja pasar un carrito vendible aunque falte stock", async () => {
        validateCart.mockResolvedValue({ ...OK, valid: false, shortages: [{ component_id: 1, component_name: "Papel", required_qty: 2, available_qty: 1 }] })
        const { result } = renderHook(() => useCart())
        expect(await result.current.confirmSellable()).toBe(true)
    })

    it("antes de cobrar se detiene si un producto se apagó", async () => {
        validateCart.mockResolvedValue(OFF)
        const { result } = renderHook(() => useCart())
        expect(await result.current.confirmSellable()).toBe(false)
    })

    it("sin respuesta del servidor no se cobra", async () => {
        validateCart.mockRejectedValue(new Error("red"))
        const { result } = renderHook(() => useCart())
        expect(await result.current.confirmSellable()).toBe(false)
        expect(showApiError).toHaveBeenCalledTimes(1)
    })
})
