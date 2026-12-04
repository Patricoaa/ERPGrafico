"use client"

import { useCallback } from "react"
import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { parseISO } from "date-fns"
import { Button } from "@/components/ui/button"
import { Form, FormField } from "@/components/ui/form"
import { DatePicker, FadeIn, Banner, SkeletonShell, useSettingsSaveStatus, Section } from "@/components/shared"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { useAutoSaveForm } from "@/hooks/useAutoSaveForm"
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard"
import { toDateOnlyISO } from "@/lib/utils"
import {
    useTerminalProviders,
    useTerminalSyncSettings,
    useUpdateTerminalSyncSettings,
} from "@/features/treasury"
import type { TerminalSyncSettings } from "@/features/treasury"

import { MIN_INTERVAL_MINUTES, terminalSyncSettingsSchema, validateTerminalSyncSettings, type TerminalSyncSettingsFormValues } from "./TreasurySettingsView.schema"

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, hour) => ({
    value: String(hour),
    label: `${String(hour).padStart(2, "0")}:00`,
}))

const UNIT_OPTIONS = [
    { value: "MINUTES", label: "Minutos" },
    { value: "HOURS", label: "Horas" },
    { value: "DAYS", label: "Días" },
]

function toFormValues(settings: TerminalSyncSettings): TerminalSyncSettingsFormValues {
    return {
        enabled: settings.enabled,
        run_hour: settings.run_hour,
        interval_value: settings.interval_value,
        interval_unit: settings.interval_unit,
        lookback_days: settings.lookback_days,
        history_start_date: settings.history_start_date,
        max_retries: settings.max_retries,
        retry_delay_minutes: settings.retry_delay_minutes,
    }
}

const numberValue = (value: number) => (Number.isNaN(value) ? "" : value)
const parseNumber = (raw: string) => (raw === "" ? Number.NaN : Number(raw))

function TerminalSyncSettingsPanel({ settings }: { settings: TerminalSyncSettings }) {
    const { updateSettings } = useUpdateTerminalSyncSettings()
    const { providers } = useTerminalProviders()
    const hasTuuProvider = providers.some((p) => p.provider_type === "TUU" && p.has_api_key)

    const form = useForm<TerminalSyncSettingsFormValues>({
        resolver: zodResolver(terminalSyncSettingsSchema),
        mode: "onChange",
        defaultValues: toFormValues(settings),
    })

    const intervalUnit = form.watch("interval_unit")

    const onSave = useCallback(async (data: TerminalSyncSettingsFormValues) => {
        await updateSettings(data)
    }, [updateSettings])

    const { status, invalidReason, lastSavedAt, retry } = useAutoSaveForm({
        form,
        onSave,
        validate: validateTerminalSyncSettings,
    })

    useSettingsSaveStatus({ status, invalidReason, lastSavedAt, retry })
    useUnsavedChangesGuard(status)

    return (
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
            <FadeIn className="w-full">
                <div className="space-y-6 mt-6 pb-6">

                    {!hasTuuProvider && (
                        <Banner tone="warning">
                            No hay proveedores TUU con API key configurada, por lo que no hay ventas que sincronizar.{" "}
                            <Link href="/treasury/terminal-cobro/providers" className="font-medium text-primary underline underline-offset-2">
                                Configurar proveedores
                            </Link>
                        </Banner>
                    )}

                    <Form {...form}>
                        <Section
                            title="Sincronización automática"
                            description={(
                                <>
                                    Trae periódicamente las ventas de los terminales TUU. El historial de ejecuciones está en{" "}
                                    <Link href="/treasury/terminal-cobro/imports" className="font-medium text-primary underline underline-offset-2">
                                        Terminal de cobro → Importaciones
                                    </Link>.
                                </>
                            )}
                        >
                                <FormField
                                    control={form.control}
                                    name="enabled"
                                    render={({ field }) => (
                                        <Section.Row
                                            title="Sincronización automática"
                                            description={field.value ? "Habilitada" : "Deshabilitada"}
                                            control={(
                                                <Switch aria-label="Sincronización automática" checked={field.value} onCheckedChange={field.onChange} />
                                            )}
                                        />
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="interval_value"
                                    render={({ field, fieldState }) => (
                                        <Section.Row
                                            title="Frecuencia"
                                            description={intervalUnit === "MINUTES" ? `Intervalo de sincronización (mínimo ${MIN_INTERVAL_MINUTES} minutos).` : "Intervalo de sincronización (mínimo 1)."}
                                            control={(
                                                <div className="w-28">
                                                    <Input aria-label="Frecuencia de sincronización" type="number" value={numberValue(field.value)} onChange={(event) => field.onChange(parseNumber(event.target.value))} min={intervalUnit === "MINUTES" ? MIN_INTERVAL_MINUTES : 1} step={1} className="h-control-md" aria-invalid={!!fieldState.error} />
                                                    {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                                </div>
                                            )}
                                        />
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="interval_unit"
                                    render={({ field, fieldState }) => (
                                        <Section.Row
                                            title="Unidad de frecuencia"
                                            control={(
                                                <div className="w-36">
                                                    <Select value={field.value} onValueChange={field.onChange}>
                                                        <SelectTrigger aria-label="Unidad de frecuencia" className="h-control-md w-full bg-transparent"><SelectValue /></SelectTrigger>
                                                        <SelectContent position="popper" align="start" className="w-[var(--radix-select-trigger-width)]">
                                                            {UNIT_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
                                                        </SelectContent>
                                                    </Select>
                                                    {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                                </div>
                                            )}
                                        />
                                    )}
                                />
                                {intervalUnit === "DAYS" && (
                                    <FormField
                                        control={form.control}
                                        name="run_hour"
                                        render={({ field, fieldState }) => (
                                            <Section.Row
                                                title="Hora de ejecución"
                                                control={(
                                                    <div className="w-32">
                                                        <Select value={Number.isNaN(field.value) ? "" : String(field.value)} onValueChange={(value) => field.onChange(Number(value))}>
                                                            <SelectTrigger aria-label="Hora de ejecución" className="h-control-md w-full bg-transparent"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                                                            <SelectContent position="popper" align="start" className="w-[var(--radix-select-trigger-width)]">
                                                                {HOUR_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
                                                            </SelectContent>
                                                        </Select>
                                                        {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                                    </div>
                                                )}
                                            />
                                        )}
                                    />
                                )}
                                <FormField
                                    control={form.control}
                                    name="lookback_days"
                                    render={({ field, fieldState }) => (
                                        <Section.Row
                                            title="Días hacia atrás a revisar"
                                            description="Ventana de consulta histórica (1–60 días)."
                                            control={(
                                                <div className="w-28">
                                                    <Input aria-label="Días hacia atrás a revisar" type="number" value={numberValue(field.value)} onChange={(event) => field.onChange(parseNumber(event.target.value))} min={1} max={60} step={1} className="h-control-md" aria-invalid={!!fieldState.error} />
                                                    {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                                </div>
                                            )}
                                        />
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="history_start_date"
                                    render={({ field, fieldState }) => (
                                        <Section.Row
                                            title="Fecha de inicio del historial"
                                            control={(
                                                <label className="block w-48">
                                                    <span className="sr-only">Fecha de inicio del historial</span>
                                                    <DatePicker date={field.value ? parseISO(field.value) : undefined} onDateChange={(date) => field.onChange(date ? toDateOnlyISO(date) : null)} placeholder="Sin fecha de inicio" className="w-full justify-between rounded-sm border border-input px-2 hover:bg-accent/40" />
                                                </label>
                                            )}
                                            meta={fieldState.error?.message && <span className="text-destructive">{fieldState.error.message}</span>}
                                        />
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="max_retries"
                                    render={({ field, fieldState }) => (
                                        <Section.Row
                                            title="Reintentos máximos"
                                            description="Cantidad de intentos adicionales (0–10)."
                                            control={(
                                                <div className="w-28">
                                                    <Input aria-label="Reintentos máximos" type="number" value={numberValue(field.value)} onChange={(event) => field.onChange(parseNumber(event.target.value))} min={0} max={10} step={1} className="h-control-md" aria-invalid={!!fieldState.error} />
                                                    {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                                </div>
                                            )}
                                        />
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="retry_delay_minutes"
                                    render={({ field, fieldState }) => (
                                        <Section.Row
                                            title="Minutos entre reintentos"
                                            description="Espera entre reintentos (1–120 minutos)."
                                            control={(
                                                <div className="w-28">
                                                    <Input aria-label="Minutos entre reintentos" type="number" value={numberValue(field.value)} onChange={(event) => field.onChange(parseNumber(event.target.value))} min={1} max={120} step={1} className="h-control-md" aria-invalid={!!fieldState.error} />
                                                    {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                                </div>
                                            )}
                                        />
                                    )}
                                />
                        </Section>
                    </Form>

                </div>
            </FadeIn>
        </div>
    )
}

export function TreasurySettingsView() {
    const { settings, isLoading, isError, refetch } = useTerminalSyncSettings()
    if (isError && !settings) {
        return (
            <Banner
                tone="destructive"
                className="w-full mt-6"
                title="No se pudo cargar la configuración del terminal de cobro"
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
        <SkeletonShell isLoading={isLoading || !settings} ariaLabel="Cargando configuración del terminal de cobro">
            {settings && <TerminalSyncSettingsPanel settings={settings} />}
        </SkeletonShell>
    )
}
