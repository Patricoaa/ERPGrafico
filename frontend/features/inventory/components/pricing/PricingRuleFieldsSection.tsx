"use client"

// ADR-0163: campos de un ajuste de precio (layer=ADJUSTMENT), compartidos por la fila expandible
// de `ProductPriceEditor` (prefix `pricing.adjustments.{i}`) y por `PricingRuleDrawer` (prefix "").
// ADR-0151: se edita solo el bruto; el neto se muestra derivado.

import type React from "react"
import { useWatch, type Control, type FieldValues, type Path } from "react-hook-form"
import { FormField } from "@/components/ui/form"
import { FormGrid, FormStack, LabeledInput, LabeledSelect, MoneyDisplay, PeriodValidationDateInput } from "@/components/shared"
import { UoMSelector } from "@/components/selectors/UoMSelector"
import { useVatRate } from "@/hooks/useVatRate"
import { netFromGross } from "@/lib/vat"
import { rulePriceFromGross } from "./pricingRulePayload"
import { toDateOnlyISO } from "@/lib/utils"

export interface PricingRuleUoM {
    id: number
    name: string
    abbreviation?: string
    category: number
    ratio: number
}

type UoMSelectorProduct = React.ComponentProps<typeof UoMSelector>["product"]

export interface PricingRuleFieldsProps<T extends FieldValues> {
    control: Control<T>
    /** Ruta RHF del ajuste: "" en el drawer, `pricing.adjustments.{i}` en el editor del producto. */
    prefix: "" | `pricing.adjustments.${number}`
    uoms: PricingRuleUoM[]
    /** Producto para filtrar las unidades permitidas (drawer). */
    product?: UoMSelectorProduct
    /** Categoría de unidad del producto (editor): limita las unidades a la misma categoría. */
    uomCategoryId?: number
    disabled?: boolean
}

const OPERATOR_OPTIONS = [
    { value: "GE", label: "Mayor o Igual ( >= )" },
    { value: "GT", label: "Mayor que ( > )" },
    { value: "LE", label: "Menor o Igual ( <= )" },
    { value: "LT", label: "Menor que ( < )" },
    { value: "EQ", label: "Igual a ( = )" },
    { value: "BT", label: "En el Rango (Entre)" },
]

const RULE_TYPE_OPTIONS = [
    { value: "FIXED", label: "Precio Unitario Fijo" },
    { value: "PACKAGE_FIXED", label: "Precio de Paquete (Total)" },
    { value: "DISCOUNT_PERCENTAGE", label: "Porcentaje Descuento" },
]

function toIsoDate(date: Date | undefined): string | null {
    return date ? toDateOnlyISO(date) : null
}

function fromIsoDate(value: unknown): Date | undefined {
    return typeof value === "string" && value ? new Date(`${value}T12:00:00`) : undefined
}

function inputValue(value: unknown): string {
    return value === null || value === undefined ? "" : String(value)
}

export function PricingRuleFieldsSection<T extends FieldValues>({
    control, prefix, uoms, product, uomCategoryId, disabled,
}: PricingRuleFieldsProps<T>) {
    const { multiplier } = useVatRate()
    const path = (field: string) => (prefix ? `${prefix}.${field}` : field) as Path<T>
    const operator = useWatch({ control, name: path("operator") })
    const ruleType = useWatch({ control, name: path("rule_type") })
    const gross = useWatch({ control, name: path("fixed_price_gross") })
    const grossNumber = Number(gross)
    const net = gross !== null && gross !== undefined && gross !== "" && !Number.isNaN(grossNumber)
        ? netFromGross(grossNumber, multiplier)
        : null

    return (
        <FormStack>
            <FormGrid>
                <FormGrid.Item span={2}>
                    <FormField control={control} name={path("name")} render={({ field, fieldState }) => (
                        <LabeledInput label="Nombre de la Regla" required placeholder="Ej: Descuento Mayorista"
                            disabled={disabled} error={fieldState.error?.message} {...field} value={inputValue(field.value)} />
                    )} />
                </FormGrid.Item>
                <FormGrid.Item span={2}>
                    <FormField control={control} name={path("uom")} render={({ field, fieldState }) => (
                        <UoMSelector
                            label="Unidad"
                            required
                            variant="standalone"
                            product={product}
                            categoryId={uomCategoryId}
                            context="purchase"
                            uoms={uoms}
                            disabled={disabled}
                            error={fieldState.error?.message}
                            value={inputValue(field.value)}
                            onChange={(val) => field.onChange(val ? parseInt(val) : null)}
                        />
                    )} />
                </FormGrid.Item>
            </FormGrid>

            <FormGrid>
                <FormGrid.Item span={2}>
                    <FormField control={control} name={path("operator")} render={({ field }) => (
                        <LabeledSelect label="Cuando la Cantidad es..." required disabled={disabled}
                            options={OPERATOR_OPTIONS} value={inputValue(field.value)} onChange={field.onChange} />
                    )} />
                </FormGrid.Item>
                <FormGrid.Item span={1}>
                    <FormField control={control} name={path("min_quantity")} render={({ field, fieldState }) => (
                        <LabeledInput label={operator === "BT" ? "Desde" : "Cantidad"} required type="number"
                            disabled={disabled} error={fieldState.error?.message} {...field} value={inputValue(field.value)} />
                    )} />
                </FormGrid.Item>
                {operator === "BT" && (
                    <FormGrid.Item span={1}>
                        <FormField control={control} name={path("max_quantity")} render={({ field, fieldState }) => (
                            <LabeledInput label="Hasta" type="number" required disabled={disabled}
                                error={fieldState.error?.message} {...field} value={inputValue(field.value)} />
                        )} />
                    </FormGrid.Item>
                )}
            </FormGrid>

            <FormGrid>
                <FormGrid.Item span={2}>
                    <FormField control={control} name={path("rule_type")} render={({ field }) => (
                        <LabeledSelect label="Tipo de regla" required disabled={disabled}
                            options={RULE_TYPE_OPTIONS} value={inputValue(field.value)} onChange={field.onChange} />
                    )} />
                </FormGrid.Item>
                <FormGrid.Item span={1}>
                    {ruleType === "DISCOUNT_PERCENTAGE" ? (
                        <FormField control={control} name={path("discount_percentage")} render={({ field, fieldState }) => (
                            <LabeledInput label="Descuento (%)" type="number" required disabled={disabled}
                                error={fieldState.error?.message} {...field} value={inputValue(field.value)} />
                        )} />
                    ) : (
                        <FormField control={control} name={path("fixed_price_gross")} render={({ field, fieldState }) => (
                            <LabeledInput
                                label="Precio (Bruto)"
                                type="number"
                                step="1"
                                required
                                disabled={disabled}
                                error={fieldState.error?.message}
                                hint={<span data-testid="pricing-rule-net">Neto <MoneyDisplay amount={net} inline /></span>}
                                {...field}
                                value={inputValue(field.value)}
                                onChange={(e) => {
                                    const val = e.target.value
                                    field.onChange(val ? rulePriceFromGross(val, multiplier).gross : "")
                                }}
                            />
                        )} />
                    )}
                </FormGrid.Item>
                <FormGrid.Item span={1}>
                    <FormField control={control} name={path("priority")} render={({ field }) => (
                        <LabeledInput label="Prioridad" required type="number" disabled={disabled}
                            {...field} value={inputValue(field.value)}
                            onChange={(e) => field.onChange(parseInt(e.target.value) || 0)} />
                    )} />
                </FormGrid.Item>
            </FormGrid>

            <FormGrid>
                <FormGrid.Item span={2}>
                    <FormField control={control} name={path("start_date")} render={({ field }) => (
                        <PeriodValidationDateInput
                            date={fromIsoDate(field.value)}
                            onDateChange={(date) => field.onChange(toIsoDate(date))}
                            label="Válida Desde (opcional)"
                            validationType="tax"
                            required={false}
                            disabled={disabled}
                        />
                    )} />
                </FormGrid.Item>
                <FormGrid.Item span={2}>
                    <FormField control={control} name={path("end_date")} render={({ field }) => (
                        <PeriodValidationDateInput
                            date={fromIsoDate(field.value)}
                            onDateChange={(date) => field.onChange(toIsoDate(date))}
                            label="Válida Hasta (opcional)"
                            validationType="tax"
                            required={false}
                            disabled={disabled}
                        />
                    )} />
                </FormGrid.Item>
            </FormGrid>
        </FormStack>
    )
}
