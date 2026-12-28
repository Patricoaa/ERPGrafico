"use client"

import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Info, Check } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from "@/lib/utils"
import { LabeledContainer, SearchablePopover, SelectorTrigger } from "@/components/shared"

const UoMDrawer = lazy(() =>
    import("@/features/inventory/components/UoMDrawer").then((m) => ({ default: m.UoMDrawer })),
)

interface UoM {
    id: number
    name: string
    abbreviation?: string
    category: number
    ratio: number
}

interface Product {
    id: number
    name: string
    uom?: number | { id: number }
    allowed_sale_uoms?: number[]
    category?: number
}

interface UoMSelectorProps {
    product?: Product | null
    categoryId?: number
    context?: 'sale' | 'purchase' | 'bom' | 'stock'
    value: string
    onChange: (value: string) => void
    uoms: UoM[]
    showConversionHint?: boolean
    disabled?: boolean
    label?: string
    error?: string
    quantity?: number
    variant?: 'inline' | 'standalone'
    className?: string
    required?: boolean
    /** Placeholder when no value is selected. Default: "Seleccionar..." */
    placeholder?: string
    /** `+` button next to the search that creates a unit. Hidden where the product limits the units ('sale', 'stock'). */
    showPlusButton?: boolean
}

export function UoMSelector({
    product,
    categoryId,
    context = 'stock', // Default context
    value,
    onChange,
    uoms = [],
    showConversionHint = false,
    disabled = false,
    label = 'Unidad',
    error,
    quantity = 1,
    variant = 'standalone',
    className,
    required,
    placeholder = 'Seleccionar...',
    showPlusButton = true
}: UoMSelectorProps) {
    const baseUom = useMemo(() => {
        const productUomId = product?.uom && typeof product.uom === 'object' ? product.uom.id : product?.uom
        return productUomId ? uoms.find(u => String(u.id) === String(productUomId)) : undefined
    }, [product, uoms])

    // Get filtered UoMs based on context
    const filteredUoMs = useMemo(() => {
        // If categoryId is directly provided, just filter by it (ignores context restrictions usually applied to product)
        if (categoryId) {
            return uoms.filter(u => u.category === categoryId)
        }

        if (!product || !baseUom) return uoms

        if (context === 'stock') {
            // Only base UoM
            return [baseUom]
        } else if (context === 'sale') {
            // Base + allowed_sale_uoms (restrictive)
            const allowedIds = [String(baseUom.id), ...(product.allowed_sale_uoms || []).map(id => String(id))]
            return uoms.filter(u => allowedIds.includes(String(u.id)))
        }
        // purchase / bom: full category (flexible)
        return uoms.filter(u => u.category === baseUom.category)
    }, [product, categoryId, context, uoms, baseUom])

    // 'sale' and 'stock' only accept the units the product already declares: a new one could not be chosen.
    const restrictedToProduct = !categoryId && !!baseUom && (context === 'sale' || context === 'stock')
    const canCreate = showPlusButton && !restrictedToProduct
    // The list only shows this category, so the new unit has to belong to it.
    const lockedCategoryId = categoryId || baseUom?.category

    const [isCreateOpen, setIsCreateOpen] = useState(false)
    const createdIdRef = useRef<number | null>(null)

    // Select the new unit once the caller's list has it: `onChange` handlers look it up in `uoms`.
    useEffect(() => {
        const createdId = createdIdRef.current
        if (createdId === null || !filteredUoMs.some(u => u.id === createdId)) return
        createdIdRef.current = null
        onChange(String(createdId))
    }, [filteredUoMs, isCreateOpen, onChange])

    // Get conversion hint
    const conversionHint = useMemo(() => {
        if (!showConversionHint || !product || !value || !quantity) return null

        const productUomId = product.uom && typeof product.uom === 'object' ? product.uom.id : product.uom
        const selectedUom = uoms.find(u => u.id === parseInt(value))
        const baseUom = uoms.find(u => u.id === productUomId)

        if (!selectedUom || !baseUom || selectedUom.id === baseUom.id) return null

        // Calculate conversion
        const convertedQty = (quantity * selectedUom.ratio) / baseUom.ratio
        const formattedConverted = convertedQty % 1 === 0 ? convertedQty : convertedQty.toFixed(2)

        return `${quantity} ${selectedUom.name} = ${formattedConverted} ${baseUom.name} (stock)`
    }, [showConversionHint, product, value, quantity, uoms])


    const [open, setOpen] = useState(false)
    const [searchTerm, setSearchTerm] = useState("")

    const filteredAndSearchedUoMs = useMemo(() => {
        if (!searchTerm) return filteredUoMs
        const term = searchTerm.toLowerCase()
        return filteredUoMs.filter(u => u.name.toLowerCase().includes(term))
    }, [filteredUoMs, searchTerm])

    const selectedUoM = useMemo(() => {
        return uoms.find(u => String(u.id) === String(value))
    }, [uoms, value])

    const handleSelect = (id: number) => {
        onChange(String(id))
        setOpen(false)
        setSearchTerm("")
    }

    const selectComponent = (
        <SearchablePopover
            open={open}
            onOpenChange={setOpen}
            searchValue={searchTerm}
            onSearchChange={setSearchTerm}
            searchPlaceholder="Buscar UdM..."
            items={filteredAndSearchedUoMs}
            selectedId={selectedUoM?.id ?? null}
            getId={(uom) => uom.id}
            onSelect={(uom) => handleSelect(uom.id)}
            onCreate={canCreate ? () => { setOpen(false); setSearchTerm(""); setIsCreateOpen(true) } : undefined}
            createLabel="Nueva unidad"
            emptyTitle="No se encontraron unidades"
            className="w-[max(var(--radix-popover-trigger-width),16rem)]"
            renderItem={(uom) => (
                <>
                    <span className="flex-1 truncate">{uom.name}</span>
                    {selectedUoM?.id === uom.id && <Check className="ml-2 h-3.5 w-3.5 text-primary" />}
                </>
            )}
            trigger={
                <SelectorTrigger
                    hasValue={!!selectedUoM}
                    placeholder={placeholder}
                    variant={variant}
                    open={open}
                    disabled={disabled || (context !== 'stock' && !product && !categoryId)}
                    className={cn(variant === 'standalone' ? "h-full!" : className)}
                    chevronClassName="ml-1 h-3 w-3"
                >
                    <span className="text-sm text-foreground truncate">{selectedUoM?.name}</span>
                </SelectorTrigger>
            }
        />
    )

    const wrappedComponent = variant === 'standalone' ? (
        <LabeledContainer
            label={label}
            required={required}
            error={error}
            disabled={disabled}
            className={className}
        >
            <div className="flex items-center gap-1.5 w-full">
                {selectComponent}
                {conversionHint && (
                    <TooltipProvider delayDuration={0}>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <div className="p-1 mr-2 rounded-full hover:bg-muted cursor-help transition-colors shrink-0">
                                    <Info className="h-4 w-4 text-muted-foreground/70" />
                                </div>
                            </TooltipTrigger>
                            <TooltipContent side="top" align="center">
                                <p>{conversionHint}</p>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                )}
            </div>
        </LabeledContainer>
    ) : (
        conversionHint ? (
            <div className={cn("flex items-center gap-1.5 min-w-0", className)}>
                {selectComponent}
                <TooltipProvider delayDuration={0}>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <div className="p-1 rounded-full hover:bg-muted cursor-help transition-colors">
                                <Info className="h-4 w-4 text-muted-foreground/70" />
                            </div>
                        </TooltipTrigger>
                        <TooltipContent side="top" align="center">
                            <p>{conversionHint}</p>
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            </div>
        ) : selectComponent
    )

    return (
        <>
            {wrappedComponent}
            {isCreateOpen && (
                <Suspense fallback={null}>
                    <UoMDrawer
                        open={isCreateOpen}
                        onOpenChange={setIsCreateOpen}
                        lockedCategoryId={lockedCategoryId}
                        onSuccess={(uom) => { createdIdRef.current = uom.id }}
                    />
                </Suspense>
            )}
        </>
    )
}
