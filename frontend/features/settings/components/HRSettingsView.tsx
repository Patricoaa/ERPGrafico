"use client"

import { useState, useCallback } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import type * as z from "zod"
import { toast } from "sonner"
import { Form, FormField } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Settings2 } from "lucide-react"

import { ActionConfirmModal, SubmitButton, BaseModal, FadeIn, FormStack, LabeledInput, SkeletonShell, ToolbarCreateButton, useSettingsSaveStatus, Section, DataCell } from "@/components/shared"
import { useAutoSaveForm, zodValidate } from "@/hooks/useAutoSaveForm"
import { useInitializeForm } from "@/hooks/useInitializeForm"
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard"
import { AccountSelector } from "@/components/selectors/AccountSelector"
import { useHrSettings } from '@/features/hr'
import type {
    AFP
} from "@/types/hr"

import { useConfirmAction } from "@/hooks/useConfirmAction"


import { globalSettingsSchema, afpSchema, type GlobalHRFormValues, type AFPFormValues } from "./HRSettingsView.schema"

export function HRSettingsView({ activeTab = "global" }: { activeTab?: string }) {
    const { settings, afps, isLoading, updateSettings, createAfp, updateAfp, deleteAfp, refetch } = useHrSettings()

    // Global Settings Form
    const globalForm = useForm<z.infer<typeof globalSettingsSchema>>({
        resolver: zodResolver(globalSettingsSchema),
        defaultValues: {
            uf_current_value: "0",
            utm_current_value: "0",
            min_wage_value: "0",
            loan_deduction_cap_percent: "15",
        }
    })

    // El reset va en un efecto: hacerlo durante el render actualiza los campos ya montados.
    useInitializeForm({
        form: globalForm,
        data: settings ?? undefined,
        mapData: (s) => ({
            uf_current_value: s.uf_current_value,
            utm_current_value: s.utm_current_value,
            min_wage_value: s.min_wage_value || "500000",
            loan_deduction_cap_percent: s.loan_deduction_cap_percent ?? "15",
        }),
    })

    const afpDeleteConfirm = useConfirmAction<number>(async (id) => {
        try {
            await deleteAfp(id)
            toast.success("AFP eliminada")
        } catch {
            toast.error("Error al eliminar AFP")
        }
    })

    const onSaveGlobal = useCallback(async (data: GlobalHRFormValues) => {
        await updateSettings(data)
    }, [updateSettings])

    const { status: globalStatus, invalidReason: globalInvalidReason, lastSavedAt: globalLastSavedAt, retry: globalRetry } = useAutoSaveForm({
        form: globalForm,
        onSave: onSaveGlobal,
        enabled: !isLoading,
        validate: zodValidate(globalSettingsSchema),
    })

    useUnsavedChangesGuard(globalStatus)
    useSettingsSaveStatus({ status: globalStatus, invalidReason: globalInvalidReason, lastSavedAt: globalLastSavedAt, retry: globalRetry })

    return (
        <SkeletonShell isLoading={isLoading} ariaLabel="Cargando configuración de RRHH">
        <div className="w-full flex flex-col flex-1 min-h-0 space-y-6">
            <FadeIn key={activeTab}>
                {/* --- Tab: Global --- */}
                {activeTab === "global" && (
                    <div className="space-y-6 m-0 p-0 border-0 outline-none mt-6">
                        <div className="flex justify-end"></div>
                        <Form {...globalForm}>
                            <Section title="Indicadores económicos" description="Valores oficiales para el cálculo mensual.">
                                        <FormField
                                            control={globalForm.control}
                                            name="uf_current_value"
                                            render={({ field, fieldState }) => (
                                                <Section.Row
                                                    title="Valor UF actual"
                                                    control={(
                                                        <div className="w-36">
                                                            <Input aria-label="Valor UF actual en pesos" type="number" step="1" className="h-control-md font-mono" aria-invalid={!!fieldState.error} {...field} />
                                                            {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                                        </div>
                                                    )}
                                                />
                                            )}
                                        />
                                        <FormField
                                            control={globalForm.control}
                                            name="min_wage_value"
                                            render={({ field, fieldState }) => (
                                                <Section.Row
                                                    title="Sueldo mínimo"
                                                    control={(
                                                        <div className="w-36">
                                                            <Input aria-label="Sueldo mínimo en pesos" type="number" className="h-control-md font-mono" aria-invalid={!!fieldState.error} {...field} />
                                                            {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                                        </div>
                                                    )}
                                                />
                                            )}
                                        />
                                        <FormField
                                            control={globalForm.control}
                                            name="loan_deduction_cap_percent"
                                            render={({ field, fieldState }) => (
                                                <Section.Row
                                                    title="Tope de descuentos"
                                                    description="Porcentaje máximo de haberes; se advierte al asignar anticipos o cuotas."
                                                    control={(
                                                        <div className="w-28">
                                                            <Input aria-label="Tope de descuentos porcentual" type="number" step="1" className="h-control-md font-mono" aria-invalid={!!fieldState.error} {...field} />
                                                            {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                                        </div>
                                                    )}
                                                />
                                            )}
                                        />
                                        <FormField
                                            control={globalForm.control}
                                            name="utm_current_value"
                                            render={({ field, fieldState }) => (
                                                <Section.Row
                                                    title="Valor UTM actual"
                                                    control={(
                                                        <div className="w-36">
                                                            <Input aria-label="Valor UTM actual en pesos" type="number" step="1" className="h-control-md font-mono" aria-invalid={!!fieldState.error} {...field} />
                                                            {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                                        </div>
                                                    )}
                                                />
                                            )}
                                        />
                            </Section>
                        </Form>
                    </div>
                )}

                {/* --- Tab: Previsión --- */}
                {activeTab === "previsional" && (
                    <div className="space-y-6 m-0 p-0 border-0 outline-none mt-6">
                        <Section
                            title="Instituciones previsionales (AFP)"
                            description="Gestión de comisiones para cálculo individual."
                            actions={<AFPDialog onSaved={() => refetch()} onCreate={createAfp} onUpdate={updateAfp} />}
                            isEmpty={afps.length === 0}
                            emptyTitle="Sin instituciones previsionales"
                            emptyDescription="Agrega una AFP para configurar sus comisiones."
                        >
                            {afps.map((afp) => (
                                <Section.Row
                                    key={afp.id}
                                    title={afp.name}
                                    description={afp.account ? "Cuenta pasivo individual centralizada" : "Sin cuenta pasivo individual"}
                                    value={`${afp.percentage}%`}
                                    plain
                                    // La fila alinea arriba por defecto: aquí la comisión y los iconos van al centro.
                                    className="[&>div]:items-center"
                                    actions={(
                                        <div className="flex items-center gap-1">
                                            <AFPDialog afp={afp} onSaved={() => refetch()} onCreate={createAfp} onUpdate={updateAfp} />
                                            <DataCell.Action action="delete" aria-label={`Eliminar ${afp.name}`} onClick={() => afpDeleteConfirm.requestConfirm(afp.id)} />
                                        </div>
                                    )}
                                />
                            ))}
                        </Section>
                    </div>
                )}
            </FadeIn>

            <ActionConfirmModal
                open={afpDeleteConfirm.isOpen}
                onOpenChange={(open) => { if (!open) afpDeleteConfirm.cancel() }}
                onConfirm={afpDeleteConfirm.confirm}
                title="Eliminar AFP"
                description="¿Está seguro de que desea eliminar esta AFP? Se perderá el historial asociado."
                variant="destructive"
            />
        </div>
        </SkeletonShell>
    )
}

// --- DIALOGS ---

function AFPDialog({ afp, onSaved, onCreate, onUpdate }: { afp?: AFP, onSaved: () => void, onCreate: (data: Record<string, unknown>) => Promise<unknown>, onUpdate: (id: number, data: Record<string, unknown>) => Promise<unknown> }) {
    const [open, setOpen] = useState(false)
    const [saving, setSaving] = useState(false)

    const form = useForm<AFPFormValues>({
        resolver: zodResolver(afpSchema),
        defaultValues: afp ? {
            name: afp.name,
            percentage: afp.percentage,
            account: afp.account?.toString() || null,
        } : {
            name: "",
            percentage: "10.00",
            account: null,
        }
    })

    const onSubmit = async (data: AFPFormValues) => {
        setSaving(true)
        try {
            const convertedData = {
                ...data,
                account: data.account ? Number(data.account) : null,
            }
            if (afp) {
                await onUpdate(afp.id, convertedData)
                toast.success("AFP actualizada")
            } else {
                await onCreate(convertedData)
                toast.success("AFP registrada")
            }
            onSaved()
            setOpen(false)
        } catch {
            toast.error("Error al guardar AFP")
        } finally {
            setSaving(false)
        }
    }

    return (
        <>
            {afp ? (
                <Button type="button" variant="ghost" size="icon" className="h-control-xs w-7" aria-label={`Configurar ${afp.name}`} onClick={() => setOpen(true)}>
                    <Settings2 className="h-3.5 w-3.5" />
                </Button>
            ) : (
                <ToolbarCreateButton onClick={() => setOpen(true)} label="Añadir Institución" variant="outline"/>
            )}

            <BaseModal
                open={open}
                onOpenChange={setOpen}
                size="sm"
                title={
                    <div className="text-sm font-black uppercase tracking-widest">
                        Mantenimiento de AFP
                    </div>
                }
                description="Configure las tasas vigentes para las cotizaciones previsionales."
                footer={
                    <div className="flex w-full justify-end">
                        <SubmitButton type="submit" form="afp-form" loading={saving} disabled={saving} className="w-full h-control-lg font-bold uppercase tracking-widest text-2xs">
                            Guardar Institución
                        </SubmitButton>
                    </div>
                }
            >
                <Form {...form}>
                    <form id="afp-form" onSubmit={form.handleSubmit(onSubmit)}>
                        <FormStack>
                            <FormField
                                control={form.control}
                                name="name"
                                render={({ field, fieldState }) => (
                                    <LabeledInput
                                        label="Nombre Legal"
                                        placeholder="Ej: Habitat..."
                                        error={fieldState.error?.message}
                                        {...field}
                                    />
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="percentage"
                                render={({ field, fieldState }) => (
                                    <LabeledInput
                                        label="Comisión Total (%)"
                                        type="number"
                                        step="0.0001"
                                        className="font-mono"
                                        hint="Incluya el 10% obligatorio + la comisión."
                                        error={fieldState.error?.message}
                                        {...field}
                                    />
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="account"
                                render={({ field }) => (
                                    <AccountSelector
                                        label="Cuenta Pasivo Individual"
                                        value={field.value}
                                        onChange={field.onChange}
                                        accountType="LIABILITY"
                                    />
                                )}
                            />
                        </FormStack>
                    </form>
                </Form>
            </BaseModal>
        </>
    )
}
