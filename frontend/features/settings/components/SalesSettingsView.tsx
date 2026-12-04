"use client"
 

import React, { useEffect, useCallback, useState } from "react"

import { useForm, type UseFormReturn, type Path } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useSalesSettings } from "@/features/settings"
import { Form, FormField } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
    User as UserIcon,
    Users as UsersIcon,
} from "lucide-react"
import { UserSelector } from "@/components/selectors/UserSelector"
import { GroupSelector } from "@/components/selectors/GroupSelector"
import { FadeIn, SkeletonShell, useSettingsSaveStatus, Section } from "@/components/shared"
import { type SalesSettingsUpdatePayload } from "@/features/settings/types"
import { useAutoSaveForm } from "@/hooks/useAutoSaveForm"
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard"

import { salesSchema, type SalesFormValues } from "./SalesSettingsView.schema"

const DiscountPermissionControl = ({ form, userField, groupField }: { form: UseFormReturn<SalesFormValues>, userField: Path<SalesFormValues>, groupField: Path<SalesFormValues> }) => {
    const groupVal = form.watch(groupField)
    const [mode, setMode] = useState<'user' | 'group'>(groupVal ? 'group' : 'user')

    return (
        <div className="flex flex-col gap-3">
            <ToggleGroup
                type="single"
                value={mode}
                onValueChange={(next) => {
                    if (next !== "user" && next !== "group") return
                    setMode(next)
                    form.setValue(next === "user" ? groupField : userField, next === "user" ? "" : null, { shouldDirty: true, shouldValidate: true })
                }}
                aria-label="Tipo de permiso para descuento"
                variant="segmented"
                className="w-fit"
            >
                <ToggleGroupItem value="user" size="sm"><UserIcon className="h-3 w-3" /></ToggleGroupItem>
                <ToggleGroupItem value="group" size="sm"><UsersIcon className="h-3 w-3" /></ToggleGroupItem>
            </ToggleGroup>

            <div className="w-64">
                {mode === 'user' ? (
                    <FormField
                        control={form.control}
                        name={userField}
                        render={({ field }) => (
                            <UserSelector
                                label="Usuario Autorizado"
                                variant="inline"
                                value={field.value as number | null}
                                onChange={field.onChange}
                                placeholder="Sel. usuario con permiso..."
                            />
                        )}
                    />
                ) : (
                    <FormField
                        control={form.control}
                        name={groupField}
                        render={({ field }) => (
                            <GroupSelector
                                label="Grupo Autorizado"
                                variant="inline"
                                value={field.value as string}
                                onChange={field.onChange}
                                placeholder="Sel. grupo con permiso..."
                            />
                        )}
                    />
                )}
            </div>
        </div>
    )
}

export function SalesSettingsView({ activeTab = "income" }: { activeTab?: string }) {
    const { settings, isLoading, updateSettings } = useSalesSettings()

    const form = useForm<SalesFormValues>({
        resolver: zodResolver(salesSchema),
        defaultValues: {
            pos_default_credit_percentage: 0,
            pos_enable_line_discounts: false,
            pos_enable_total_discounts: false,
            pos_line_discount_user: null,
            pos_line_discount_group: "",
            pos_global_discount_user: null,
            pos_global_discount_group: "",
            credit_auto_block_days: 60,
        }
    })

    useEffect(() => {
        if (settings) {
            form.reset({
                pos_default_credit_percentage: Number(settings.pos_default_credit_percentage) || 0,
                pos_enable_line_discounts: !!settings.pos_enable_line_discounts,
                pos_enable_total_discounts: !!settings.pos_enable_total_discounts,
                pos_line_discount_user: settings.pos_line_discount_user ?? null,
                pos_line_discount_group: settings.pos_line_discount_group ?? "",
                pos_global_discount_user: settings.pos_global_discount_user ?? null,
                pos_global_discount_group: settings.pos_global_discount_group ?? "",
                credit_auto_block_days: settings.credit_auto_block_days ?? null,
            }, { keepDirtyValues: true })
        }
    }, [settings, form])

    const watchedValues = form.watch()

    const onSave = useCallback(async (data: SalesFormValues) => {
        await updateSettings(data as SalesSettingsUpdatePayload)
    }, [updateSettings])

    const validate = useCallback((values: SalesFormValues) => {
        const result = salesSchema.safeParse(values)
        return result.success ? true : result.error.issues[0]?.message ?? "Revise los valores ingresados."
    }, [])

    const { status, invalidReason, lastSavedAt, retry } = useAutoSaveForm({ form, onSave, validate })

    useUnsavedChangesGuard(status)
    useSettingsSaveStatus({ status, invalidReason, lastSavedAt, retry })

    return (
        <SkeletonShell isLoading={isLoading && !settings} ariaLabel="Cargando configuración...">
            <div className="w-full space-y-6">
                <Form {...form}>
                    <form className="mt-6 space-y-6">
                        <FadeIn key={activeTab}>
                        {activeTab === "credit" && (
                            <Section
                                title="Crédito y cartera"
                                description="Configure el crédito preaprobado del POS y el umbral de mora para bloqueo automático. Deje los días vacíos para desactivar esta política."
                            >
                                <FormField control={form.control} name="pos_default_credit_percentage" render={({ field, fieldState }) => (
                                    <Section.Row
                                        title="Crédito preaprobado POS"
                                        description="Porcentaje asignado por defecto si el cliente no tiene línea de crédito."
                                        control={(
                                            <div className="w-32">
                                                <Input aria-label="Crédito preaprobado POS (%)" type="number" value={Number.isNaN(field.value) ? "" : field.value} onChange={(event) => field.onChange(event.target.value === "" ? Number.NaN : Number(event.target.value))} min={0} max={100} step={0.01} className="h-control-md font-mono" aria-invalid={!!fieldState.error} />
                                                {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                            </div>
                                        )}
                                    />
                                )} />
                                <FormField control={form.control} name="credit_auto_block_days" render={({ field, fieldState }) => (
                                    <Section.Row
                                        title="Días de mora para auto-bloqueo"
                                        description="Días máximos antes de restringir el crédito automáticamente. Vacío desactiva la política."
                                        control={(
                                            <div className="w-32">
                                                <Input aria-label="Días de mora para auto-bloqueo" type="number" value={field.value ?? ""} onChange={(event) => field.onChange(event.target.value ? Number(event.target.value) : null)} min={1} step={1} placeholder="Desactivado" className="h-control-md font-mono" aria-invalid={!!fieldState.error} />
                                                {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                            </div>
                                        )}
                                    />
                                )} />
                            </Section>
                    )}

                    {activeTab === "config_pos" && (
                            <Section title="Parámetros operativos POS" description="Configure el comportamiento y los permisos del punto de venta.">
                                <FormField control={form.control} name="pos_enable_line_discounts" render={({ field }) => (
                                    <Section.Row
                                        title="Descuentos por línea"
                                        description={field.value ? "Habilitados en el carrito" : "Deshabilitados"}
                                        control={<Switch aria-label="Descuentos por línea" checked={field.value} onCheckedChange={field.onChange} />}
                                    />
                                )} />
                                {watchedValues.pos_enable_line_discounts && (
                                    <Section.Row
                                        title="Permiso para descuentos por línea"
                                        description="Seleccione si autoriza a un usuario o a un grupo."
                                        control={<DiscountPermissionControl form={form} userField="pos_line_discount_user" groupField="pos_line_discount_group" />}
                                    />
                                )}
                                <FormField control={form.control} name="pos_enable_total_discounts" render={({ field }) => (
                                    <Section.Row
                                        title="Descuentos globales"
                                        description={field.value ? "Habilitados sobre el total" : "Deshabilitados"}
                                        control={<Switch aria-label="Descuentos globales" checked={field.value} onCheckedChange={field.onChange} />}
                                    />
                                )} />
                                {watchedValues.pos_enable_total_discounts && (
                                    <Section.Row
                                        title="Permiso para descuentos globales"
                                        description="Seleccione si autoriza a un usuario o a un grupo."
                                        control={<DiscountPermissionControl form={form} userField="pos_global_discount_user" groupField="pos_global_discount_group" />}
                                    />
                                )}
                            </Section>
                    )}
                    </FadeIn>
                </form>
            </Form>
            </div>
        </SkeletonShell>
    )
}

