"use client"

import { useCallback, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { Form, FormField } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Banner, DatePicker, FadeIn, Section, SkeletonShell, SubmitButton, useSettingsSaveStatus } from "@/components/shared"
import { Collection, useEntityCollection } from "@/components/entity-view"
import { Can } from "@/components/auth"
import { useAuth } from "@/contexts/AuthContext"
import { useAutoSaveForm } from "@/hooks/useAutoSaveForm"
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard"
import { formatRUT } from "@/lib/utils/format"
import { toDateOnlyISO } from "@/lib/utils"
import { parseISO } from "date-fns"
import {
    formatRcvPeriod,
    rcvApiKeyEntity,
    rcvApiKeyViews,
    useRcvApiKeys,
    useRcvSettings,
    useUpdateRcvSettings,
} from "@/features/accounting"
import type { RcvApiKey, RcvSettings } from "@/features/accounting"

import { RcvApiKeyModal } from "./RcvApiKeyModal"
import { rcvSettingsSchema, validateRcvSettings, type RcvSettingsFormValues } from "./RcvSettingsView.schema"

const SETTINGS_PERMISSION = "accounting.change_rcvsettings"

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, hour) => ({
    value: String(hour),
    label: `${String(hour).padStart(2, "0")}:00`,
}))

function toFormValues(settings: RcvSettings): RcvSettingsFormValues {
    return {
        company_rut: settings.company_rut,
        user_rut: settings.user_rut,
        enabled: settings.enabled,
        interval_days: settings.interval_days,
        run_hour: settings.run_hour,
        include_purchases: settings.include_purchases,
        include_sales: settings.include_sales,
        fiscal_match_start_date: settings.fiscal_match_start_date,
        terminal_match_window_minutes: settings.terminal_match_window_minutes,
    }
}

const numberValue = (value: number) => (Number.isNaN(value) ? "" : value)
const parseNumber = (raw: string) => (raw === "" ? Number.NaN : Number(raw))

/** La clave SII es de solo escritura: nunca se precarga y se limpia tras guardar. Mutación aparte del autosave. */
function SiiPasswordField({ hasPassword }: { hasPassword: boolean }) {
    const { updateSettings, isUpdating } = useUpdateRcvSettings()
    const [changing, setChanging] = useState(!hasPassword)
    const [password, setPassword] = useState("")

    const save = async () => {
        try {
            await updateSettings({ sii_password: password })
            setPassword("")
            setChanging(false)
        } catch {
            // El hook ya muestra el error; se conserva lo escrito para reintentar.
        }
    }

    if (!changing) {
        return (
            <Section.Row
                title="Clave del SII"
                description="Configurada y cifrada; no se vuelve a mostrar."
                actions={(
                    <Can permission={SETTINGS_PERMISSION}>
                        <Button type="button" variant="ghost" size="sm" onClick={() => setChanging(true)}>
                            Cambiar
                        </Button>
                    </Can>
                )}
            />
        )
    }

    return (
        <Section.Row
            title="Clave del SII"
            description="Se guarda cifrada y no se vuelve a mostrar."
            control={(
                <Input
                    type="password"
                    autoComplete="new-password"
                    aria-label="Clave del SII"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Ingrese la clave del SII"
                    className="h-control-md w-44"
                />
            )}
            actions={(
                <div className="flex shrink-0 items-center gap-1">
                    <Can permission={SETTINGS_PERMISSION}>
                        <SubmitButton type="button" size="sm" loading={isUpdating} disabled={password.trim() === ""} onClick={() => void save()}>
                            Guardar clave
                        </SubmitButton>
                        {hasPassword && (
                            <Button type="button" variant="ghost" size="sm" onClick={() => { setPassword(""); setChanging(false) }}>
                                Cancelar
                            </Button>
                        )}
                    </Can>
                </div>
            )}
        />
    )
}

function ApiKeysCard() {
    const { apiKeys, isLoading, isError, refetch } = useRcvApiKeys()
    const [selected, setSelected] = useState<RcvApiKey | null>(null)
    const [creating, setCreating] = useState(false)
    const collection = useEntityCollection(
        rcvApiKeyEntity,
        { rows: apiKeys, rowCount: apiKeys.length, isLoading, isRefetching: false, error: isError, refetch },
        { pagination: { mode: "none" } },
    )

    return (
        <section className="space-y-4">
            <Section.Header
                title="API keys de SimpleAPI"
                description="El cupo lo controla SimpleAPI. Se usa primero la key con menos consultas este mes; si SimpleAPI responde que una no tiene cupo, se pasa a la siguiente."
                actions={
                    <Can permission="accounting.add_rcvapikey">
                        <Button type="button" onClick={() => setCreating(true)}>
                            Agregar API key
                        </Button>
                    </Can>
                }
            />
            <Collection.Root collection={collection} label="API keys de SimpleAPI" onOpen={(row) => setSelected(row)}>
                <Collection.View
                    table={rcvApiKeyViews.table}
                    emptyTitle="Sin API keys"
                    emptyDescription="Agrega una API key de SimpleAPI para poder importar el RCV."
                />
            </Collection.Root>
            <RcvApiKeyModal
                key={selected?.id ?? "new"}
                apiKey={selected}
                open={creating || selected !== null}
                onOpenChange={(open) => {
                    if (!open) {
                        setCreating(false)
                        setSelected(null)
                    }
                }}
            />
        </section>
    )
}

function RcvSettingsPanel({ settings }: { settings: RcvSettings }) {
    const { updateSettings } = useUpdateRcvSettings()
    const { can } = useAuth()
    const canChange = can(SETTINGS_PERMISSION)

    const form = useForm<RcvSettingsFormValues>({
        resolver: zodResolver(rcvSettingsSchema),
        mode: "onChange",
        defaultValues: toFormValues(settings),
    })

    // Autoguardado sin la clave SII: esa viaja por su propia mutación.
    const onSave = useCallback(async (data: RcvSettingsFormValues) => {
        await updateSettings(data)
    }, [updateSettings])

    const { status, invalidReason, lastSavedAt, retry } = useAutoSaveForm({
        form,
        onSave,
        validate: validateRcvSettings,
        enabled: canChange,
    })

    useUnsavedChangesGuard(status)
    useSettingsSaveStatus({ status, invalidReason, lastSavedAt, retry })

    const nextPeriod = formatRcvPeriod(settings.next_period.year, settings.next_period.month)

    return (
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
            <FadeIn className="w-full">
                <div className="w-full space-y-6 mt-6 pb-6">
                    <Form {...form}>
                        <fieldset disabled={!canChange} className="space-y-8 min-w-0">
                            <Section title="Credenciales SII" description="Datos de acceso al portal del SII para consultar el RCV.">
                                    <FormField
                                        control={form.control}
                                        name="company_rut"
                                        render={({ field, fieldState }) => (
                                            <Section.Row
                                                title="RUT de la empresa"
                                                description="Identificador tributario de la empresa."
                                                control={(
                                                    <div className="w-44">
                                                        <Input
                                                            aria-label="RUT de la empresa"
                                                            placeholder="76.123.456-7"
                                                            {...field}
                                                            onBlur={() => {
                                                                field.onChange(formatRUT(field.value))
                                                                field.onBlur()
                                                            }}
                                                            aria-invalid={!!fieldState.error}
                                                            className="h-control-md"
                                                        />
                                                        {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                                    </div>
                                                )}
                                            />
                                        )}
                                    />
                                    <FormField
                                        control={form.control}
                                        name="user_rut"
                                        render={({ field, fieldState }) => (
                                            <Section.Row
                                                title="RUT del usuario"
                                                description="RUT de la persona que accede al portal del SII."
                                                control={(
                                                    <div className="w-44">
                                                        <Input
                                                            aria-label="RUT del usuario"
                                                            placeholder="12.345.678-9"
                                                            {...field}
                                                            onBlur={() => {
                                                                field.onChange(formatRUT(field.value))
                                                                field.onBlur()
                                                            }}
                                                            aria-invalid={!!fieldState.error}
                                                            className="h-control-md"
                                                        />
                                                        {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                                    </div>
                                                )}
                                            />
                                        )}
                                    />
                                    <SiiPasswordField hasPassword={settings.has_sii_password} />
                            </Section>

                            <Section title="Importación automática" description="Consulta periódicamente el RCV del SII y registra los documentos nuevos.">
                                    <FormField
                                        control={form.control}
                                        name="enabled"
                                        render={({ field }) => (
                                            <Section.Row
                                                title="Importación automática"
                                                description={field.value ? "Habilitada" : "Deshabilitada"}
                                                control={(
                                                    <Switch
                                                        aria-label="Importación automática"
                                                        checked={field.value}
                                                        onCheckedChange={field.onChange}
                                                        disabled={!canChange}
                                                    />
                                                )}
                                            />
                                        )}
                                    />
                                    <FormField
                                        control={form.control}
                                        name="interval_days"
                                        render={({ field, fieldState }) => (
                                            <Section.Row
                                                title="Frecuencia"
                                                description="Intervalo entre consultas automáticas (1–60 días)."
                                                control={(
                                                    <div className="w-28">
                                                        <Input
                                                            aria-label="Frecuencia en días"
                                                            type="number"
                                                            value={numberValue(field.value)}
                                                            onChange={(event) => field.onChange(parseNumber(event.target.value))}
                                                            min={1}
                                                            max={60}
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
                                    <FormField
                                        control={form.control}
                                        name="run_hour"
                                        render={({ field, fieldState }) => (
                                            <Section.Row
                                                title="Hora de ejecución"
                                                description="Hora local en que se inicia la consulta."
                                                control={(
                                                    <div className="w-32">
                                                        <Select
                                                            value={Number.isNaN(field.value) ? "" : String(field.value)}
                                                            onValueChange={(value) => field.onChange(Number(value))}
                                                            disabled={!canChange}
                                                        >
                                                            <SelectTrigger aria-label="Hora de ejecución" className="h-control-md w-full bg-transparent">
                                                                <SelectValue placeholder="Seleccionar" />
                                                            </SelectTrigger>
                                                            <SelectContent position="popper" align="start" className="w-[var(--radix-select-trigger-width)]">
                                                                {HOUR_OPTIONS.map((option) => (
                                                                    <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                                                                ))}
                                                            </SelectContent>
                                                        </Select>
                                                        {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                                    </div>
                                                )}
                                            />
                                        )}
                                    />
                                    <FormField
                                        control={form.control}
                                        name="include_purchases"
                                        render={({ field, fieldState }) => (
                                            <Section.Row
                                                title="Compras"
                                                description="Incluir documentos recibidos en el RCV."
                                                control={(
                                                    <Switch
                                                        aria-label="Incluir compras en el RCV"
                                                        checked={field.value}
                                                        onCheckedChange={field.onChange}
                                                        disabled={!canChange}
                                                    />
                                                )}
                                                meta={fieldState.error?.message && <span className="text-destructive">{fieldState.error.message}</span>}
                                            />
                                        )}
                                    />
                                    <FormField
                                        control={form.control}
                                        name="include_sales"
                                        render={({ field }) => (
                                            <Section.Row
                                                title="Ventas"
                                                description="Incluir documentos emitidos en el RCV."
                                                control={(
                                                    <Switch
                                                        aria-label="Incluir ventas en el RCV"
                                                        checked={field.value}
                                                        onCheckedChange={field.onChange}
                                                        disabled={!canChange}
                                                    />
                                                )}
                                            />
                                        )}
                                    />
                                    <Section.Row variant="stat" plain title="Próxima consulta" value={nextPeriod} />
                                    <Section.Row variant="stat" plain title="Consumo estimado" value={`${settings.estimated_monthly_queries} consultas/mes`} />
                            </Section>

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

                    <ApiKeysCard />
                </div>
            </FadeIn>
        </div>
    )
}

export function RcvSettingsView() {
    const { settings, isLoading, isError, refetch } = useRcvSettings()
    if (isError && !settings) {
        return (
            <Banner
                tone="destructive"
                className="w-full mt-6"
                title="No se pudo cargar la configuración RCV / SII"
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
        <SkeletonShell isLoading={isLoading || !settings} ariaLabel="Cargando configuración RCV / SII">
            {settings && <RcvSettingsPanel settings={settings} />}
        </SkeletonShell>
    )
}
