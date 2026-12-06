"use client"

import React from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useBillingSettings } from "../hooks/useBillingSettings"
import { Form, FormField } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Section, SkeletonShell, useSettingsSaveStatus } from "@/components/shared"
import { useAutoSaveForm, zodValidate } from "@/hooks/useAutoSaveForm"
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard"

import { vatRatesSchema, type VatRatesFormValues } from "./VatRatesView.schema"

export function VatRatesView() {
    const { settings, isLoading, updateSettings } = useBillingSettings()
    const form = useForm<VatRatesFormValues>({
        resolver: zodResolver(vatRatesSchema),
        defaultValues: { default_vat_rate: 19 },
    })

    React.useEffect(() => {
        // El DecimalField llega como texto ("19.00"). Un refresco no pisa lo que aún no se guarda.
        if (settings) form.reset({ default_vat_rate: Number(settings.default_vat_rate ?? 19) }, { keepDirtyValues: true })
    }, [settings, form])

    const onSave = React.useCallback(async (data: VatRatesFormValues) => {
        await updateSettings({ default_vat_rate: data.default_vat_rate })
    }, [updateSettings])

    const { status, invalidReason, lastSavedAt, retry } = useAutoSaveForm({ form, onSave, validate: zodValidate(vatRatesSchema) })
    useUnsavedChangesGuard(status)
    useSettingsSaveStatus({ status, invalidReason, lastSavedAt, retry })

    return (
        <SkeletonShell isLoading={isLoading && !settings} ariaLabel="Cargando configuración de tasas...">
            <div className="w-full space-y-6">
                <Form {...form}>
                    <form>
                        <Section title="Tasa de IVA por defecto" description="Porcentaje usado en cálculos generales del sistema (precios, F29 y asientos contables).">
                            <FormField
                                control={form.control}
                                name="default_vat_rate"
                                render={({ field, fieldState }) => (
                                    <Section.Row
                                        title="Tasa de IVA"
                                        description="Valor porcentual entre 0 y 100."
                                        control={(
                                            <div className="w-32">
                                                <Input
                                                    aria-label="Tasa de IVA (%)"
                                                    type="number"
                                                    step="0.01"
                                                    min="0"
                                                    max="100"
                                                    value={Number.isNaN(field.value) ? "" : field.value?.toString() ?? "19"}
                                                    onChange={(event) => field.onChange(parseFloat(event.target.value))}
                                                    className="h-control-md font-mono"
                                                    aria-invalid={!!fieldState.error}
                                                />
                                                {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                            </div>
                                        )}
                                    />
                                )}
                            />
                        </Section>
                    </form>
                </Form>
            </div>
        </SkeletonShell>
    )
}

export default VatRatesView
