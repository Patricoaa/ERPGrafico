"use client"

import { useController, type Control } from "react-hook-form"
import { MultiSelectTagInput } from "@/components/shared"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { Product } from "@/types/entities"
import type { ProductFormValues } from "./schema"
import { variantLabel } from "./useVariantPrices"

interface RuleScopeSectionProps {
    control: Control<ProductFormValues>
    index: number
    variants: Product[]
    disabled?: boolean
}

/** A qué variantes aplica una regla de la plantilla (ADR-0248): todas las que heredan, o solo las elegidas. */
export function RuleScopeSection({ control, index, variants, disabled }: RuleScopeSectionProps) {
    const { field, fieldState } = useController({ control, name: `pricing.adjustments.${index}.variants` })
    const chosen = field.value ?? null
    return (
        <div className="mb-4 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-medium">Aplica a</span>
                <ToggleGroup
                    type="single"
                    variant="segmented"
                    value={chosen ? "SELECTED" : "ALL"}
                    onValueChange={(next) => { if (next) field.onChange(next === "SELECTED" ? chosen ?? [] : null) }}
                    aria-label="Variantes a las que aplica la regla"
                    disabled={disabled}
                >
                    <ToggleGroupItem value="ALL" className="h-control-xs px-3 text-xs">Todas las que heredan</ToggleGroupItem>
                    <ToggleGroupItem value="SELECTED" className="h-control-xs px-3 text-xs">Solo estas</ToggleGroupItem>
                </ToggleGroup>
            </div>
            {chosen && (
                <MultiSelectTagInput
                    label="Variantes"
                    required
                    placeholder="Elegir variantes..."
                    options={variants.map((v) => ({ value: String(v.id), label: variantLabel(v) }))}
                    value={chosen.map(String)}
                    onChange={(ids) => field.onChange(ids.map(Number))}
                    error={fieldState.error?.message}
                    disabled={disabled}
                    hint="Le gana a una regla general, vale también con precio propio y no suma el recargo."
                />
            )}
        </div>
    )
}
