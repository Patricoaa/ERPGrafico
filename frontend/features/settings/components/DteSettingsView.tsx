"use client"

import React from "react"
import { useForm, type UseFormReturn } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useBillingSettings } from "../hooks/useBillingSettings"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Form, FormField } from "@/components/ui/form"
import { Banner, SkeletonShell, useSettingsSaveStatus, Section } from "@/components/shared"
import { useAutoSaveForm } from "@/hooks/useAutoSaveForm"
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard"

import {
    DTE_TYPE_IDS,
    DTE_TYPE_OPTIONS,
    dteSideSchema,
    type ConfigurableDteType,
    type DteSideFormValues,
} from "./DteSettingsView.schema"

/** Lado del flujo DTE. Ventas emite; Compras recibe (ADR-0089). */
export type DteSide = "emit" | "receive"

const FIELD_BY_SIDE: Record<DteSide, "allowed_dte_types_emit" | "allowed_dte_types_receive"> = {
    emit: "allowed_dte_types_emit",
    receive: "allowed_dte_types_receive",
}

const CARD_BY_SIDE: Record<DteSide, { title: string; description: string }> = {
    emit: {
        title: "Documentos a Emitir (Ventas/POS)",
        description: "Seleccione qué tipos de documentos están habilitados para ser emitidos.",
    },
    receive: {
        title: "Documentos a Recibir (Compras)",
        description: "Seleccione qué tipos de documentos están habilitados para ser registrados.",
    },
}

interface DteSettingsViewProps {
    /** `emit` (Ventas/POS) o `receive` (Compras). Cada módulo guarda solo su mitad. */
    side: DteSide
}

/**
 * Configuración DTE por lado (ADR-0089). Antes existía una vista duplicada; ahora cada módulo comercial edita únicamente su mitad.
 * Mismo endpoint de PATCH parcial sobre `AccountingSettings` — sin migración.
 */
export function DteSettingsView({ side }: DteSettingsViewProps) {
    const { settings, isLoading, isError, refetch, updateSettings } = useBillingSettings()
    const field = FIELD_BY_SIDE[side]
    const card = CARD_BY_SIDE[side]

    const form = useForm<DteSideFormValues>({
        resolver: zodResolver(dteSideSchema),
        defaultValues: { allowed_dte_types: [] },
    })

    React.useEffect(() => {
        if (settings) {
            const configuredTypes = settings[field] || []
            form.reset({
                allowed_dte_types: configuredTypes.length > 0
                    ? configuredTypes as ConfigurableDteType[]
                    : [...DTE_TYPE_IDS],
            }, { keepDirtyValues: true })
        }
    }, [settings, field, form])

    const onSave = React.useCallback(async (data: DteSideFormValues) => {
        await updateSettings({ [field]: data.allowed_dte_types })
    }, [updateSettings, field])

    const validate = React.useCallback((values: DteSideFormValues) => {
        const result = dteSideSchema.safeParse(values)
        return result.success ? true : result.error.issues[0]?.message ?? "Revise los tipos seleccionados."
    }, [])

    const { status, invalidReason, lastSavedAt, retry } = useAutoSaveForm({ form, onSave, validate })

    useUnsavedChangesGuard(status)
    useSettingsSaveStatus({ status, invalidReason, lastSavedAt, retry })

    if (isError) {
        return (
            <Banner
                tone="destructive"
                className="w-full"
                title="No se pudo cargar la configuración DTE"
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
        <SkeletonShell isLoading={isLoading && !settings} ariaLabel="Cargando configuración...">
            <div className="w-full space-y-6">
                <Form {...form}>
                    <form className="mt-6 space-y-6">
                        <DTEConfigSection
                            form={form}
                            name="allowed_dte_types"
                            title={card.title}
                            description={card.description}
                        />
                    </form>
                </Form>
            </div>
        </SkeletonShell>
    )
}

export default DteSettingsView

interface DTEConfigSectionProps {
    form: UseFormReturn<DteSideFormValues>
    name: "allowed_dte_types"
    title: string
    description: string
}

function DTEConfigSection({ form, name, title, description }: DTEConfigSectionProps) {
    return (
        <Section title={title} description={`${description} Mantenga al menos un tipo habilitado.`}>
                <FormField
                    control={form.control}
                    name={name}
                    render={({ field }) => (
                        <>
                            {DTE_TYPE_OPTIONS.map((type) => {
                                const selectedTypes = field.value ?? []
                                const checked = selectedTypes.includes(type.id)
                                return (
                                    <Section.Row
                                        key={type.id}
                                        title={type.label}
                                        description={`Código SII: ${type.code}`}
                                        control={(
                                            <Checkbox
                                                checked={checked}
                                                disabled={checked && selectedTypes.length === 1}
                                                aria-label={type.label}
                                                onCheckedChange={(nextChecked) => {
                                                    if (nextChecked) {
                                                        field.onChange([...selectedTypes, type.id])
                                                    } else if (selectedTypes.length > 1) {
                                                        field.onChange(selectedTypes.filter((value) => value !== type.id))
                                                    }
                                                }}
                                            />
                                        )}
                                    />
                                )
                            })}
                        </>
                    )}
                />
        </Section>
    )
}
