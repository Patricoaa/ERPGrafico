"use client"

import { useState } from "react"
import { useForm, Controller } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import { LabeledInput, LabeledSelect, MultiSelectTagInput, Section } from "@/components/shared"
import { Form, FormField } from "@/components/ui/form"
import { EntityDrawer, useRecordActions } from "@/features/_shared"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { useTerminalDevices, useTerminalProviders } from "../hooks/useTerminalProviders"
import { useDeviceRecordActions } from "../hooks/useTerminalRecordActions"
import type { PaymentTerminalDevice, PaymentTerminalProvider } from "../types"
import { deviceActions } from "./deviceActions"
import { deviceSchema, type DeviceFormValues } from "./deviceDrawerSchema"

const EMPTY: DeviceFormValues = { name: "", provider: "", serial_number: "", model: "", supported_payment_methods: ["1", "2"] }
const FIELDS = ["name", "provider", "serial_number", "model", "supported_payment_methods"]

interface DeviceDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    device?: PaymentTerminalDevice | null
    providers?: PaymentTerminalProvider[]
    /** The detail is still loading (ADR-0170): the form stays disabled. */
    recordPending?: boolean
    onSuccess?: () => void
}

/** Terminal de cobro vinculado a su proveedor — arquetipo catálogo (ADR-0170). */
export function DeviceDrawer({ open, onOpenChange, device, providers: providersProp, recordPending = false, onSuccess }: DeviceDrawerProps) {
    const { createDevice, updateDevice } = useTerminalDevices()
    const { providers: fetchedProviders } = useTerminalProviders()
    const providers = providersProp ?? fetchedProviders
    const [loading, setLoading] = useState(false)

    const form = useForm<DeviceFormValues>({ resolver: zodResolver(deviceSchema), defaultValues: EMPTY })
    useInitializeDrawerForm({
        form,
        open,
        initialData: device,
        recordPending,
        defaultValues: () => EMPTY,
        mapData: (data) => ({
            name: data.name,
            provider: data.provider.toString(),
            serial_number: data.serial_number,
            model: data.model || "",
            supported_payment_methods: (data.supported_payment_methods || []).map((m: number) => m.toString()),
        }),
    })

    // Record actions: same definition, confirmation and permission as the row (ADR-0171).
    const recordActions = useDeviceRecordActions({ onDeleted: () => { onOpenChange(false); onSuccess?.() } })
    const { forDrawer } = useRecordActions(deviceActions, recordActions.ctx, "treasury.terminaldevice")

    const onSubmit = async (values: DeviceFormValues) => {
        if (!values.provider) {
            toast.error("Seleccione un proveedor")
            return
        }
        setLoading(true)
        try {
            const data = {
                name: values.name,
                provider: parseInt(values.provider),
                serial_number: values.serial_number,
                model: values.model || undefined,
                supported_payment_methods: (values.supported_payment_methods || []).map(v => parseInt(v)),
            }
            // Editing keeps the device's state: only a new device starts active.
            if (device) await updateDevice({ id: device.id, data })
            else await createDevice({ ...data, is_active: true })
            onSuccess?.()
            onOpenChange(false)
        } catch {
            // Error handled by hook
        } finally {
            setLoading(false)
        }
    }

    return (
        <>
            <EntityDrawer
                archetype="catalog"
                size="medium"
                label="treasury.terminaldevice"
                record={device}
                recordPending={recordPending}
                open={open}
                onOpenChange={onOpenChange}
                actions={forDrawer(device)}
                form={{ id: "device-form", pending: loading, fields: FIELDS }}
            >
                <Form {...form}>
                    <form id="device-form" onSubmit={form.handleSubmit(onSubmit)}>
                        <Section title="Información General">
                            <div className="space-y-4 pt-2">
                                    <FormField
                                        control={form.control}
                                        name="name"
                                        render={({ field }) => (
                                            <LabeledInput
                                                label="Nombre descriptivo"
                                                required
                                                {...field}
                                                placeholder="Ej: TUU Caja 01"
                                            />
                                        )}
                                    />

                                    <FormField
                                        control={form.control}
                                        name="provider"
                                        render={({ field }) => (
                                            <LabeledSelect
                                                label="Proveedor"
                                                required
                                                value={field.value || ""}
                                                onChange={(v) => field.onChange(v)}
                                                options={providers.map(p => ({ value: p.id.toString(), label: p.name }))}
                                            />
                                        )}
                                    />

                                    <FormField
                                        control={form.control}
                                        name="serial_number"
                                        render={({ field }) => (
                                            <LabeledInput
                                                label="Número de Serie / TID"
                                                required
                                                {...field}
                                                placeholder="Número serie físico"
                                            />
                                        )}
                                    />

                                    <FormField
                                        control={form.control}
                                        name="model"
                                        render={({ field }) => (
                                            <LabeledInput
                                                label="Modelo (opcional)"
                                                {...field}
                                                placeholder="Ej: Pax A920"
                                            />
                                        )}
                                    />

                                    <Controller
                                        control={form.control}
                                        name="supported_payment_methods"
                                        render={({ field }) => (
                                            <MultiSelectTagInput
                                                label="Capacidades del terminal de cobro"
                                                options={[
                                                    { label: "DÉBITO", value: "2" },
                                                    { label: "CRÉDITO", value: "1" }
                                                ]}
                                                value={field.value || []}
                                                onChange={field.onChange}
                                                placeholder="Seleccione capacidades..."
                                                hint="Marque solo los métodos que su terminal de cobro permite procesar."
                                            />
                                        )}
                                    />
                            </div>
                        </Section>
                    </form>
                </Form>
            </EntityDrawer>
            {recordActions.dialogs}
        </>
    )
}

export default DeviceDrawer
