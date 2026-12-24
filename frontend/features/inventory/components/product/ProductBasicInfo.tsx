"use client"

import { FormField } from "@/components/ui/form"
import { FormGrid, FormStack, LabeledInput, LabeledContainer, LabeledSwitch, Section } from "@/components/shared"
import { ShoppingCart, Truck, Fingerprint, Layers } from "lucide-react"
import { type UseFormReturn } from "react-hook-form"
import { type ProductFormValues } from "./schema"

import { CategorySelector, ProductTypeSelector } from "@/components/selectors"

export interface ProductBasicInfoProps {
    form: UseFormReturn<ProductFormValues>
    isEditing: boolean
    imagePreview: string | null
    setImagePreview: (value: string | null) => void
    lockedType?: string
    /** Producto existente que se puede convertir (ADR-0241): encender «Variantes» pide la conversión. */
    onConvert?: () => void
}

import { ProductImageUpload } from "./ProductImageUpload"
import { VariantSharedPanel } from "./VariantSharedPanel"

export function ProductBasicInfo({ form, isEditing, imagePreview, setImagePreview, lockedType, onConvert }: ProductBasicInfoProps) {
    const productType = form.watch("product_type")
    const templateId = Number(form.watch("parent_template")) || null
    const isVariant = templateId !== null
    const variantNameHint = form.watch("variant_display_name")
        ? "Nombre personalizado. Déjalo vacío para volver al automático."
        : "Nombre automático: plantilla y atributos. Escribe otro para personalizarlo."

    return (
        <FormStack>
            <Section.Header title="Identificación y Clasificación" icon={Fingerprint} />
            <FormGrid>
                <FormGrid.Item span={3}>
                    <FormStack>
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field, fieldState }) => (
                                <LabeledInput
                                    label="Nombre Comercial del Producto"
                                    required={!isVariant}
                                    hint={isVariant ? variantNameHint : undefined}
                                    placeholder="Ej: Talonarios  Boleta 5x1"
                                    error={fieldState.error?.message}
                                    {...field}
                                />
                            )}
                        />
                        <LabeledContainer
                            label="ID"
                            disabled
                            className="w-full"
                        >
                            <div className="flex items-center gap-2 h-full px-3">

                                {isEditing ? (
                                    <span className="text-primary text-sm">
                                        {form.getValues("internal_code")}
                                    </span>
                                ) : (
                                    <span className="text-sm text-primary/40">Se asigna automáticamente</span>
                                )}
                            </div>
                        </LabeledContainer>
                    </FormStack>
                </FormGrid.Item>
                <FormGrid.Item span={1}>
                    <ProductImageUpload
                        form={form}
                        imagePreview={imagePreview}
                        setImagePreview={setImagePreview}
                    />
                </FormGrid.Item>
            </FormGrid>

            <FormGrid>
                <FormGrid.Item span={2}>
                    <FormField
                        control={form.control}
                        name="can_be_sold"
                        render={({ field }) => (
                            <LabeledSwitch
                                label="Disponible para Venta"
                                checked={field.value}
                                onCheckedChange={(val) => {
                                    requestAnimationFrame(() => {
                                        form.setValue("can_be_sold", val, { shouldDirty: true, shouldValidate: false })
                                    })
                                }}
                                disabled={false}
                                color="info"
                                icon={<ShoppingCart className="h-3.5 w-3.5 transition-colors" />}
                                className="h-full"
                            />
                        )}
                    />
                </FormGrid.Item>
                <FormGrid.Item span={2}>
                    <FormField
                        control={form.control}
                        name="can_be_purchased"
                        render={({ field }) => (
                            <LabeledSwitch
                                label="Disponible para Compra"
                                checked={field.value}
                                onCheckedChange={(val) => {
                                    requestAnimationFrame(() => {
                                        form.setValue("can_be_purchased", val, { shouldDirty: true, shouldValidate: false })
                                    })
                                }}
                                disabled={isVariant || ['STORABLE', 'MANUFACTURABLE'].includes(productType)}
                                color="info"
                                icon={<Truck className="h-3.5 w-3.5 transition-colors" />}
                                className="h-full"
                            />
                        )}
                    />
                </FormGrid.Item>
                <FormGrid.Item span={2}>
                    <FormField
                        control={form.control}
                        name="product_type"
                        render={({ field, fieldState }) => (
                            <ProductTypeSelector
                                value={field.value}
                                onChange={(val) => {
                                    requestAnimationFrame(() => {
                                        field.onChange(val);
                                        const opts = { shouldDirty: true, shouldValidate: false };
                                        if (val === 'STORABLE') {
                                            form.setValue('track_inventory', true, opts);
                                            form.setValue('can_be_purchased', true, opts);
                                        } else if (val === 'MANUFACTURABLE') {
                                            form.setValue('track_inventory', true, opts);
                                            form.setValue('can_be_purchased', false, opts);
                                            if (form.getValues('pricing.base')?.mode === 'OPEN') form.setValue('pricing.base', { mode: 'FIXED', gross: 0 }, opts);
                                        } else {
                                            form.setValue('track_inventory', false, opts);
                                            if (form.getValues('pricing.base')?.mode === 'OPEN') form.setValue('pricing.base', { mode: 'FIXED', gross: 0 }, opts);
                                        }
                                    });
                                }}
                                disabled={isEditing}
                                lockedType={lockedType}
                                error={fieldState.error?.message}
                                required
                            />
                        )}
                    />
                </FormGrid.Item>
                <FormGrid.Item span={2}>
                    <FormField
                        control={form.control}
                        name="has_variants"
                        render={({ field }) => (
                            <LabeledSwitch
                                label="Variantes"
                                checked={field.value}
                                onCheckedChange={(val) => {
                                    if (isEditing) { onConvert?.(); return }
                                    requestAnimationFrame(() => {
                                        form.setValue("has_variants", val, { shouldDirty: true, shouldValidate: false })
                                    })
                                }}
                                disabled={isEditing && !onConvert}
                                color="info"
                                icon={<Layers className="h-3.5 w-3.5 transition-colors" />}
                                className="h-full"
                            />
                        )}
                    />
                </FormGrid.Item>
                <FormGrid.Item span="full">
                    <FormField
                        control={form.control}
                        name="category"
                        render={({ field, fieldState }) => (
                            <CategorySelector
                                label="Categoría del Producto"
                                value={field.value}
                                onChange={field.onChange}
                                error={fieldState.error?.message}
                                disabled={isVariant}
                                required
                            />
                        )}
                    />
                </FormGrid.Item>
            </FormGrid>
            {templateId !== null && <VariantSharedPanel templateId={templateId} what="El tipo, la categoría y la disponibilidad para compra" />}
        </FormStack>
    )
}
