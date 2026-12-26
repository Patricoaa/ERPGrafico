"use client"

import { useCallback } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { parseISO } from "date-fns"
import { Button } from "@/components/ui/button"
import { Form, FormField } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Banner, DatePicker, FadeIn, Section, SkeletonShell, useSettingsSaveStatus } from "@/components/shared"
import { useAuth } from "@/contexts/AuthContext"
import { useAutoSaveForm } from "@/hooks/useAutoSaveForm"
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard"
import { toDateOnlyISO } from "@/lib/utils"
import { useRcvSettings, useUpdateRcvSettings } from "@/features/accounting"
import type { RcvSettings } from "@/features/accounting"

import {
    fiscalMatchSettingsSchema,
    validateFiscalMatchSettings,
    type FiscalMatchSettingsFormValues,
} from "./FiscalMatchSettingsView.schema"
import { RCV_SETTINGS_PLACEHOLDER } from "./rcvSettingsPlaceholder"

const SETTINGS_PERMISSION = "accounting.change_rcvsettings"

const numberValue = (value: number) => (Number.isNaN(value) ? "" : value)
const parseNumber = (raw: string) => (raw === "" ? Number.NaN : Number(raw))

function FiscalMatchSettingsPanel({ settings }: { settings: RcvSettings }) {
    const { updateSettings } = useUpdateRcvSettings()
    const { can } = useAuth()
    const canChange = can(SETTINGS_PERMISSION)

    const form = useForm<FiscalMatchSettingsFormValues>({
        resolver: zodResolver(fiscalMatchSettingsSchema),
        mode: "onChange",
        defaultValues: {
            fiscal_match_start_date: settings.fiscal_match_start_date,
            terminal_match_window_minutes: settings.terminal_match_window_minutes,
        },
    })

    const onSave = useCallback(async (data: FiscalMatchSettingsFormValues) => {
        await updateSettings(data)
    }, [updateSettings])

    const { status, invalidReason, lastSavedAt, retry } = useAutoSaveForm({
        form,
        onSave,
        validate: validateFiscalMatchSettings,
        enabled: canChange,
    })

    useUnsavedChangesGuard(status)
    useSettingsSaveStatus({ status, invalidReason, lastSavedAt, retry })

    return (
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
            <FadeIn className="w-full">
                <div className="w-full mt-6 pb-6">
                    <Form {...form}>
                        <fieldset disabled={!canChange} className="min-w-0">
                            <Section title="Cuadre" description="Compara los documentos del ERP con las ventas TUU y el RCV del SII. Los documentos anteriores a la fecha de inicio no se evalúan.">
                                <FormField
                                    control={form.control}
                                    name="fiscal_match_start_date"
                                    render={({ field, fieldState }) => (
                                        <Section.Row
                                            title="Fecha de inicio"
                                            description="Los documentos anteriores a esta fecha no se evalúan."
                                            control={(
                                                <label className="block w-48">
                                                    <span className="sr-only">Fecha de inicio del cuadre</span>
                                                    <DatePicker
                                                        date={field.value ? parseISO(field.value) : undefined}
                                                        onDateChange={(date) => field.onChange(date ? toDateOnlyISO(date) : null)}
                                                        placeholder="Sin fecha de inicio"
                                                        disabled={!canChange}
                                                        className="w-full justify-between rounded-sm border border-input px-2 hover:bg-accent/40"
                                                    />
                                                </label>
                                            )}
                                            meta={fieldState.error?.message && <span className="text-destructive">{fieldState.error.message}</span>}
                                        />
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="terminal_match_window_minutes"
                                    render={({ field, fieldState }) => (
                                        <Section.Row
                                            title="Ventana del cuadre TUU"
                                            description="Diferencia máxima entre la venta TUU y el documento (1–240 minutos)."
                                            control={(
                                                <div className="w-28">
                                                    <Input
                                                        aria-label="Ventana del cuadre TUU en minutos"
                                                        type="number"
                                                        value={numberValue(field.value)}
                                                        onChange={(event) => field.onChange(parseNumber(event.target.value))}
                                                        min={1}
                                                        max={240}
                                                        step={1}
                                                        aria-invalid={!!fieldState.error}
                                                        className="h-control-md"
                                                    />
                                                    {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                                </div>
                                            )}
                                        />
                                    )}
                                />
                            </Section>
                        </fieldset>
                    </Form>
                </div>
            </FadeIn>
        </div>
    )
}

/** Contabilidad → Configuración → Cuadre. */
export function FiscalMatchSettingsView() {
    const { settings, isLoading, isError, refetch } = useRcvSettings()
    if (isError && !settings) {
        return (
            <Banner
                tone="destructive"
                className="w-full mt-6"
                title="No se pudo cargar la configuración del Cuadre"
                actions={
                    <Button type="button" variant="outline" onClick={() => void refetch()}>
                        Reintentar
                    </Button>
                }
            >
                Los cambios están deshabilitados para evitar sobrescribir una configuración que no se pudo leer.
            </Banner>
        )
    }
    return (
        <SkeletonShell isLoading={isLoading || !settings} ariaLabel="Cargando configuración del Cuadre">
            <FiscalMatchSettingsPanel settings={settings ?? RCV_SETTINGS_PLACEHOLDER} />
        </SkeletonShell>
    )
}
