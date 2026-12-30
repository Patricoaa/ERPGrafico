"use client"

// useCart Hook
// Manages cart operations with stock validation and pricing

import { useCallback, useState } from 'react'
import { usePOS } from '../contexts/POSProvider'
import type { CartValidationResult, Product, CartItem } from '../types'
import { toast } from 'sonner'
import * as CartUtils from '../utils/cart-utils'
import * as Validation from '../utils/validation'
import * as StockCalculator from '../utils/stock-calculator'
import * as BOMResolver from '../utils/bom-resolver'
import { posApi } from '../api/posApi'
import { useOperatorGate } from '../operator'
import { useVatRate } from '@/hooks/useVatRate'
import { netFromGross } from '@/lib/vat'
import { showApiError } from '@/lib/errors'
import { parseEffectivePrice, type EffectivePrice } from '../utils/effectivePrice'
import { useCartSync, type CartCheck } from './useCartSync'

/** Por qué el servidor no acepta el carrito, o `null` si lo acepta. */
function rejectionReason({ valid, unsellable, shortages }: CartValidationResult): string | null {
    if (valid) return null
    if (unsellable.length > 0) return unsellable[0].reason
    const [first] = shortages
    return `Stock insuficiente para ${first.component_name}. Necesario: ${first.required_qty}, Disponible: ${first.available_qty}`
}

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
    const { rate, multiplier } = useVatRate()
    const taxRate = rate / 100

    const [lastRemoved, setLastRemoved] = useState<{ item: CartItem, index: number, rest: CartItem[], confirmedQty?: number } | null>(null)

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
    // El servidor decide (ADR-0237, fase 2, y ADR-0274); el cálculo del cliente es el respaldo si falla la
    // red o el servidor no responde, y para los límites instantáneos de cada línea.
    const checkLocalStock = useCallback((projectedItems: CartItem[]) => (
        StockCalculator.validateStock(projectedItems, products, calculateConsumption, fetchComponentData)
    ), [products, calculateConsumption, fetchComponentData])

    const requestValidation = useCallback(async (cart: CartItem[], priced?: ReadonlySet<string>) => posApi.validateCart(
        cart.map(i => ({
            product_id: i.id,
            quantity: i.qty,
            uom_id: i.uom ?? null,
            ...(priced?.has(i.cartItemId) && { with_price: true }),
        })),
        currentDraftId,
    ), [currentDraftId])

    const validateStock = useCallback(async (projectedItems: CartItem[]) => {
        try {
            const error = rejectionReason(await requestValidation(projectedItems))
            return error === null ? { valid: true } : { valid: false, error }
        } catch {
            return checkLocalStock(projectedItems)
        }
    }, [requestValidation, checkLocalStock])

    // Precio efectivo (ADR-0163): fijo, abierto (se pide en la venta) o null si falló; sin respaldo.
    const requestPrice = useCallback(async (product: Product | CartItem, quantity: number, uomId: number) => (
        parseEffectivePrice(await posApi.getEffectiveSalePrice({
            product_id: product.id.toString(),
            quantity: quantity.toString(),
            uom_id: uomId.toString(),
        }))
    ), [])

    const fetchEffectivePrice = useCallback(async (
        product: Product | CartItem,
        quantity: number,
        uomId: number
    ): Promise<EffectivePrice | null> => {
        try {
            return await requestPrice(product, quantity, uomId)
        } catch (error) {
            showApiError(error, "No se pudo obtener el precio.")
            return null
        }
    }, [requestPrice])

    /** Stock del carrito y precio de `changed` en una petición; sin ella, el cálculo local y un precio por línea. */
    const checkCart = useCallback(async (cart: CartItem[], changed: ReadonlySet<string>, onlyLowers: boolean): Promise<CartCheck> => {
        // Precio abierto: se conserva el ingresado.
        const priced = new Set(cart.filter(i => changed.has(i.cartItemId) && !Validation.isOpenPriceItem(i, products)).map(i => i.cartItemId))
        const refuse = (message?: string): CartCheck => ({ ok: false, report: () => { toast.error(message) } })
        const prices = new Map<string, EffectivePrice>()

        const result = await requestValidation(cart, priced).catch(() => null)
        if (result) {
            const reason = rejectionReason(result)
            if (reason !== null && !onlyLowers) return refuse(reason)
        } else if (!onlyLowers) {
            const local = await checkLocalStock(cart)
            if (!local.valid) return refuse(local.error)
        }
        try {
            for (const row of result?.prices ?? []) {
                if (row.error) return refuse(row.error)
                prices.set(cart[row.line].cartItemId, parseEffectivePrice(row))
            }
            const missing = cart.filter(i => priced.has(i.cartItemId) && !prices.has(i.cartItemId))
            await Promise.all(missing.map(async i => {
                prices.set(i.cartItemId, await requestPrice(i, i.qty, i.uom ?? 0))
            }))
        } catch (error) {
            return { ok: false, report: () => { showApiError(error, "No se pudo obtener el precio.") } }
        }
        return { ok: true, prices }
    }, [products, requestValidation, checkLocalStock, requestPrice])

    const { isSyncing, push, exclusive, whenFree, confirmedQty } = useCartSync({ checkCart, taxRate })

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

        await whenFree()
        // La LdM solo alimenta el cálculo local de límites: no retrasa la línea.
        preloadBom(product).catch(() => undefined)

        // Cada fabricable es su propio trabajo: no se suma a otra línea.
        const existing = product.product_type === 'MANUFACTURABLE' ? undefined : getItems().find(i => i.id === product.id)
        if (existing) {
            const qty = existing.qty + 1
            updateItem(existing.cartItemId, CartUtils.updateCartItemQuantity(existing, qty, existing.unit_price_net, existing.unit_price_gross, taxRate))
            toast.success(`Cantidad actualizada: ${product.name}`)
            await push({ cartItemId: existing.cartItemId, qty }, existing.qty)
            return
        }

        const isOpenPrice = product.price_mode === 'OPEN'
        // Provisional: el precio del catálogo, hasta que el servidor confirme el de esta cantidad.
        const gross = isOpenPrice ? 0 : Number(product.effective_price ?? product.list_price_gross) || 0
        const uom = product.uom || 0
        const line = CartUtils.createCartItem(
            product, 1, uom, product.uom_name || uoms.find(u => u.id === uom)?.name,
            netFromGross(gross, multiplier), gross, taxRate, 0, 0, manufacturingData,
        )
        addItem(line)
        if (isOpenPrice) toast.info(`Ingrese el precio de ${product.name}`)
        else toast.success(`Agregado al carrito: ${product.name}`)
        await push({ cartItemId: line.cartItemId, qty: 1 }, 0)
    }, [whenFree, getItems, preloadBom, addItem, updateItem, push, uoms, currentDraftId, ensureOperator, taxRate, multiplier])

    // Update quantity
    const updateQuantity = useCallback(async (cartItemId: string, qty: number | string) => {
        await whenFree()
        const line = getItems().find(i => i.cartItemId === cartItemId)
        if (!line) return
        const newQty = Validation.validateQuantity(qty)
        updateItem(cartItemId, CartUtils.updateCartItemQuantity(line, newQty, line.unit_price_net, line.unit_price_gross, taxRate))
        await push({ cartItemId, qty: newQty }, line.qty, { supersede: true })
    }, [whenFree, getItems, updateItem, push, taxRate])

    /** Cambia la unidad de una línea; conserva cantidad y porcentaje de descuento. */
    const changeUom = useCallback((cartItemId: string, uomId: number, uomName: string) => exclusive(async () => {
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
    }), [exclusive, getItems, products, fetchEffectivePrice, updateItem, taxRate])

    /**
     * Cambia la variante de una línea y conserva cantidad, unidad, descuento y especificaciones. Si otra
     * línea ya vende esa variante en la misma unidad, se suman (salvo fabricables: cada una es su trabajo).
     */
    const changeVariant = useCallback((cartItemId: string, variant: Product) => exclusive(async () => {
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
    }), [exclusive, getItems, products, uoms, preloadBom, validateStock, fetchEffectivePrice, updateItem, removeItem, taxRate])

    // Remove from cart
    const removeFromCart = useCallback((cartItemId: string) => {
        const cart = getItems()
        const index = cart.findIndex(i => i.cartItemId === cartItemId)
        if (index < 0) return
        removeItem(cartItemId)
        setLastRemoved({ item: cart[index], index, rest: getItems(), confirmedQty: confirmedQty(cartItemId) })
    }, [getItems, removeItem, confirmedQty])

    /** Se puede deshacer mientras el carrito siga como quedó al quitar la línea. */
    const removed = lastRemoved?.rest === items ? lastRemoved : null
    const undoRemove = useCallback(() => {
        if (!removed || removed.rest !== getItems()) return
        setItems([...removed.rest.slice(0, removed.index), removed.item, ...removed.rest.slice(removed.index)])
        // Se quitó antes de que el servidor la confirmara: vuelve a consultarse.
        if (removed.confirmedQty !== undefined) {
            void push({ cartItemId: removed.item.cartItemId, qty: removed.item.qty }, removed.confirmedQty, { supersede: true })
        }
    }, [removed, getItems, setItems, push])

    // Validate checkout ready
    /** Antes de cobrar: el servidor confirma que todo se puede vender. Sin respuesta, no se cobra. */
    const confirmSellable = useCallback(async (): Promise<boolean> => {
        try {
            const { unsellable } = await requestValidation(items)
            if (unsellable.length === 0) return true
            toast.error(unsellable[0].reason, { description: "Quítalo del carrito antes de cobrar." })
        } catch (error) {
            showApiError(error, "No se pudo comprobar el carrito. No cobres todavía e inténtalo de nuevo.")
        }
        return false
    }, [items, requestValidation])

    const canCheckout = useCallback(() => {
        return Validation.validateCheckoutReady(items, products)
    }, [items, products])

    return {
        items,
        totals,
        /** Quedan cambios esperando al servidor: todavía no se puede cobrar. */
        isUpdating: isSyncing,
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
