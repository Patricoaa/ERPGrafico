"use client"

import { useMemo, useState } from "react"
import { useController, useFormState, useWatch, type Control } from "react-hook-form"
import { EditableCollection, type EditableErrors, type EditableRowValue } from "@/components/entity-view"
import { FormGrid, FormStack, LabeledInput, LabeledSelect, Section, SkeletonShell } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { useVariants } from "@/hooks/useVariants"
import type { Product } from "@/types/entities"
import { variantPriceEditable } from "../../entity-view/variantPrice.editable"
import type { ProductFormValues, VariantEdits, VariantPricingBase } from "./schema"
import { finalVariantPrice, variantBaseFromList, variantKey } from "./variantPricing"

interface VariantPricesSectionProps {
    control: Control<ProductFormValues>
    templateId: number
    disabled?: boolean
}

const ALL = "all"
const MODE_OPTIONS = [
    { value: "INHERIT", label: "Hereda" },
    { value: "SURCHARGE", label: "Recargo" },
    { value: "FIXED", label: "Propio" },
]

const toBase = (mode: string, gross: number, id: number | null | undefined): VariantPricingBase =>
    mode === "FIXED" || mode === "SURCHARGE" ? { mode, id: id ?? null, gross } : { mode: "INHERIT", id: id ?? null }

const sameBase = (a: VariantPricingBase, b: VariantPricingBase) =>
    a.mode === b.mode && (a.mode === "INHERIT" || b.mode === "INHERIT" || a.gross === b.gross)

/**
 * Precios de las variantes en la ficha de su plantilla (#851). Se guardan con ella: aquí solo se
 * anotan en `variant_edits` las que cambian.
 */
export function VariantPricesSection({ control, templateId, disabled }: VariantPricesSectionProps) {
    const { variants: listed, isLoading } = useVariants({ productId: templateId })
    const variants = listed as Product[]
    const { field } = useController({ control, name: "variant_edits" })
    // `useController` no se entera de los errores anidados (`variant_edits.v12.base.gross`).
    const { errors: formErrors } = useFormState({ control, name: "variant_edits" })
    const templateBase = useWatch({ control, name: "pricing.base" })
    const edits: VariantEdits = field.value ?? {}

    const [target, setTarget] = useState(ALL)
    const [bulkMode, setBulkMode] = useState("INHERIT")
    const [bulkAmount, setBulkAmount] = useState("")

    const baseOf = (v: Product) => edits[variantKey(v.id)]?.base ?? variantBaseFromList(v)
    const rows = variants.map((v) => {
        const base = baseOf(v)
        return { ...v, price_mode: base.mode, list_price_gross: finalVariantPrice(base, templateBase) }
    })
    const value: EditableRowValue[] = variants.map((v) => {
        const base = baseOf(v)
        const amount = base.mode === "INHERIT" ? finalVariantPrice(base, templateBase) ?? 0 : base.gross
        return { key: String(v.id), values: { amount }, textValues: { mode: base.mode } }
    })

    /** Una fila que vuelve a su valor guardado deja de estar editada. */
    const withBases = (next: Array<[Product, VariantPricingBase]>) => {
        const result = { ...edits }
        for (const [variant, base] of next) {
            const key = variantKey(variant.id)
            if (sameBase(base, variantBaseFromList(variant))) delete result[key]
            else result[key] = { ...result[key], base }
        }
        field.onChange(result)
    }

    const onTableChange = (next: EditableRowValue[]) => {
        const changed: Array<[Product, VariantPricingBase]> = []
        next.forEach((row, i) => {
            const before = value[i]
            const mode = row.textValues?.mode ?? "INHERIT"
            const modeChanged = mode !== before.textValues?.mode
            if (!modeChanged && row.values.amount === before.values.amount) return
            // Al pasar a «Propio» se parte del precio actual; un recargo empieza en blanco.
            const amount = !modeChanged ? row.values.amount : mode === "FIXED" ? Number(rows[i].list_price_gross) || 0 : 0
            changed.push([variants[i], toBase(mode, Math.round(amount), baseOf(variants[i]).id)])
        })
        withBases(changed)
    }

    const targets = useMemo(() => {
        const values = new Map<string, string>()
        for (const v of variants) for (const av of v.attribute_values_data ?? []) values.set(String(av.id), String(av.value))
        return [{ value: ALL, label: "Todas" }, ...[...values].map(([id, label]) => ({ value: id, label }))]
    }, [variants])
    const targeted = target === ALL ? variants : variants.filter((v) => v.attribute_values_data?.some((av) => String(av.id) === target))
    const bulkGross = Math.round(Number(bulkAmount) || 0)
    const canApply = !disabled && targeted.length > 0 && (bulkMode === "INHERIT" || (bulkMode === "FIXED" ? bulkGross > 0 : bulkGross !== 0))

    const errors: EditableErrors = {}
    const fieldErrors = formErrors.variant_edits as Record<string, { base?: { message?: string; gross?: { message?: string } } }> | undefined
    for (const v of variants) {
        const error = fieldErrors?.[variantKey(v.id)]?.base
        const message = error?.gross?.message ?? error?.message
        if (message) errors[String(v.id)] = { [baseOf(v).mode === "INHERIT" ? "mode" : "amount"]: message }
    }

    if (isLoading) return <SkeletonShell isLoading ariaLabel="Cargando precios de las variantes" />

    return (
        <FormStack>
            <Section.Header title="Precio de cada variante" />
            {variants.length > 1 && (
                <FormGrid>
                    <FormGrid.Item span={1}>
                        <LabeledSelect label="Aplicar a" value={target} onChange={setTarget} options={targets} disabled={disabled} />
                    </FormGrid.Item>
                    <FormGrid.Item span={1}>
                        <LabeledSelect label="Precio" value={bulkMode} onChange={setBulkMode} options={MODE_OPTIONS} disabled={disabled} />
                    </FormGrid.Item>
                    <FormGrid.Item span={1}>
                        <LabeledInput label="Monto c/IVA" aria-label="Monto c/IVA" type="number" step="1" value={bulkAmount} disabled={disabled || bulkMode === "INHERIT"}
                            onChange={(e) => setBulkAmount(e.target.value)} />
                    </FormGrid.Item>
                    <FormGrid.Item span={1}>
                        <Button type="button" variant="outline" className="w-full" disabled={!canApply}
                            onClick={() => withBases(targeted.map((v) => [v, toBase(bulkMode, bulkGross, baseOf(v).id)]))}>
                            {targeted.length === 1 ? "Aplicar a 1 variante" : `Aplicar a ${targeted.length} variantes`}
                        </Button>
                    </FormGrid.Item>
                </FormGrid>
            )}
            <EditableCollection
                definition={variantPriceEditable}
                rows={rows}
                value={value}
                onChange={onTableChange}
                errors={errors}
                label="Precio de cada variante"
                disabled={disabled}
                emptyText="Este producto aún no tiene variantes activas."
            />
        </FormStack>
    )
}
