"use client"

// Cart Component
// Shopping cart display with totals and actions

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { ShoppingCart, ChevronLeft, Users, Trash2, Undo2 } from 'lucide-react'
import {
    ActionConfirmModal, SummaryLineList,
    SummaryMenu, SummaryPanel, SummaryPanelHeader, SummaryTotal,
    type SummaryMenuItem,
} from '@/components/shared'
import { CartItem } from './CartItem'
import { CartCheckoutActions, CartSaleActions } from './CartActions'
import { GlobalDiscountRow, GLOBAL_DISCOUNT_ID } from './GlobalDiscountRow'
import { useCartFeedback } from '../hooks/useCartFeedback'
import { cartLineIds } from '../utils/cart-line-ids'
import { lineIssue } from '../utils/line-issue'
import { quantityText } from '@/lib/quantity'
import { formatCurrency } from "@/lib/money"
import { useVatRate } from '@/hooks/useVatRate'
import type { CartItem as CartItemType, Product, UoM, StockLimits } from '../types'
import { useSalesSettings } from '@/features/settings'

export interface PaymentDisplayItem {
    method: string
    amount: number
}

interface CartProps {
    items: CartItemType[]
    products: Product[]
    uoms: UoM[]
    limits: StockLimits
    totals: {
        total_gross: number
        total_net: number
        total_tax: number
        total_discount?: number
        total_gross_before_discount?: number
        line_discount_total?: number
        global_discount_total?: number
    }
    totalDiscountAmount?: number
    onTotalDiscountChange?: (amount: number) => void
    loading: boolean
    currentDraftId?: number | null
    saving?: boolean
    /** Hay cambios del carrito esperando al servidor: no se puede cobrar aún. */
    updating?: boolean
    canQuickSale: { allowed: boolean, reason: string }
    onItemQuantityChange: (cartItemId: string, qty: number) => void | Promise<void>
    onItemUomChange: (cartItemId: string, uomId: number, uomName: string) => void
    onItemRemove: (cartItemId: string) => void
    /** Producto recién quitado que todavía se puede devolver. */
    removedName?: string
    onUndoRemove?: () => void
    onItemChangeVariant?: (cartItemId: string) => void
    onOpenNumpad: (cartItemId: string | 'cart', field: 'qty' | 'price' | 'discount', currentValue: number) => void
    onQuickSale: () => void
    onWithdrawClick?: () => void
    onConfirmSale: () => void
    posMode?: 'SHOPPING' | 'CHECKOUT'
    // Checkout mode navigation
    onCheckoutBack?: () => void
    onCheckoutNext?: () => void | Promise<void>
    onCheckoutFinish?: () => void | Promise<void>
    onCancel?: () => void
    /** Libera el carrito para continuarlo en otro equipo (disponible en cualquier paso). */
    onHandoff?: () => void
    /** Vacía el carrito (con confirmación en el menú). */
    onClear?: () => void
    isLastStep?: boolean
    checkoutLoading?: boolean
    paymentMethod?: string | null
    paymentAmount?: number
    payments?: PaymentDisplayItem[]
}

/** Barra para devolver lo recién quitado (un producto o el descuento global). Dura hasta el siguiente cambio del carrito, no un tiempo fijo. */
function UndoRemoveBar({ name, onUndo }: { name: string, onUndo: () => void }) {
    return (
        <div className="flex shrink-0 items-center gap-3 bg-foreground px-3 py-1 text-sm text-background">
            <span className="min-w-0 flex-1 truncate">Quitaste {name}</span>
            <Button type="button" variant="ghost" id="cart-undo-remove" className="h-control-lg gap-2 px-3 font-black hover:bg-background/20 hover:text-background focus-visible:ring-background" aria-label={`Deshacer: devolver ${name}`} onClick={onUndo}>
                <Undo2 className="size-4" aria-hidden />
                Deshacer
            </Button>
        </div>
    )
}

/** Líneas en el cobro: solo lectura. */
function CheckoutLines({ items }: { items: CartItemType[] }) {
    return (
        <div role="region" aria-label="Productos del carrito" tabIndex={0} className="min-h-0 flex-1 overflow-auto px-3 py-1 outline-none scrollbar-thin focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50">
            <ul className="divide-y divide-border/60">
                {items.map(item => (
                    <li key={item.cartItemId} className="flex items-start justify-between gap-3 py-2">
                        <span className="min-w-0 text-base">
                            <span className="line-clamp-2">{item.name}</span>
                            <span className="block text-sm text-muted-foreground">
                                {quantityText(item.qty)} {item.uom_name} × <span className="font-mono tabular-nums">{formatCurrency(item.unit_price_gross)}</span>
                            </span>
                        </span>
                        <span className="shrink-0 font-mono text-base tabular-nums">{formatCurrency(item.total_gross)}</span>
                    </li>
                ))}
            </ul>
        </div>
    )
}

const EMPTY_CART = (
    <>
        <ShoppingCart className="size-12 text-muted-foreground/30" aria-hidden />
        <div className="space-y-1">
            <p className="text-lg font-bold tracking-tight text-muted-foreground">El carrito está vacío</p>
            <p className="mx-auto max-w-[280px] text-sm">Escanea un código de barras o toca un producto del catálogo para comenzar.</p>
        </div>
    </>
)

/** Primera línea que impide cada acción. */
function blockedLines(items: CartItemType[], limits: StockLimits): { quick: string | null, order: string | null } {
    const issues = items.flatMap(item => {
        const issue = lineIssue(item, limits[`cart_${item.cartItemId}`])
        return issue ? [{ id: item.cartItemId, blocksOrder: issue.blocksOrder }] : []
    })
    const order = issues.find(i => i.blocksOrder)?.id ?? null
    return { order, quick: order ?? issues[0]?.id ?? null }
}

/** Quitar el descuento global y devolverlo mientras los productos sigan iguales. El foco nunca se pierde. */
function useDiscountUndo(items: CartItemType[], amount: number, onChange?: (amount: number) => void) {
    const [removed, setRemoved] = useState<{ amount: number, items: CartItemType[] } | null>(null)
    const focusNext = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus())
    return {
        remove: () => {
            setRemoved({ amount, items })
            onChange?.(0)
            focusNext('cart-undo-remove')
        },
        undo: removed && amount === 0 && removed.items === items ? () => {
            setRemoved(null)
            onChange?.(removed.amount)
            focusNext(GLOBAL_DISCOUNT_ID)
        } : undefined,
    }
}

type CartTotals = CartProps['totals']

/** El descuento global no se repite aquí: tiene su propia línea justo encima. */
function breakdownOf(totals: CartTotals, rate: number) {
    const discounts = totals.line_discount_total || 0
    return [
        { label: 'Neto', value: formatCurrency(totals.total_net) },
        { label: `IVA ${rate}%`, value: formatCurrency(totals.total_tax) },
        ...(discounts > 0 ? [{ label: 'Desc. en productos', value: `-${formatCurrency(discounts)}` }] : []),
    ]
}

export function Cart({
    items,
    products,
    uoms,
    limits,
    totals,
    loading,
    saving,
    updating = false,
    canQuickSale,
    onItemQuantityChange,
    onItemUomChange,
    onItemRemove,
    removedName,
    onUndoRemove,
    onItemChangeVariant,
    onOpenNumpad,
    onQuickSale,
    onWithdrawClick,
    onConfirmSale,
    totalDiscountAmount = 0,
    onTotalDiscountChange,
    posMode = 'SHOPPING',
    onCheckoutBack,
    onCheckoutNext,
    onCheckoutFinish,
    onCancel,
    onHandoff,
    onClear,
    isLastStep = false,
    checkoutLoading = false,
}: CartProps) {
    const { rate } = useVatRate()
    const { canApplyLineDiscount, canApplyGlobalDiscount } = useSalesSettings()
    const [clearOpen, setClearOpen] = useState(false)
    const discountUndo = useDiscountUndo(items, totalDiscountAmount, onTotalDiscountChange)
    // Lo último que se quitó: sin cambios en los productos, el descuento es siempre posterior.
    const undo = discountUndo.undo ? { name: 'el descuento global', onUndo: discountUndo.undo } : removedName && onUndoRemove ? { name: removedName, onUndo: onUndoRemove } : null

    const isEmpty = items.length === 0
    const isCheckout = posMode === 'CHECKOUT'
    const canWithdraw = !!onWithdrawClick && !isEmpty && items.every(i => i.track_inventory)

    const menuItems: SummaryMenuItem[] = [
        {
            id: 'withdraw',
            label: 'Retiro de socio',
            icon: Users,
            hidden: !canWithdraw || isCheckout,
            onSelect: () => onWithdrawClick?.(),
        },
        {
            id: 'clear',
            label: 'Vaciar carrito',
            icon: Trash2,
            destructive: true,
            hidden: !onClear || isEmpty || isCheckout,
            onSelect: () => setClearOpen(true),
        },
    ]

    const feedbackRef = useCartFeedback(items, totals.total_gross, totalDiscountAmount)
    const blocked = blockedLines(items, limits)
    /** Nada que cobrar ni ceder, o cambios que el servidor aún no confirma. */
    const notReady = loading || updating || isEmpty
    const handoffDisabled = notReady || checkoutLoading

    /** Al quitar una línea el foco pasa a la que ocupa su lugar; sin líneas, a «Deshacer». */
    const handleRemove = (cartItemId: string) => {
        const index = items.findIndex(i => i.cartItemId === cartItemId)
        const next = items[index + 1] ?? items[index - 1]
        onItemRemove(cartItemId)
        requestAnimationFrame(() => document.getElementById(next ? cartLineIds(next.cartItemId).remove : 'cart-undo-remove')?.focus())
    }

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <p ref={feedbackRef} role="status" className="sr-only" />
            <SummaryPanel label="Carrito">
                <SummaryPanelHeader
                    title="Carrito"
                    count={items.length}
                    leading={isCheckout ? (
                        <>
                            <h2 className="sr-only">Carrito</h2>
                            <Button type="button" variant="ghost" className="h-control-touch gap-1 px-2 text-sm font-semibold text-muted-foreground" onClick={onCancel} disabled={checkoutLoading}>
                                <ChevronLeft className="size-5" aria-hidden />
                                Editar carrito
                            </Button>
                        </>
                    ) : undefined}
                    menu={<SummaryMenu items={menuItems} label="Opciones del carrito" singleAsIcon />}
                />

                {isCheckout ? <CheckoutLines items={items} /> : (
                    <SummaryLineList isEmpty={isEmpty} empty={EMPTY_CART}>
                        {items.map((item) => (
                            <CartItem
                                key={item.cartItemId}
                                item={item}
                                originalProduct={products.find(p => p.id === item.id)}
                                uoms={uoms}
                                maxQty={limits[`cart_${item.cartItemId}`]}
                                onQuantityChange={onItemQuantityChange}
                                onUomChange={onItemUomChange}
                                onRemove={handleRemove}
                                onChangeVariant={onItemChangeVariant}
                                onOpenNumpad={onOpenNumpad}
                                showLineDiscount={canApplyLineDiscount}
                            />
                        ))}
                    </SummaryLineList>
                )}

                {!isEmpty && (
                    <GlobalDiscountRow
                        amount={totalDiscountAmount}
                        editable={canApplyGlobalDiscount && !isCheckout}
                        onEdit={() => onOpenNumpad('cart', 'discount', totalDiscountAmount)}
                        onRemove={discountUndo.remove}
                    />
                )}

                {undo && !isCheckout && <UndoRemoveBar name={undo.name} onUndo={undo.onUndo} />}

                <SummaryTotal total={formatCurrency(totals.total_gross)} breakdown={breakdownOf(totals, rate)} />

                {isCheckout ? (
                    <CartCheckoutActions
                        isLastStep={isLastStep}
                        loading={checkoutLoading}
                        handoffDisabled={handoffDisabled}
                        onBack={onCheckoutBack}
                        onNext={onCheckoutNext}
                        onFinish={onCheckoutFinish}
                        onHandoff={onHandoff}
                    />
                ) : (
                    <CartSaleActions
                        quickBlockedBy={blocked.quick}
                        orderBlockedBy={blocked.order}
                        quickHint={!isEmpty && !blocked.quick && !canQuickSale.allowed ? canQuickSale.reason : undefined}
                        busy={notReady || !!saving}
                        processing={loading || !!saving}
                        handoffDisabled={handoffDisabled}
                        onQuickSale={onQuickSale}
                        onConfirmSale={onConfirmSale}
                        onHandoff={onHandoff}
                    />
                )}
            </SummaryPanel>

            <ActionConfirmModal
                open={clearOpen}
                onOpenChange={setClearOpen}
                title="Vaciar carrito"
                description="Se quitarán todos los productos del carrito."
                confirmText="Vaciar"
                variant="destructive"
                onConfirm={() => { onClear?.(); setClearOpen(false) }}
            />
        </div>
    )
}
