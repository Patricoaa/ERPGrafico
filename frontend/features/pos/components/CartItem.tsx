"use client"

import { memo } from 'react'
import { ChevronDown, CircleAlert, Layers, Percent, Tag, Trash2 } from 'lucide-react'
import { Button } from "@/components/ui/button"
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { IconButton, QuantityStepper, SummaryLine, SummaryMenu, type SummaryMenuItem } from "@/components/shared"
import { cn } from '@/lib/utils'
import { formatCurrency } from "@/lib/money"
import { useTouchMode } from '@/hooks/useTouchMode'
import type { CartItem as CartItemType, Product, UoM } from '../types'
import { isOpenPriceItem } from '../utils/effectivePrice'
import { lineIssue, type LineIssue } from '../utils/line-issue'
import { cartLineIds } from '../utils/cart-line-ids'

interface CartItemProps {
    item: CartItemType
    originalProduct?: Product
    uoms: UoM[]
    maxQty?: number
    onQuantityChange: (cartItemId: string, qty: number) => void | Promise<void>
    onUomChange: (cartItemId: string, uomId: number, uomName: string) => void
    onRemove: (cartItemId: string) => void
    /** Solo en líneas que son una variante. */
    onChangeVariant?: (cartItemId: string) => void
    onOpenNumpad: (cartItemId: string, field: 'qty' | 'price' | 'discount', currentValue: number) => void
    showLineDiscount?: boolean
}

/** Unidades en que se vende el producto: las suyas o, si no las trae, las de la misma categoría. */
function saleUomsOf(item: CartItemType, product: Product | undefined, uoms: UoM[]): { id: number, name: string }[] {
    const own = product?.available_uoms?.length ? product.available_uoms : item.available_uoms
    if (own?.length) return own
    const category = uoms.find(u => u.id === item.uom)?.category
    return uoms.filter(u => u.category === category)
}

function LineUom({ item, options, onUomChange }: { item: CartItemType, options: { id: number, name: string }[], onUomChange: CartItemProps['onUomChange'] }) {
    if (options.length < 2) return <span className="min-w-24 px-3 text-sm @max-[29rem]:min-w-0 @max-[29rem]:px-2">{item.uom_name}</span>
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="outline"
                    type="button"
                    className="h-control-lg min-w-24 justify-between gap-1 rounded-sm border-foreground/50 px-3 text-sm font-medium text-foreground @max-[29rem]:min-w-0 @max-[29rem]:px-2"
                    aria-label={`Unidad de ${item.name}: ${item.uom_name}. Cambiar`}
                >
                    {item.uom_name}
                    <ChevronDown className="size-4 text-muted-foreground @max-[22rem]:hidden" aria-hidden />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-48">
                <DropdownMenuRadioGroup
                    value={String(item.uom)}
                    onValueChange={value => {
                        const next = options.find(u => String(u.id) === value)
                        if (next && next.id !== item.uom) onUomChange(item.cartItemId, next.id, next.name)
                    }}
                >
                    {options.map(uom => (
                        <DropdownMenuRadioItem key={uom.id} value={String(uom.id)} className="h-control-touch text-base">
                            {uom.name}
                        </DropdownMenuRadioItem>
                    ))}
                </DropdownMenuRadioGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}

/** Aviso de la línea y, si tiene arreglo aquí mismo, el botón que lo aplica. */
function LineNote({ issue, ids, fix }: { issue: LineIssue, ids: ReturnType<typeof cartLineIds>, fix: { label: string, run: () => void } | null }) {
    const urgent = issue.blocksOrder
    return (
        <div className={cn("flex items-center gap-2 text-sm", urgent ? "text-foreground" : "text-muted-foreground")}>
            {urgent && <CircleAlert className={cn("size-5 shrink-0", issue.kind === 'stock' ? "text-destructive-text" : "text-warning-text")} aria-hidden />}
            <p id={ids.note} className="min-w-0 flex-1">{issue.message}</p>
            {fix && (
                <Button type="button" variant="outline" id={ids.fix} className="h-control-lg rounded-sm border-foreground/50 px-3 text-sm font-semibold" aria-describedby={ids.note} onClick={fix.run}>
                    {fix.label}
                </Button>
            )}
        </div>
    )
}

function CartItemComponent({
    item,
    originalProduct,
    uoms,
    maxQty,
    onQuantityChange,
    onUomChange,
    onRemove,
    onChangeVariant,
    onOpenNumpad,
    showLineDiscount,
}: CartItemProps) {
    const { isTouchMode } = useTouchMode()
    const ids = cartLineIds(item.cartItemId)
    const issue = lineIssue(item, maxQty)
    const openPrice = isOpenPriceItem(item, originalProduct ? [originalProduct] : [])
    const discount = item.discount_amount || 0

    const editPrice = () => onOpenNumpad(item.cartItemId, 'price', item.unit_price_gross || 0)
    const editDiscount = () => onOpenNumpad(item.cartItemId, 'discount', discount)

    const menuItems: SummaryMenuItem[] = [
        {
            id: 'discount',
            label: discount > 0 ? 'Editar descuento' : 'Agregar descuento',
            icon: Percent,
            hidden: !showLineDiscount,
            detail: discount > 0 ? `-${formatCurrency(discount)}` : undefined,
            onSelect: editDiscount,
        },
        { id: 'price', label: 'Cambiar precio', icon: Tag, hidden: !openPrice, onSelect: editPrice },
        {
            id: 'variant',
            label: 'Cambiar variante',
            icon: Layers,
            hidden: !onChangeVariant || item.parent_template == null,
            onSelect: () => onChangeVariant?.(item.cartItemId),
        },
    ]

    let fix: { label: string, run: () => void } | null = null
    if (issue?.kind === 'price' && openPrice) fix = { label: 'Poner precio', run: editPrice }
    if (issue?.kind === 'stock' && maxQty) {
        fix = {
            label: `Dejar en ${maxQty}`,
            run: () => {
                document.getElementById(ids.quantity)?.focus() // este botón desaparece al corregir
                void onQuantityChange(item.cartItemId, maxQty)
            },
        }
    }

    return (
        <SummaryLine
            id={ids.line}
            name={item.name}
            total={issue?.kind === 'price' ? 'Sin precio' : formatCurrency(item.total_gross)}
            unit={issue?.kind === 'price' ? undefined : formatCurrency(item.unit_price_gross)}
            stepper={
                <QuantityStepper
                    id={ids.quantity}
                    value={item.qty}
                    label={item.name}
                    max={maxQty !== undefined && Number.isFinite(maxQty) ? maxQty : undefined}
                    invalid={issue?.kind === 'stock'}
                    describedBy={issue ? ids.note : undefined}
                    onChange={quantity => onQuantityChange(item.cartItemId, quantity)}
                    onEdit={isTouchMode ? quantity => onOpenNumpad(item.cartItemId, 'qty', quantity) : undefined}
                />
            }
            uom={<LineUom item={item} options={saleUomsOf(item, originalProduct, uoms)} onUomChange={onUomChange} />}
            badges={discount > 0 && (
                <span className="whitespace-nowrap">Desc. <span className="font-mono tabular-nums text-foreground">-{formatCurrency(discount)}</span></span>
            )}
            actions={
                <>
                    <SummaryMenu compact items={menuItems} label={`Opciones de ${item.name}`} />
                    <IconButton
                        id={ids.remove}
                        className="size-control-lg text-muted-foreground hover:scale-100 hover:text-destructive-text"
                        onClick={() => onRemove(item.cartItemId)}
                        aria-label={`Quitar ${item.name} del carrito`}
                    >
                        <Trash2 className="size-5" aria-hidden />
                    </IconButton>
                </>
            }
            note={issue && <LineNote issue={issue} ids={ids} fix={fix} />}
        />
    )
}

export const CartItem = memo(CartItemComponent)
