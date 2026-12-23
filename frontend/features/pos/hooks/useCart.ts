"use client"

// useCart Hook
// Manages cart operations with stock validation and pricing

import { useCallback } from 'react'
import { usePOS } from '../contexts/POSProvider'
import type { Product, CartItem } from '../types'
import { toast } from 'sonner'
import * as CartUtils from '../utils/cart-utils'
import * as Validation from '../utils/validation'
import * as StockCalculator from '../utils/stock-calculator'
import * as BOMResolver from '../utils/bom-resolver'
import { posApi } from '../api/posApi'
import { useOperatorGate } from '../operator'
import { useVatRate } from '@/hooks/useVatRate'
import { showApiError } from '@/lib/errors'
import { parseEffectivePrice, type EffectivePrice } from '../utils/effectivePrice'

export function useCart() {
    const {
        items,
        addItem,
        updateItem,
        removeItem,
        clearCart,
        totals,
        products,
        uoms,
        bomCache,
        componentCache,
        updateBomCache,
        updateComponentCache,
        currentDraftId
    } = usePOS()
    const { ensureOperator } = useOperatorGate()
    const { rate } = useVatRate()
    const taxRate = rate / 100

    // Fetch BOM wrapper
    const fetchBOM = useCallback(async (productId: number) => {
        return BOMResolver.fetchBOM(productId, products, bomCache, updateBomCache)
    }, [products, bomCache, updateBomCache])

    // Fetch component data wrapper
    const fetchComponentData = useCallback(async (componentId: number) => {
        return BOMResolver.fetchComponentData(componentId, products, componentCache, updateComponentCache)
    }, [products, componentCache, updateComponentCache])

    // Calculate consumption wrapper
    const calculateConsumption = useCallback(async (cartItems: CartItem[], ignoreItemId?: string) => {
        return StockCalculator.calculateConsumption(
            cartItems,
            products,
            uoms,
            bomCache,
            fetchBOM,
            fetchComponentData,
            ignoreItemId
        )
    }, [products, uoms, bomCache, fetchBOM, fetchComponentData])

    // Validate stock
    // El servidor decide (ADR-0237, fase 2); el cálculo del cliente queda como respaldo si falla la
    // red o el servidor no responde, y para los límites instantáneos de cada línea.
    const validateStock = useCallback(async (projectedItems: CartItem[]) => {
        try {
            const result = await posApi.validateCart(
                projectedItems.map(i => ({ product_id: i.id, quantity: i.qty, uom_id: i.uom ?? null })),
            )
            if (result.valid) return { valid: true }
            if (result.unsellable.length > 0) return { valid: false, error: result.unsellable[0].reason }
            const first = result.shortages[0]
            return {
                valid: false,
                error: `Stock insuficiente para ${first.component_name}. Necesario: ${first.required_qty}, Disponible: ${first.available_qty}`,
            }
        } catch {
            return StockCalculator.validateStock(
                projectedItems,
                products,
                calculateConsumption,
                fetchComponentData
            )
        }
    }, [products, calculateConsumption, fetchComponentData])

    // Precio efectivo (ADR-0163): fijo, abierto (se pide en la venta) o null si falló; sin respaldo.
    const fetchEffectivePrice = useCallback(async (
        product: Product | CartItem,
        quantity: number,
        uomId: number
    ): Promise<EffectivePrice | null> => {
        try {
            const data = await posApi.getEffectiveSalePrice({
                product_id: product.id.toString(),
                quantity: quantity.toString(),
                uom_id: uomId.toString()
            })
            return parseEffectivePrice(data)
        } catch (error) {
            showApiError(error, "No se pudo obtener el precio.")
            return null
        }
    }, [])

    // Add product to cart
    const addProductToCart = useCallback(async (product: Product, manufacturingData?: Record<string, unknown>) => {
        // Caja multiusuario: el primer ítem de un carrito sin borrador inicia la transacción.
        if (!currentDraftId && !(await ensureOperator('DRAFT'))) return

        // Check if can add
        const canAdd = CartUtils.canAddToCart(product)
        if (!canAdd.canAdd) {
            toast.error(canAdd.reason || "No se puede agregar el producto")
            return
        }

        const isManufacturable = product.product_type === 'MANUFACTURABLE'

        // JIT BOM and Component Resolution
        if (isManufacturable) {
            const { bom, components } = BOMResolver.resolveForProduct(product)
            if (bom) {
                updateBomCache(product.id, bom)
                Object.entries(components).forEach(([id, data]) => {
                    updateComponentCache(parseInt(id), data)
                })
            } else if (product.has_bom) {
                // Fallback to API if not preloaded in product object
                await fetchBOM(product.id)
            }
        }

        // Check if already exists in cart (only for non-manufacturable)
        const existing = !isManufacturable ? items.find(i => i.id === product.id) : null

        let projectedItems = [...items]
        let newQty = 1

        if (existing) {
            newQty = existing.qty + 1
            projectedItems = items.map(i =>
                i.cartItemId === existing.cartItemId
                    ? { ...i, qty: newQty }
                    : i
            )
        } else {
            const tempItem = { ...product, qty: 1, cartItemId: 'temp' } as CartItem
            projectedItems.push(tempItem)
        }

        // Validate stock
        const check = await validateStock(projectedItems)
        if (!check.valid) {
            toast.error(check.error)
            return
        }

        // Fetch prices
        const defaultUom = product.uom || 0
        const defaultUomName = product.uom_name || uoms.find(u => u.id === defaultUom)?.name
        const price = await fetchEffectivePrice(product, newQty, defaultUom)
        if (!price) return
        const prices = price.kind === "fixed" ? price : { net: 0, gross: 0 }

        if (existing) {
            // Update existing item
            const updated = price.kind === "open" || Validation.isOpenPriceItem(existing, products)
                ? CartUtils.updateCartItemQuantity(existing, newQty, existing.unit_price_net, existing.unit_price_gross, taxRate)
                : CartUtils.updateCartItemQuantity(existing, newQty, prices.net, prices.gross, taxRate)
            updateItem(existing.cartItemId, updated)
            toast.success(`Cantidad actualizada: ${product.name}`)
        } else {
            // Add new item
            const newItem = CartUtils.createCartItem(
                product,
                1,
                defaultUom,
                defaultUomName,
                prices.net,
                prices.gross,
                taxRate,
                0,
                0,
                manufacturingData
            )
            if (price.kind === "open") {
                addItem({ ...newItem, price_mode: "OPEN" })
                toast.info(`Ingrese el precio de ${product.name}`)
            } else {
                addItem(newItem)
                toast.success(`Agregado al carrito: ${product.name}`)
            }
        }
    }, [items, products, fetchBOM, validateStock, fetchEffectivePrice, addItem, updateItem, uoms, currentDraftId, ensureOperator, taxRate, updateBomCache, updateComponentCache])

    // Update quantity
    const updateQuantity = useCallback(async (cartItemId: string, qty: number | string) => {
        const item = items.find(i => i.cartItemId === cartItemId)
        if (!item) return

        const newQty = Validation.validateQuantity(qty)

        // Project the change
        const projectedItems = items.map(i =>
            i.cartItemId === cartItemId ? { ...i, qty: newQty } : i
        )

        // Validate stock
        const check = await validateStock(projectedItems)
        if (!check.valid) {
            toast.error(check.error)
            return
        }

        // Precio abierto: se conserva el ingresado; si no, se pide el precio de la nueva cantidad.
        if (Validation.isOpenPriceItem(item, products)) {
            updateItem(cartItemId, CartUtils.updateCartItemQuantity(item, newQty, item.unit_price_net, item.unit_price_gross, taxRate))
            return
        }
        const price = await fetchEffectivePrice(item, newQty, item.uom || item.id)
        if (!price) return
        const prices = price.kind === "fixed" ? price : { net: item.unit_price_net, gross: item.unit_price_gross }

        // Update
        const updated = CartUtils.updateCartItemQuantity(item, newQty, prices.net, prices.gross, taxRate)
        updateItem(cartItemId, updated)
    }, [items, products, validateStock, fetchEffectivePrice, updateItem, taxRate])

    // Remove from cart
    const removeFromCart = useCallback((cartItemId: string) => {
        const item = items.find(i => i.cartItemId === cartItemId)
        removeItem(cartItemId)
        if (item) {
            toast.success(`Eliminado: ${item.name}`)
        }
    }, [items, removeItem])

    // Validate checkout ready
    /** Antes de cobrar: el servidor confirma que todo se puede vender. Sin respuesta, no se cobra. */
    const confirmSellable = useCallback(async (): Promise<boolean> => {
        try {
            const { unsellable } = await posApi.validateCart(
                items.map(i => ({ product_id: i.id, quantity: i.qty, uom_id: i.uom ?? null })),
            )
            if (unsellable.length === 0) return true
            toast.error(unsellable[0].reason, { description: "Quítalo del carrito antes de cobrar." })
        } catch (error) {
            showApiError(error, "No se pudo comprobar el carrito. No cobres todavía e inténtalo de nuevo.")
        }
        return false
    }, [items])

    const canCheckout = useCallback(() => {
        return Validation.validateCheckoutReady(items, products)
    }, [items, products])

    return {
        items,
        totals,
        addProductToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        canCheckout,
        validateStock,
        confirmSellable,
        fetchEffectivePrice
    }
}
