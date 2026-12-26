"use client"

import React, { useCallback, useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { z } from "zod"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"

import { Form, FormField } from "@/components/ui/form"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Section, SkeletonShell, useSettingsSaveStatus } from "@/components/shared"
import { useAutoSaveForm } from "@/hooks/useAutoSaveForm"
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard"
import { accountingApi } from "@/features/accounting"

const valuationSchema = z.object({
    inventory_valuation_method: z.string(),
})

type ValuationFormValues = z.infer<typeof valuationSchema>

export default function InventorySettingsView() {
    const [settings, setSettings] = useState<ValuationFormValues | null>(null)
    const [isLoading, setIsLoading] = useState(true)

    const form = useForm<ValuationFormValues>({
        resolver: zodResolver(valuationSchema),
        defaultValues: {
            inventory_valuation_method: "AVERAGE",
        },
    })

    useEffect(() => {
        (async () => {
            try {
                const data = await accountingApi.getSettings() as { inventory_valuation_method?: "AVERAGE" | "FIFO" | "LIFO" }
                form.reset({
                    inventory_valuation_method: data.inventory_valuation_method || "AVERAGE",
                })
                setSettings({ inventory_valuation_method: data.inventory_valuation_method || "AVERAGE" })
            } catch {
                toast.error("Error al cargar configuración de inventario")
            } finally {
                setIsLoading(false)
            }
        })()
    }, [form])

    const onSave = useCallback(async (data: ValuationFormValues) => {
        await accountingApi.updateSettings({
            inventory_valuation_method: data.inventory_valuation_method,
        })
    }, [])

    const { status, invalidReason, lastSavedAt, retry } = useAutoSaveForm({ form, onSave })
    useUnsavedChangesGuard(status)
    useSettingsSaveStatus({ status, invalidReason, lastSavedAt, retry })

    return (
        <SkeletonShell isLoading={isLoading && !settings} ariaLabel="Cargando configuración de inventario">
            <div className="w-full space-y-6">
                <Form {...form}>
                    <form>
                        <Section
                            title="Método de valoración de inventario"
                            description="Determine cómo el sistema calcula el costo de sus existencias."
                        >
                            <FormField
                                control={form.control}
                                name="inventory_valuation_method"
                                render={({ field, fieldState }) => (
                                    <Section.Row
                                        title="Método de valoración"
                                        description="Base de costo utilizada para valorar las existencias."
                                        control={(
                                            <div className="w-56">
                                                <Select value={field.value || "AVERAGE"} onValueChange={field.onChange}>
                                                    <SelectTrigger aria-label="Método de valoración" className="h-control-md w-full bg-transparent">
                                                        <SelectValue placeholder="Seleccionar método" />
                                                    </SelectTrigger>
                                                    <SelectContent position="popper" align="start" className="w-[var(--radix-select-trigger-width)]">
                                                        <SelectItem value="AVERAGE">Promedio Ponderado</SelectItem>
                                                    </SelectContent>
                                                </Select>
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