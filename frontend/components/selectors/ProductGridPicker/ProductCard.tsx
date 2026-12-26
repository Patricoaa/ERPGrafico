"use client"

// ProductGridPicker/ProductCard
// One card anatomy for every catalog context (POS, calculator, production):
// icon/photo strip → name · availability → price + action glyph.
// What the card says is decided by `getProductCardModel`; this file only draws it.

import { memo } from 'react'
import Image from 'next/image'
import { Ban, Boxes, ChevronRight, Clock, Factory, Heart, Layers, Minus, Package, Plus, Wrench, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatCurrency } from '@/lib/money'
import { resolveMediaUrl } from '@/lib/media-url'
import { Button } from '@/components/ui/button'
import { Chip, DynamicIcon, SelectionCheck } from '@/components/shared'
import { CardSurface, cardAnatomy } from '@/components/shared'
import type { BaseProduct } from '@/features/inventory'
import {
    getProductCardModel,
    type AvailabilityIcon,
    type AvailabilityTone,
    type CardAction,
} from './product-card-model'

export interface ProductCardProps {
    product: BaseProduct
    categoryName?: string
    categoryIcon?: string | null
    /** Stock override from the POS branch. */
    limit?: number
    isDisabled: boolean
    isSelected: boolean
    onProductClick: (product: BaseProduct) => void
    onToggleFavorite?: (productId: number) => void
    /** Replaces the default price amount. Returning null hides the price block (e.g. production picker). */
    priceRenderer?: (product: BaseProduct) => React.ReactNode
    /** Caption above the price. Defaults to "Venta c/IVA". */
    priceLabel?: string
}

const AVAILABILITY_ICONS: Record<AvailabilityIcon, typeof Package> = {
    stock: Package,
    service: Clock,
    manufacture: Factory,
    blocked: Ban,
}

// Same fallback as the product EntityCard (catalog): meaningful icon by product type when no image/category icon.
const TYPE_ICON: Record<string, LucideIcon> = {
    STORABLE: Boxes,
    SERVICE: Wrench,
    MANUFACTURABLE: Factory,
}

const TONE_TEXT: Record<AvailabilityTone, string> = {
    ok: 'text-success-text',
    neutral: 'text-muted-foreground',
    warning: 'text-warning-text',
    none: 'text-destructive',
}

const ACTION_ICONS: Record<CardAction, typeof Plus> = {
    add: Plus,
    configure: ChevronRight,
    unavailable: Minus,
}

function ProductCardComponent({
    product,
    categoryName,
    categoryIcon,
    limit,
    isDisabled,
    isSelected,
    onProductClick,
    onToggleFavorite,
    priceRenderer,
    priceLabel = 'Venta c/IVA',
}: ProductCardProps) {
    const model = getProductCardModel(product, { limit, isDisabled })
    const unavailable = model.isUnavailable
    const photo = resolveMediaUrl(product.image_thumbnail ?? product.image)
    const AvailabilityIconComponent = model.availability ? AVAILABILITY_ICONS[model.availability.icon] : null
    const ActionIcon = ACTION_ICONS[model.action]
    const customPrice = priceRenderer ? priceRenderer(product) : undefined
    const showPrice = !priceRenderer || customPrice != null
    const caption = model.price.kind === 'from' ? `${priceLabel} · desde` : priceLabel

    return (
        // The control is the name (stretched over the card), so the favorite heart is a sibling button and
        // never a button nested inside a `role="button"` (P2-22).
        <CardSurface
            pressable={!unavailable}
            selected={isSelected}
            unavailable={unavailable}
            className={cn(
                "relative h-full has-[[data-card-open]:focus-visible]:ring-2 has-[[data-card-open]:focus-visible]:ring-ring",
                !unavailable && "touch:active:scale-[0.98]"
            )}
        >
            <div className={cn("relative h-22 w-full shrink-0 overflow-hidden bg-muted", "touch:h-25", unavailable && "bg-muted/60")}>
                {photo ? (
                    <Image src={photo} alt="" fill sizes="(min-width: 1024px) 20vw, 40vw" className="object-cover" />
                ) : (
                    <div className="absolute inset-0 flex items-center justify-center">
                        {categoryIcon ? (
                            <DynamicIcon name={categoryIcon} className={cn("h-9 w-9", unavailable ? "text-muted-foreground/40" : "text-muted-foreground/60")} />
                        ) : (() => {
                            const TypeIcon = TYPE_ICON[product.product_type ?? ""] ?? Package
                            return <TypeIcon className={cn("h-9 w-9", unavailable ? "text-muted-foreground/40" : "text-muted-foreground/60")} />
                        })()}
                    </div>
                )}

                {categoryName && (
                    <Chip size="xs" className="absolute left-2 top-2 border border-border bg-background text-3xs font-normal">
                        {categoryName}
                    </Chip>
                )}

                {onToggleFavorite && (
                    <Button
                        type="button"
                        variant="ghost"
                        className={cn(
                            "absolute right-2 top-2 z-10 cursor-pointer rounded-full border border-border bg-background p-0 transition-colors hover:bg-background",
                            "h-control-xs w-7 touch:h-control-md touch:w-9",
                            product.is_favorite ? "text-destructive" : "text-muted-foreground hover:text-foreground"
                        )}
                        aria-pressed={Boolean(product.is_favorite)}
                        aria-label={product.is_favorite ? `Quitar ${product.name} de favoritos` : `Marcar ${product.name} como favorito`}
                        title={product.is_favorite ? "Quitar de favoritos" : "Marcar como favorito"}
                        onClick={(e) => {
                            e.stopPropagation()
                            onToggleFavorite(product.id)
                        }}
                    >
                        <Heart className={cn("h-3.5 w-3.5 touch:h-4.5 touch:w-4.5", product.is_favorite && "fill-current")} />
                    </Button>
                )}

                {model.variantChip && (
                    <Chip size="xs" icon={Layers} className="absolute bottom-2 left-2 border border-border bg-background">
                        {model.variantChip}
                    </Chip>
                )}

                {isSelected && <SelectionCheck />}
            </div>

            <div className={cn(cardAnatomy.body, "touch:pt-2.5")}>
                <h3 className={cn(cardAnatomy.title, "text-sm touch:text-base", unavailable && "text-muted-foreground")}>
                    <Button
                        type="button"
                        variant="link"
                        data-card-open
                        disabled={unavailable}
                        aria-pressed={isSelected}
                        className="h-auto min-h-0 w-full min-w-0 justify-start whitespace-normal p-0 text-left text-[length:inherit] font-[inherit] leading-[inherit] text-inherit after:absolute after:inset-0 after:content-[''] hover:no-underline focus-visible:no-underline focus-visible:ring-0 disabled:opacity-100"
                        onClick={() => onProductClick(product)}
                    >
                        {product.name}
                    </Button>
                </h3>

                {model.availability && AvailabilityIconComponent && (
                    <p className={cn("inline-flex min-w-0 items-center gap-1.5 text-xs font-medium", unavailable ? "text-muted-foreground" : TONE_TEXT[model.availability.tone])}>
                        <AvailabilityIconComponent className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        <span className="truncate">{model.availability.text}</span>
                    </p>
                )}

                <div className={cn(cardAnatomy.footer, "flex items-end justify-between gap-2")}>
                    {showPrice ? (
                        <div className="min-w-0">
                            <p className={cardAnatomy.caption}>{caption}</p>
                            {priceRenderer ? (
                                <div className="flex items-baseline">{customPrice}</div>
                            ) : model.price.kind === 'dynamic' ? (
                                <p className={cn("font-semibold", "text-sm touch:text-base", unavailable ? "text-muted-foreground" : "text-info")}>
                                    Precio abierto
                                </p>
                            ) : (
                                <p className="flex items-baseline gap-1">
                                    <span className={cn(cardAnatomy.amount, "touch:text-xl", unavailable && "text-muted-foreground")}>
                                        {formatCurrency(model.price.gross ?? 0)}
                                    </span>
                                    {model.price.unit && (
                                        <span className="text-2xs text-muted-foreground">/ {model.price.unit}</span>
                                    )}
                                </p>
                            )}
                        </div>
                    ) : <span />}
                    <ActionIcon
                        className={cn(
                            cardAnatomy.glyph,
                            unavailable ? "text-muted-foreground" : ""
                        )}
                        aria-hidden
                    />
                </div>
            </div>
        </CardSurface>
    )
}

export const ProductCard = memo(ProductCardComponent)
