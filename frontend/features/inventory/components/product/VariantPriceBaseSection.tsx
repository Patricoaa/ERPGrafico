"use client"

// ADR-0163: base de precio de una variante — Hereda | Propio | Recargo — con el precio que resulta.
// Escribe un `VariantPricingBase` en `name`; el formulario lo envía como `pricing.base`.

import { useController, type Control, type FieldPathByValue, type FieldValues } from "react-hook-form"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { FormStack, LabeledInput, MoneyDisplay } from "@/components/shared"
import type { PricingBaseRead } from "@/types/entities"
import type { VariantPricingBase } from "./schema"

export interface VariantPriceBaseSectionProps<T extends FieldValues> {
    control: Control<T>
    /** Campo con la base; `null` («mantener actual», edición en bloque) no se renderiza. */
    name: FieldPathByValue<T, VariantPricingBase | null>
    /** Base de la plantilla (de su bloque `pricing`), para mostrar el precio resultante. */
    templateBase: PricingBaseRead | null | undefined
    disabled?: boolean
}

const MODES = [
    { value: "INHERIT", label: "Hereda" },
    { value: "FIXED", label: "Propio" },
    { value: "SURCHARGE", label: "Recargo" },
] as const

export function VariantPriceBaseSection<T extends FieldValues>({ control, name, templateBase, disabled }: VariantPriceBaseSectionProps<T>) {
    const { field, fieldState } = useController({ control, name })
    const base = (field.value as VariantPricingBase | null) ?? { mode: "INHERIT" as const, id: null }
    const templateOpen = templateBase?.mode === "OPEN"
    const templateGross = templateBase?.mode === "FIXED" ? Number(templateBase.gross) || 0 : null
    const amount = base.mode === "INHERIT" ? 0 : base.gross
    const errorMessage = fieldState.error?.message
        ?? (fieldState.error as { gross?: { message?: string } } | undefined)?.gross?.message

    const changeMode = (next: string) => {
        if (next === base.mode) return
        if (next === "INHERIT") field.onChange({ mode: "INHERIT", id: base.id ?? null })
        else if (next === "FIXED" || next === "SURCHARGE") {
            field.onChange({ mode: next, id: base.id ?? null, gross: next === "FIXED" ? (templateGross ?? 0) : 0 })
        }
    }

    let summary: React.ReactNode
    if (base.mode === "FIXED") {
        summary = <>Precio propio <MoneyDisplay amount={amount} inline /></>
    } else if (templateOpen) {
        summary = <>Precio abierto (heredado): se pide en la venta.</>
    } else if (templateGross === null) {
        summary = <>La plantilla no tiene precio base.</>
    } else if (base.mode === "SURCHARGE") {
        summary = (
            <>
                Plantilla <MoneyDisplay amount={templateGross} inline /> + recargo <MoneyDisplay amount={amount} inline /> ={" "}
                <MoneyDisplay amount={templateGross + amount} inline />
            </>
        )
    } else {
        summary = <>Hereda <MoneyDisplay amount={templateGross} inline /> de la plantilla</>
    }

    return (
        <FormStack>
            <ToggleGroup type="single" value={base.mode} onValueChange={changeMode} disabled={disabled}
                aria-label="Modo de precio de la variante" className="justify-start gap-1">
                {MODES.map((m) => (
                    <ToggleGroupItem key={m.value} value={m.value} size="sm"
                        className="text-xs data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
                        {m.label}
                    </ToggleGroupItem>
                ))}
            </ToggleGroup>
            {base.mode !== "INHERIT" && (
                <LabeledInput
                    label={base.mode === "FIXED" ? "Precio bruto" : "Recargo (con IVA)"}
                    required
                    type="number"
                    step="1"
                    disabled={disabled}
                    error={errorMessage}
                    value={amount ? String(amount) : ""}
                    onBlur={field.onBlur}
                    onChange={(e) => field.onChange({ ...base, gross: Math.round(Number(e.target.value) || 0) })}
                />
            )}
            <p data-testid="variant-price-summary" className="text-sm text-muted-foreground">{summary}</p>
        </FormStack>
    )
}
