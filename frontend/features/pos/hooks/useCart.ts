"use client"

// useCart Hook
// Manages cart operations with stock validation and pricing

import { useCallback, useRef, useState } from 'react'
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
        getItems,
        addItem,
        updateItem,
        removeItem,
        setItems,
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

    // Los cambios que consultan al servidor se aplican de a uno y sobre el carrito vigente: dos lecturas
    // seguidas del mismo producto calculaban desde la misma cantidad y se perdía una unidad.
    const queueRef = useRef<Promise<void>>(Promise.resolve())
    const [pendingChanges, setPendingChanges] = useState(0)
    const enqueue = useCallback((change: () => Promise<void>): Promise<void> => {
        setPendingChanges(n => n + 1)
        const run = queueRef.current.then(change).finally(() => setPendingChanges(n => n - 1))
        queueRef.current = run.catch(() => undefined)
        return run
    }, [])
    /** Último pedido de cantidad por línea: los que esperan turno y ya fueron superados se omiten. */
    const quantityRequestRef = useRef(new Map<string, number>())

    const [lastRemoved, setLastRemoved] = useState<{ item: CartItem, index: number, rest: CartItem[] } | null>(null)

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

    // JIT BOM and Component Resolution
    const preloadBom = useCallback(async (product: Product) => {
        if (product.product_type !== 'MANUFACTURABLE') return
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
    }, [fetchBOM, updateBomCache, updateComponentCache])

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

        await enqueue(async () => {
            const isManufacturable = product.product_type === 'MANUFACTURABLE'
            await preloadBom(product)

            // Check if already exists in cart (only for non-manufacturable)
            const cart = getItems()
            const existing = !isManufacturable ? cart.find(i => i.id === product.id) : null

            let projectedItems = [...cart]
            let newQty = 1

            if (existing) {
                newQty = existing.qty + 1
                projectedItems = cart.map(i =>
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
            // La línea puede estar en otra unidad (caja, ciento…): se suma en ella y a su precio.
            const price = await fetchEffectivePrice(product, newQty, existing?.uom || defaultUom)
            if (!price) return
            const prices = price.kind === "fixed" ? price : { net: 0, gross: 0 }

            // Mientras se consultaba pudieron cambiar su precio o descuento, o quitarla.
            const current = existing && getItems().find(i => i.cartItemId === existing.cartItemId)
            if (current) {
                // Update existing item
                const updated = price.kind === "open" || Validation.isOpenPriceItem(current, products)
                    ? CartUtils.updateCartItemQuantity(current, newQty, current.unit_price_net, current.unit_price_gross, taxRate)
                    : CartUtils.updateCartItemQuantity(current, newQty, prices.net, prices.gross, taxRate)
                updateItem(current.cartItemId, updated)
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
        })
    }, [enqueue, getItems, products, preloadBom, validateStock, fetchEffectivePrice, addItem, updateItem, uoms, currentDraftId, ensureOperator, taxRate])

    // Update quantity
    const updateQuantity = useCallback(async (cartItemId: string, qty: number | string) => {
        const newQty = Validation.validateQuantity(qty)
        const request = (quantityRequestRef.current.get(cartItemId) ?? 0) + 1
        quantityRequestRef.current.set(cartItemId, request)

        await enqueue(async () => {
            if (quantityRequestRef.current.get(cartItemId) !== request) return
            const cart = getItems()
            const item = cart.find(i => i.cartItemId === cartItemId)
            if (!item) return

            // Project the change
            const projectedItems = cart.map(i =>
                i.cartItemId === cartItemId ? { ...i, qty: newQty } : i
            )

            // Validate stock. Bajar la cantidad siempre se acepta: con dos líneas excedidas, comprobar el
            // carrito entero impediría corregir cualquiera de las dos.
            const check = newQty > item.qty ? await validateStock(projectedItems) : { valid: true }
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

            // Update: mientras se consultaba pudieron cambiar su descuento, o quitarla.
            const current = getItems().find(i => i.cartItemId === cartItemId)
            if (!current) return
            updateItem(cartItemId, CartUtils.updateCartItemQuantity(current, newQty, prices.net, prices.gross, taxRate))
        })
    }, [enqueue, getItems, products, validateStock, fetchEffectivePrice, updateItem, taxRate])

    /** Cambia la unidad de una línea; conserva cantidad y porcentaje de descuento. */
    const changeUom = useCallback((cartItemId: string, uomId: number, uomName: string) => enqueue(async () => {
        const item = getItems().find(i => i.cartItemId === cartItemId)
        if (!item) return
        // Precio abierto (ADR-0163): se conserva el ingresado; un error deja la línea como estaba.
        if (Validation.isOpenPriceItem(item, products)) {
            updateItem(cartItemId, { uom: uomId, uom_name: uomName })
            return
        }
        const price = await fetchEffectivePrice(item, item.qty, uomId)
        const current = getItems().find(i => i.cartItemId === cartItemId)
        if (!price || !current) return
        const prices = price.kind === "fixed" ? price : { net: current.unit_price_net, gross: current.unit_price_gross }
        updateItem(cartItemId, {
            ...CartUtils.updateCartItemQuantity(current, current.qty, prices.net, prices.gross, taxRate),
            uom: uomId,
            uom_name: uomName,
        })
    }), [enqueue, getItems, products, fetchEffectivePrice, updateItem, taxRate])

    /**
     * Cambia la variante de una línea y conserva cantidad, unidad, descuento y especificaciones. Si otra
     * línea ya vende esa variante en la misma unidad, se suman (salvo fabricables: cada una es su trabajo).
     */
    const changeVariant = useCallback((cartItemId: string, variant: Product) => enqueue(async () => {
        const cart = getItems()
        const item = cart.find(i => i.cartItemId === cartItemId)
        if (!item || item.id === variant.id) return

        const canAdd = CartUtils.canAddToCart(variant)
        if (!canAdd.canAdd) {
            toast.error(canAdd.reason || "No se puede elegir esta variante")
            return
        }
        await preloadBom(variant)

        const categoryOf = (id?: number) => uoms.find(u => u.id === id)?.category
        const keepsUom = item.uom != null && (item.uom === variant.uom || (categoryOf(item.uom) != null && categoryOf(item.uom) === categoryOf(variant.uom)))
        const uom = keepsUom ? item.uom ?? 0 : variant.uom ?? 0
        const uomName = keepsUom ? item.uom_name : variant.uom_name
        const twin = variant.product_type === 'MANUFACTURABLE'
            ? undefined
            : cart.find(i => i.cartItemId !== cartItemId && i.id === variant.id && i.uom === uom)
        const qty = item.qty + (twin?.qty ?? 0)

        const check = await validateStock(cart
            .filter(i => i.cartItemId !== twin?.cartItemId)
            .map(i => i.cartItemId === cartItemId ? { ...variant, cartItemId, qty, uom } as CartItem : i))
        if (!check.valid) {
            toast.error(check.error)
            return
        }

        const price = await fetchEffectivePrice(variant, qty, uom)
        if (!price) return
        // Precio abierto: se conserva el ya ingresado, si lo había.
        const priced = twin ?? (Validation.isOpenPriceItem(item, products) ? item : null)
        const prices = price.kind === "fixed" ? price : { net: priced?.unit_price_net ?? 0, gross: priced?.unit_price_gross ?? 0 }
        const percentage = (twin ?? item).discount_percentage || 0
        const discount = Math.round(qty * prices.gross * percentage / 100)

        // Los materiales planificados salieron de la LdM de la otra variante.
        const specs = item.manufacturing_data && typeof item.manufacturing_data === 'object'
            ? { ...item.manufacturing_data, materials_draft: undefined, outsourced_draft: undefined }
            : undefined
        const next = {
            ...CartUtils.createCartItem(variant, qty, uom, uomName, prices.net, prices.gross, taxRate, percentage, discount, twin?.manufacturing_data ?? specs),
            boms: variant.boms,
            price_mode: price.kind === "open" ? "OPEN" as const : variant.price_mode,
            cartItemId: twin?.cartItemId ?? cartItemId,
        }
        updateItem(next.cartItemId, next)
        if (twin) removeItem(cartItemId)
        if (price.kind === "open" && !prices.gross) toast.info(`Ingrese el precio de ${variant.name}`)
        else toast.success(`Variante cambiada: ${variant.name}`)
    }), [enqueue, getItems, products, uoms, preloadBom, validateStock, fetchEffectivePrice, updateItem, removeItem, taxRate])

    // Remove from cart
    const removeFromCart = useCallback((cartItemId: string) => {
        const cart = getItems()
        const index = cart.findIndex(i => i.cartItemId === cartItemId)
        if (index < 0) return
        removeItem(cartItemId)
        setLastRemoved({ item: cart[index], index, rest: getItems() })
    }, [getItems, removeItem])

    /** Se puede deshacer mientras el carrito siga como quedó al quitar la línea. */
    const removed = lastRemoved?.rest === items ? lastRemoved : null
    const undoRemove = useCallback(() => {
        if (!removed || removed.rest !== getItems()) return
        setItems([...removed.rest.slice(0, removed.index), removed.item, ...removed.rest.slice(removed.index)])
    }, [removed, getItems, setItems])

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
        /** Quedan cambios esperando al servidor: todavía no se puede cobrar. */
        isUpdating: pendingChanges > 0,
        addProductToCart,
        updateQuantity,
        changeUom,
        changeVariant,
        removeFromCart,
        /** Producto recién quitado, mientras se pueda devolver con `undoRemove`. */
        removedName: removed?.item.name,
        undoRemove,
        clearCart,
        canCheckout,
        validateStock,
        confirmSellable,
        fetchEffectivePrice
    }
}
