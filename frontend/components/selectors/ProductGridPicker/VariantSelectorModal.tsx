"use client"

// Único selector de variantes (#851): POS, ventas, compras, conteos, LdM y OT.
// Con dos atributos muestra una tabla; si no, una lista con buscador.

/** Desde esta cantidad de variantes se muestra el buscador. */
const SEARCH_THRESHOLD = 8

import React, { useEffect, useMemo, useState } from "react"
import Image from "next/image"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Package, ChevronRight, Search } from "lucide-react"
import { formatCurrency } from "@/lib/money"
import { cn } from "@/lib/utils"
import { BaseModal, Chip, DynamicIcon, EmptyState } from '@/components/shared'
import { resolveMediaUrl } from '@/lib/media-url'
import type { BaseProduct, ProductCategory } from '@/features/inventory'
import { useVariants } from '@/hooks/useVariants'
import { PRODUCT_TYPE_ICON } from './productTypeIcon'
import { variantMatrix } from './variantMatrix'

export interface VariantSelectorModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    product: BaseProduct | null
    onSelect: (variant: BaseProduct) => void
    /** Por qué no se puede elegir una variante (se muestra en ella), o `null`. `limit` es lo que dio `getVariantLimit`. */
    variantBlockReason?: (variant: BaseProduct, limit?: number) => string | null
    /** Variante ya elegida, al cambiarla por otra: se marca como actual. */
    currentVariantId?: number | null
    /** Function to get dynamic limit/stock display for a variant. Returns number or undefined. */
    getVariantLimit?: (variant: BaseProduct) => Promise<number | undefined>
    /** Extra params to pass to the variant fetch API (e.g. pos_session_id) */
    extraApiParams?: Record<string, string | number | boolean>
    /** Catálogo de categorías: la imagen ausente hereda el icono de la categoría del producto. */
    categories?: ProductCategory[]
    /** Monto que se muestra: `sale` = precio c/IVA; `purchase` = costo neto. */
    context?: 'sale' | 'purchase'
    /** Variantes que no se ofrecen (p. ej. las que ya están en el conteo). */
    excludeIds?: ReadonlyArray<string | number>
    onCloseAutoFocus?: (event: Event) => void
}

export function VariantSelectorModal({
    open,
    onOpenChange,
    product,
    onSelect,
    variantBlockReason = () => null,
    currentVariantId,
    getVariantLimit,
    extraApiParams,
    categories = [],
    context = 'sale',
    excludeIds,
    onCloseAutoFocus,
}: VariantSelectorModalProps) {
    const [variantLimits, setVariantLimits] = useState<Record<number, number>>({})
    const [query, setQuery] = useState("")

    const { variants: listed, isLoading: loading } = useVariants({
        productId: product?.id,
        enabled: open && !!product?.id,
        extraParams: extraApiParams
    })

    const excludedKey = (excludeIds ?? []).map(String).join(',')
    const variants = useMemo(() => {
        const excluded = new Set(excludedKey.split(','))
        return listed.filter(v => !excluded.has(String(v.id)))
    }, [listed, excludedKey])
    const matrix = useMemo(() => variantMatrix(variants), [variants])

    // Resolve dynamic limits asynchronously
    useEffect(() => {
        let active = true
        const updateVariantLimits = async () => {
            if (variants.length === 0 || !getVariantLimit) return
            const newLimits: Record<number, number> = {}
            for (const v of variants) {
                const max = await getVariantLimit(v)
                if (max !== undefined) {
                    newLimits[v.id] = max
                }
            }
            if (active) setVariantLimits(newLimits)
        }
        updateVariantLimits()
        return () => { active = false }
    }, [variants, getVariantLimit])

    const variantLabel = (v: BaseProduct) => v.variant_display_name || v.name

    // Icono de la categoría del producto: sirve de imagen cuando la variante no tiene foto.
    const categoryIcon = useMemo(() => {
        if (!product) return undefined
        const own = typeof product.category === 'object' && product.category !== null ? product.category.icon : undefined
        if (own?.trim()) return own.trim()
        const categoryId = typeof product.category === 'object' && product.category !== null ? product.category.id : product.category
        const byId = categoryId != null ? categories.find(c => String(c.id) === String(categoryId)) : undefined
        const byName = !byId && product.category_name
            ? categories.find(c => c.name?.trim().toLowerCase() === String(product.category_name).trim().toLowerCase())
            : undefined
        const icon = (byId ?? byName)?.icon
        return typeof icon === 'string' && icon.trim() ? icon.trim() : undefined
    }, [product, categories])

    // Las no seleccionables van al final: el cajero ve primero lo que sí puede vender.
    const visibleVariants = useMemo(() => {
        const q = query.trim().toLowerCase()
        const matches = q
            ? variants.filter(v =>
                variantLabel(v).toLowerCase().includes(q) ||
                v.attribute_values_data?.some(av => String(av.value).toLowerCase().includes(q)))
            : variants
        return [...matches].sort((a, b) => Number(variantBlockReason(a) !== null) - Number(variantBlockReason(b) !== null))
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [variants, query])

    const blockReasonOf = (v: BaseProduct) => variantBlockReason(v, variantLimits[v.id])
    const availableCount = variants.filter(v => blockReasonOf(v) === null).length

    const handleSelect = (variant: BaseProduct) => {
        if (blockReasonOf(variant) === null) {
            onSelect(variant)
            onOpenChange(false)
        }
    }

    const stockChip = (v: BaseProduct) => {
        // Un límite infinito significa «sin dato», no una cantidad.
        const limit = Number.isFinite(variantLimits[v.id]) ? variantLimits[v.id] : undefined
        const reason = blockReasonOf(v)
        if (reason) return <Chip size="xs" intent="destructive">{reason}</Chip>
        if (v.product_type === 'SERVICE') return null
        if (v.has_active_bom) {
            const makeable = limit ?? v.manufacturable_quantity ?? 0
            return <Chip size="xs" intent={makeable > 0 ? "success" : "warning"}>{makeable} fab.</Chip>
        }
        if (v.product_type === 'MANUFACTURABLE') return <Chip size="xs" intent="primary">Disponible</Chip>
        const stock = limit !== undefined ? limit : v.qty_available ?? 0
        return <Chip size="xs" intent={stock > 0 ? "success" : "neutral"}>{stock} stock</Chip>
    }

    /** Foto de la variante o de su plantilla; si no, el icono de la categoría o el del tipo de producto. */
    const picture = (v: BaseProduct, className: string, iconClassName: string) => {
        const photo = v.image || product?.image
        const TypeIcon = PRODUCT_TYPE_ICON[v.product_type ?? product?.product_type ?? ""] ?? Package
        return (
            <span className={cn("relative flex shrink-0 items-center justify-center overflow-hidden rounded-sm bg-muted text-muted-foreground", className)}>
                {photo ? (
                    <Image src={resolveMediaUrl(photo) ?? ""} alt="" fill sizes="48px" className="object-cover" />
                ) : categoryIcon ? (
                    <DynamicIcon name={categoryIcon} className={iconClassName} aria-hidden />
                ) : (
                    <TypeIcon className={iconClassName} aria-hidden />
                )}
            </span>
        )
    }

    const amount = (v: BaseProduct, className: string) => {
        if (context === 'purchase') return <span className={className}>{formatCurrency(Number(v.cost_price) || 0)}</span>
        if (v.price_mode === "OPEN") return <span className="text-sm font-semibold text-muted-foreground">Precio abierto</span>
        return <span className={className}>{formatCurrency(Number(v.effective_price ?? v.list_price_gross) || 0)}</span>
    }

    if (!product) return null

    const showSearch = !matrix && variants.length > SEARCH_THRESHOLD

    return (
        <BaseModal
            asDialog
            open={open}
            onOpenChange={(next) => { if (!next) setQuery(""); onOpenChange(next) }}
            icon={Package}
            title={product.name}
            description={loading ? "Cargando variantes…" : variants.length > 0 && availableCount === 0 ? "Ninguna variante está disponible" : `Elige una variante · ${availableCount} de ${variants.length} disponibles`}
            size={matrix ? "lg" : "md"}
            hideScrollArea
            onCloseAutoFocus={onCloseAutoFocus}
        >
            <div className="flex flex-col gap-3 p-4">
                {showSearch && (
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                        <Input
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Filtrar por nombre o atributo…"
                            aria-label="Filtrar variantes"
                            className="h-control-lg pl-9"
                        />
                    </div>
                )}

                {loading ? (
                    <div className="grid gap-px overflow-hidden rounded-sm border border-border" aria-busy>
                        {[0, 1, 2, 3].map(i => <div key={i} className="h-16 animate-pulse bg-muted motion-reduce:animate-none" />)}
                    </div>
                ) : visibleVariants.length === 0 ? (
                    <EmptyState
                        context="search"
                        variant="compact"
                        title="Sin variantes"
                        description={query ? "Ninguna variante coincide con el filtro." : listed.length > 0 ? "Ya agregaste todas las variantes de este producto." : "Este producto no tiene variantes disponibles."}
                    />
                ) : matrix ? (
                    <div className="max-h-[60vh] w-full overflow-auto rounded-sm border border-border">
                        <div
                            className="grid min-w-max gap-px bg-border"
                            style={{ gridTemplateColumns: `minmax(7rem, auto) repeat(${matrix.columns.length}, minmax(6.5rem, 1fr))` }}
                        >
                            <span className="sticky left-0 z-10 bg-card px-3 py-2 text-2xs text-muted-foreground">{matrix.rowName} / {matrix.columnName}</span>
                            {matrix.columns.map((column) => (
                                <span key={column.id} className="bg-card px-3 py-2 text-center text-sm font-semibold">{column.value}</span>
                            ))}
                            {matrix.rows.map((row) => (
                                <React.Fragment key={row.id}>
                                    <span className="sticky left-0 z-10 flex items-center bg-card px-3 py-2 text-sm font-semibold">{row.value}</span>
                                    {matrix.columns.map((column) => {
                                        const v = matrix.at(row, column)
                                        if (!v) return <span key={column.id} className="flex items-center justify-center bg-card text-muted-foreground" aria-hidden>—</span>
                                        return (
                                            <Button
                                                key={column.id}
                                                type="button"
                                                variant="ghost"
                                                disabled={blockReasonOf(v) !== null}
                                                aria-current={v.id === currentVariantId || undefined}
                                                onClick={() => handleSelect(v)}
                                                aria-label={`Elegir ${variantLabel(v)}`}
                                                className={cn(
                                                    "h-auto min-h-16 flex-col gap-1 rounded-none bg-card px-2 py-2 hover:bg-muted active:bg-muted/70 disabled:pointer-events-none disabled:opacity-50",
                                                    v.id === currentVariantId && "ring-2 ring-inset ring-primary"
                                                )}
                                            >
                                                {picture(v, "size-8", "size-4")}
                                                {amount(v, "font-mono text-sm font-black tabular-nums")}
                                                {stockChip(v)}
                                            </Button>
                                        )
                                    })}
                                </React.Fragment>
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="max-h-[55vh] w-full overflow-y-auto rounded-sm border border-border">
                        <ul className="w-full divide-y divide-border">
                            {visibleVariants.map((v) => {
                                const isCurrent = v.id === currentVariantId
                                return (
                                    <li key={v.id}>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            disabled={blockReasonOf(v) !== null}
                                            aria-current={isCurrent || undefined}
                                            onClick={() => handleSelect(v)}
                                            className={cn(
                                                "h-auto min-h-16 w-full justify-start gap-3 rounded-none px-3 py-2.5 text-left font-normal whitespace-normal",
                                                "hover:bg-muted active:bg-muted/70 disabled:pointer-events-none disabled:opacity-50",
                                                isCurrent && "bg-primary/5"
                                            )}
                                        >
                                            {picture(v, "size-12", "size-6")}
                                             <span className="min-w-0 flex-1">
                                                 <span className="block truncate text-base font-medium">{variantLabel(v)}</span>
                                                 {(isCurrent || !!v.attribute_values_data?.length) && (
                                                     <span className="mt-1 flex flex-wrap gap-1">
                                                         {isCurrent && <Chip size="xs" intent="primary">Actual</Chip>}
                                                         {v.attribute_values_data?.map((av) => (
                                                             <Chip key={av.id} size="xs" intent="neutral">{av.value}</Chip>
                                                         ))}
                                                     </span>
                                                 )}
                                             </span>
                                             <span className="flex shrink-0 flex-col items-end gap-1">
                                                 {amount(v, "font-mono text-base font-black tabular-nums")}
                                                 {stockChip(v)}
                                             </span>
                                             <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                                         </Button>
                                     </li>
                                 )
                            })}
                        </ul>
                    </div>
                )}
            </div>
        </BaseModal>
    )
}
