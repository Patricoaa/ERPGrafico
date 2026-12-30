"use client"

import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Check, ChevronLeft, ChevronRight, Share2, ShoppingCart, Zap } from 'lucide-react'
import { SummaryActionRow, SummaryActions } from '@/components/shared'
import { cn } from '@/lib/utils'
import { cartLineIds, focusCartLine } from '../utils/cart-line-ids'

const ACTION_BUTTON = "h-auto min-h-(--control-h-touch) gap-2 whitespace-normal rounded-sm border-foreground/50 px-2 py-2 text-base font-bold leading-tight"
const PRIMARY_BUTTON = "h-16 gap-2 rounded-sm text-lg font-black"
const PRIMARY_COLOR = "bg-primary text-primary-foreground hover:bg-primary/90"
const BLOCKED = "border border-dashed border-foreground/50 bg-muted text-muted-foreground shadow-none hover:bg-muted hover:text-muted-foreground"

export function HandoffButton({ onClick, disabled }: { onClick?: () => void, disabled: boolean }) {
    return (
        <Button type="button" variant="outline" className={ACTION_BUTTON} disabled={disabled || !onClick} onClick={onClick}>
            <Share2 className="size-5" aria-hidden />
            Continuar en otro equipo
        </Button>
    )
}

interface SaleButtonProps {
    id: string
    primary: boolean
    /** Línea que impide la acción: el botón se atenúa y, en vez de ejecutarla, lleva a esa línea. */
    blockedBy: string | null
    disabled: boolean
    onClick: () => void
    children: ReactNode
}

function SaleButton({ id, primary, blockedBy, disabled, onClick, children }: SaleButtonProps) {
    return (
        <Button
            type="button"
            id={id}
            variant={primary ? "default" : "outline"}
            className={cn(primary ? [PRIMARY_BUTTON, PRIMARY_COLOR, "w-full"] : ACTION_BUTTON, blockedBy && BLOCKED)}
            disabled={disabled}
            aria-describedby={blockedBy ? cartLineIds(blockedBy).note : undefined}
            onClick={blockedBy ? () => focusCartLine(blockedBy) : onClick}
        >
            {children}
        </Button>
    )
}

interface CartSaleActionsProps {
    /** Líneas que impiden cada acción (`null`: ninguna). */
    quickBlockedBy: string | null
    orderBlockedBy: string | null
    /** Motivo que no pertenece a una línea (p. ej. sin cliente por defecto). */
    quickHint?: string
    busy: boolean
    processing: boolean
    handoffDisabled: boolean
    onQuickSale: () => void
    onConfirmSale: () => void
    onHandoff?: () => void
}

/** Pie de la venta. La acción principal es la que se puede usar: con fabricación, «Configurar pedido». */
export function CartSaleActions({
    quickBlockedBy, orderBlockedBy, quickHint, busy, processing, handoffDisabled, onQuickSale, onConfirmSale, onHandoff,
}: CartSaleActionsProps) {
    const orderFirst = quickBlockedBy !== null && orderBlockedBy === null
    const quick = (
        <SaleButton id="quick-sale-btn" primary={!orderFirst} blockedBy={quickBlockedBy} disabled={busy || !!quickHint} onClick={onQuickSale}>
            <Zap className={orderFirst ? "size-5" : "size-6"} aria-hidden />
            {orderFirst ? 'Venta rápida' : 'Venta rápida · Boleta'}
        </SaleButton>
    )
    const order = (
        <SaleButton id="confirm-sale-btn" primary={orderFirst} blockedBy={orderBlockedBy} disabled={busy} onClick={onConfirmSale}>
            <ShoppingCart className={orderFirst ? "size-6" : "size-5"} aria-hidden />
            {processing ? 'Procesando…' : 'Configurar pedido'}
        </SaleButton>
    )
    return (
        <SummaryActions hint={quickHint}>
            {orderFirst ? order : quick}
            <SummaryActionRow>
                {orderFirst ? quick : order}
                <HandoffButton onClick={onHandoff} disabled={handoffDisabled} />
            </SummaryActionRow>
        </SummaryActions>
    )
}

interface CartCheckoutActionsProps {
    isLastStep: boolean
    loading: boolean
    handoffDisabled: boolean
    onBack?: () => void
    onNext?: () => void | Promise<void>
    onFinish?: () => void | Promise<void>
    onHandoff?: () => void
}

export function CartCheckoutActions({ isLastStep, loading, handoffDisabled, onBack, onNext, onFinish, onHandoff }: CartCheckoutActionsProps) {
    return (
        <SummaryActions>
            <HandoffButton onClick={onHandoff} disabled={handoffDisabled} />
            <SummaryActionRow ratio="1:2">
                <Button type="button" variant="outline" className={cn(PRIMARY_BUTTON, "border-foreground/50")} onClick={onBack} disabled={loading}>
                    <ChevronLeft className="size-6" aria-hidden />
                    Atrás
                </Button>
                {!isLastStep ? (
                    <Button type="button" className={cn(PRIMARY_BUTTON, PRIMARY_COLOR)} onClick={onNext} disabled={loading}>
                        Siguiente
                        <ChevronRight className="size-6" aria-hidden />
                    </Button>
                ) : (
                    <Button type="button" className={cn(PRIMARY_BUTTON, "bg-success text-success-foreground hover:bg-success/90")} onClick={onFinish} disabled={loading}>
                        <Check className="size-6" aria-hidden />
                        Finalizar venta
                    </Button>
                )}
            </SummaryActionRow>
        </SummaryActions>
    )
}
