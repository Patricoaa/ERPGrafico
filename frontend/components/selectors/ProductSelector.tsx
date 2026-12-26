"use client"

import { useState, useEffect, useRef } from "react"
import dynamic from "next/dynamic"
import { Check, Search, Loader2, Plus } from "lucide-react"
import { cn } from "@/lib/utils"
import { getEntityIcon } from "@/lib/entity-registry"
import { manufacturableBlockReason, manufacturingModeOf } from "@/lib/manufacturing-mode"
import { PricingUtils } from '@/lib/pricing-utils'
import { Button } from "@/components/ui/button"
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip"
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover"

import { useProductSearch, useSingleProduct } from "@/hooks/useProductSearch"

import { type Product, type ProductType } from "@/types/entities"
import type { BaseProduct } from "@/features/inventory"
import type { ProductInitialData } from "@/types/forms"
import { CardSkeleton, EmptyState, LabeledContainer, MoneyDisplay, Chip, SelectorTrigger } from '@/components/shared'
import { VariantSelectorModal } from './ProductGridPicker/VariantSelectorModal'

const ProductIcon = getEntityIcon('inventory.product')

// Lazy + direct import (not the feature barrel) to keep the selector free of
// the inventory feature graph until the user actually creates a product.
const ProductCreateDrawer = dynamic(
    () => import("@/features/inventory/components/ProductDrawer").then((m) => m.ProductDrawer),
    { ssr: false }
)

/** Las variantes se piden con los mismos filtros que el buscador. */
const VARIANT_PARAMS: Record<string, Record<string, string>> = {
    "false-false": {},
    "true-false": { can_be_sold: "true" },
    "false-true": { can_be_purchased: "true" },
    "true-true": { can_be_sold: "true", can_be_purchased: "true" },
}

interface ProductSelectorProps {
    value?: string | number | null
    onChange: (value: string | null) => void
    placeholder?: string
    productTypes?: ProductType[]
    disabled?: boolean
    restrictStock?: boolean
    excludeIds?: (string | number)[]
    canBePurchased?: boolean
    canBeSold?: boolean
    onSelect?: (product: Product) => void
    customFilter?: (product: Product) => boolean
    className?: string
    /** Al elegir un producto con variantes pide cuál. `false` solo donde se elige la plantilla (p. ej. la LdM que comparten). */
    shouldResolveVariants?: boolean
    label?: string
    error?: string
    required?: boolean
    variant?: 'standalone' | 'inline'
    /** Price shown in trigger and list: 'sale' = sale price incl. IVA, 'purchase' = net cost price. */
    context?: 'sale' | 'purchase'
    /** Shows a "+" button in the popover that opens the product create drawer. */
    creatable?: boolean
    /** Tooltip/aria label for the create button. Default: "Nuevo producto". */
    createLabel?: string
    /** Locks the product type in the create drawer. Defaults to the single entry of productTypes. */
    createType?: ProductType
    /** Fired after a product is created from this selector (in addition to onChange/onSelect). */
    onCreated?: (product: Product) => void
}

export function ProductSelector({
    value,
    onChange,
    placeholder = "Seleccionar...",
    productTypes,
    disabled = false,
    restrictStock = false,
    excludeIds = [],
    canBePurchased = false,
    canBeSold = false,
    onSelect,
    customFilter,
    className,
    shouldResolveVariants = true,
    label,
    error,
    required = false,
    variant = 'standalone',
    context = 'sale',
    creatable = false,
    createLabel = "Nuevo producto",
    createType,
    onCreated
}: ProductSelectorProps) {
    const showCost = context === 'purchase'
    const listPrice = (product: Product) => showCost
        ? Number(product.cost_price) || 0
        : Number(product.list_price_gross) || 0
    const resolvedCreateType = createType ?? (productTypes?.length === 1 ? productTypes[0] : undefined)
    const [open, setOpen] = useState(false)
    const [isCreateOpen, setIsCreateOpen] = useState(false)
    const [searchTerm, setSearchTerm] = useState("")
    const [displayLimit, setDisplayLimit] = useState(20)

    const shouldFetchProducts = open || searchTerm.length > 0
    const { products: fetchedProducts, loading: searchLoading } = useProductSearch({
        search: searchTerm,
        productTypes,
        limit: 200, // Preload more to allow local filtering
        canBePurchased,
        canBeSold,
    }, shouldFetchProducts)

    const { product: singleProduct } = useSingleProduct(value || null)
    const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)

    // Producto con variantes del que falta elegir una.
    const [templateToResolve, setTemplateToResolve] = useState<Product | null>(null)
    const triggerRef = useRef<HTMLButtonElement>(null)

    // Sync fetched single product to local state
    useEffect(() => {
        if (singleProduct && singleProduct.id.toString() === value?.toString()) {
            requestAnimationFrame(() => setSelectedProduct(singleProduct))
        } else if (!value) {
            requestAnimationFrame(() => setSelectedProduct(null))
        }
    }, [singleProduct, value])

    const excludedIds = new Set(excludeIds.filter(id => id !== null && id !== undefined).map(String))
    const filteredProducts = fetchedProducts.filter(p => !excludedIds.has(String(p.id)) && (!customFilter || customFilter(p)))

    // Load more entries when scrolling down
    const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
        const target = e.currentTarget
        if (target.scrollHeight - target.scrollTop <= target.clientHeight + 50) {
            if (displayLimit < filteredProducts.length) {
                setDisplayLimit(prev => prev + 20)
            }
        }
    }

    const getStockRestrictionReason = (product: Product) => {
        if (!restrictStock) return null

        if (product.product_type === 'STORABLE') {
            const available = product.qty_available || 0
            if (available <= 0) {
                return `Sin stock disponible (Stock: ${product.current_stock || 0}, Reservado: ${(product.current_stock || 0) - available})`
            }
        }

        // Same rule as the POS card (#402).
        return manufacturableBlockReason(product)
    }

    const isStockRestricted = (product: Product) => getStockRestrictionReason(product) !== null

    const handleSelect = (product: Product) => {
        if (isStockRestricted(product)) {
            return;
        }

        if (shouldResolveVariants && product.has_variants) {
            setTemplateToResolve(product)
            setOpen(false)
            return
        }

        onSelect?.(product)
        onChange(product.id.toString())
        setOpen(false)
        setSearchTerm("")
    }

    const handleVariantSelect = (picked: BaseProduct) => {
        const variant = picked as unknown as Product
        setSelectedProduct(variant)
        onChange(variant.id.toString())
        onSelect?.(variant)
        setSearchTerm("")
    }

    const handleCreated = (product: ProductInitialData) => {
        if (!product?.id) return
        const created = product as Product
        if (shouldResolveVariants && created.has_variants) {
            setTemplateToResolve(created)
            return
        }
        setSelectedProduct(created)
        onSelect?.(created)
        onCreated?.(created)
        onChange(created.id.toString())
    }

    const selectButton = (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <SelectorTrigger
                    ref={triggerRef}
                    hasValue={!!selectedProduct}
                    placeholder={placeholder}
                    variant={variant}
                    open={open}
                    disabled={disabled}
                    className={cn(variant === 'inline' ? className : "px-0")}
                    chevronClassName={cn(variant === 'inline' && "h-3 w-3")}
                >
                    <div className="flex items-center justify-between gap-1.5 min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                            <ProductIcon className={cn("h-3.5 w-3.5 shrink-0 text-primary", variant === 'inline' && "h-3 w-3")} />
                            <span className="text-sm text-foreground truncate">{selectedProduct?.name}</span>
                        </div>
                        <span className="text-xs text-muted-foreground tabular-nums shrink-0 pr-1 text-right">
                            {selectedProduct && PricingUtils.formatCurrency(listPrice(selectedProduct))}
                        </span>
                    </div>
                </SelectorTrigger>
            </PopoverTrigger>
            <PopoverContent className="w-[max(var(--radix-popover-trigger-width),22rem)] p-0 rounded-sm" align="start">
                <div className="p-2 flex items-center gap-2">
                    <div className="flex items-center px-3 border rounded-sm relative flex-1 min-w-0">
                        <Search className="mr-2 h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />
                        <input
                            className="flex h-control-md w-full bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground/60 disabled:cursor-not-allowed disabled:opacity-50"
                            placeholder="Buscar por nombre o código..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                        {searchLoading && (
                            <Loader2 className="h-4 w-4 animate-spin shrink-0 absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        )}
                    </div>
                    {creatable && (
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="icon"
                                        aria-label={createLabel}
                                        className="h-control-md w-9 shrink-0 border-dashed border-primary/50 text-primary hover:bg-primary/10 hover:border-primary"
                                        onClick={() => {
                                            setOpen(false)
                                            setIsCreateOpen(true)
                                        }}
                                        disabled={disabled}
                                    >
                                        <Plus className="h-4 w-4" />
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent><p>{createLabel}</p></TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                    )}
                </div>

                <div
                    className="max-h-[300px] overflow-y-auto w-full min-w-full"
                    onScroll={handleScroll}
                >
                    {searchLoading && filteredProducts.length === 0 ? (
                        <div className="p-2 space-y-2">
                            <CardSkeleton variant="compact" count={5} />
                        </div>
                    ) : filteredProducts.length === 0 ? (
                        <EmptyState context="inventory" variant="compact" title="No se encontraron productos" />
                    ) : (
                        filteredProducts.slice(0, displayLimit).map((product) => {
                            const hasStockChips = ['STORABLE', 'MANUFACTURABLE'].includes(product.product_type)
                            const hasMfgChip = manufacturingModeOf(product) !== null
                            const hasMetaChips = hasStockChips || hasMfgChip
                            return (
                                <div
                                    key={product.id}
                                    data-disabled={isStockRestricted(product)}
                                    className={cn(
                                        "relative mx-1 flex cursor-pointer select-none items-start rounded-sm px-2 py-1.5 outline-none hover:bg-accent hover:text-accent-foreground data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50",
                                        selectedProduct?.id === product.id && "bg-accent"
                                    )}
                                    onClick={() => handleSelect(product)}
                                >
                                    {isStockRestricted(product) ? (
                                        <TooltipProvider>
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <div className="absolute inset-0 z-10" />
                                                </TooltipTrigger>
                                                <TooltipContent>
                                                    <p className="text-xs">{getStockRestrictionReason(product)}</p>
                                                </TooltipContent>
                                            </Tooltip>
                                        </TooltipProvider>
                                    ) : null}
                                    <Check
                                        className={cn(
                                            "absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-primary opacity-0",
                                            selectedProduct?.id === product.id && "opacity-100"
                                        )}
                                    />
                                    <div className="flex flex-col gap-1 w-full min-w-0 ml-5">
                                        <div className="flex items-baseline justify-between gap-3 w-full min-w-0">
                                            <span className="text-xs font-medium text-foreground truncate text-left">
                                                {product.name}
                                            </span>
                                            {product.price_mode === "OPEN" && !showCost ? (
                                                <Chip intent="warning" size="xs" className="text-3xs h-4 px-1.5">Precio abierto</Chip>
                                            ) : (
                                                <span className="flex items-baseline gap-1 whitespace-nowrap">
                                                    <MoneyDisplay amount={listPrice(product)} inline showColor={false} className="text-2xs tabular-nums" />
                                                    <span className="text-3xs text-muted-foreground">{showCost ? "costo neto" : "IVA inc."}</span>
                                                </span>
                                            )}
                                        </div>
                                        {hasMetaChips && (
                                            <div className="flex gap-1 flex-wrap">
                                                {hasStockChips && (
                                                    <>
                                                        <Chip intent={(product.current_stock || 0) > 0 ? "success" : "destructive"} size="xs" className="text-3xs h-4 px-1.5">
                                                            Stock: {product.current_stock || 0}
                                                        </Chip>
                                                        <Chip intent={(product.qty_available || 0) > 0 ? "success" : "destructive"} size="xs" className="text-3xs h-4 px-1.5">
                                                            Disp: {product.qty_available || 0}
                                                        </Chip>
                                                    </>
                                                )}

                                                {manufacturingModeOf(product) === 'ADVANCED' ? (
                                                    <Chip intent="primary" size="xs" className="text-3xs h-4 px-1.5">
                                                        Fab: Taller
                                                    </Chip>
                                                ) : manufacturingModeOf(product) === 'EXPRESS' ? (
                                                    <Chip intent="warning" size="xs" className="text-3xs h-4 px-1.5">
                                                        Fab: Inmediata
                                                    </Chip>
                                                ) : null}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )
                        })
                    )}
                    {displayLimit < filteredProducts.length && (
                        <div className="p-2 text-3xs text-center text-muted-foreground border-t">
                            Mostrando {displayLimit} de {filteredProducts.length} productos. Scroll para ver más...
                        </div>
                    )}
                </div>
            </PopoverContent>
        </Popover>
    )

    return (
        <>
            {variant === 'standalone' ? (
                <LabeledContainer
                    label={label}
                    required={required}
                    error={error}
                    disabled={disabled}
                    className={className}
                >
                    {selectButton}
                </LabeledContainer>
            ) : (
                selectButton
            )}

            {creatable && isCreateOpen && (
                <ProductCreateDrawer
                    open={isCreateOpen}
                    onOpenChange={setIsCreateOpen}
                    lockedType={resolvedCreateType}
                    onCreated={handleCreated}
                    onSuccess={() => {}}
                />
            )}

            <VariantSelectorModal
                open={templateToResolve !== null}
                onOpenChange={(next) => { if (!next) setTemplateToResolve(null) }}
                product={templateToResolve as unknown as BaseProduct | null}
                onSelect={handleVariantSelect}
                context={context}
                excludeIds={excludeIds}
                variantBlockReason={(v) => isStockRestricted(v as unknown as Product) ? (v.has_active_bom ? "Sin insumos" : "Sin stock") : null}
                extraApiParams={VARIANT_PARAMS[`${canBeSold}-${canBePurchased}`]}
                // El foco vuelve al campo: en una fila editable, perderlo la da por terminada.
                onCloseAutoFocus={(event) => { event.preventDefault(); triggerRef.current?.focus() }}
            />
        </>
    )
}
