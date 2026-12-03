"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { LabeledInput, Section, FormStack } from "@/components/shared"
import { Form, FormField } from "@/components/ui/form"
import { EntityDrawer, useRecordActions } from "@/features/_shared"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { showApiError } from "@/lib/errors"
import { type WarehouseInitialData } from "@/types/forms"
import { useWarehouseMutations } from "../hooks/useWarehouseMutations"
import { useWarehouseRecordActions } from "../hooks/useWarehouseRecordActions"
import { warehouseActions } from "../warehouseActions"
import { WAREHOUSE_FORM_FIELDS, warehouseSchema, type WarehouseFormValues } from "./warehouse/schema"

const EMPTY: WarehouseFormValues = { name: "", code: "", address: "" }

interface WarehouseDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    initialData?: WarehouseInitialData & { is_active?: boolean }
    /** The detail is still loading (ADR-0170): the form stays disabled. */
    recordPending?: boolean
    onSuccess?: () => void
}

/** Bodega — arquetipo catálogo (ADR-0170). */
export function WarehouseDrawer({ open, onOpenChange, initialData, recordPending = false, onSuccess }: WarehouseDrawerProps) {
    const { saveWarehouse } = useWarehouseMutations()
    const [saving, setSaving] = useState(false)

    const form = useForm<WarehouseFormValues>({
        resolver: zodResolver(warehouseSchema),
        defaultValues: initialData ? { ...EMPTY, ...initialData } : EMPTY,
    })
    useInitializeDrawerForm({ form, open, initialData, defaultValues: () => EMPTY, recordPending })

    async function onSubmit(data: WarehouseFormValues) {
        setSaving(true)
        try {
            await saveWarehouse({ id: initialData?.id ?? null, payload: { ...data, address: data.address || "" } })
            form.reset()
            onOpenChange(false)
            onSuccess?.()
        } catch (error: unknown) {
            showApiError(error, "Error al guardar la bodega")
        } finally {
            setSaving(false)
        }
    }

    // Record actions: same definition, confirmation and permission as the row (ADR-0171).
    const recordActions = useWarehouseRecordActions()
    const { forDrawer } = useRecordActions(warehouseActions, recordActions.ctx, "inventory.warehouse")
    const record = initialData?.id != null
        ? { id: initialData.id, name: initialData.name ?? "", is_active: initialData.is_active !== false }
        : null

    return (
        <>
            <EntityDrawer
                archetype="catalog"
                size="simple"
                label="inventory.warehouse"
                record={initialData}
                recordPending={recordPending}
                open={open}
                onOpenChange={onOpenChange}
                actions={forDrawer(record)}
                form={{ id: "warehouse-form", pending: saving, fields: [...WAREHOUSE_FORM_FIELDS] }}
            >
                <Form {...form}>
                    <form id="warehouse-form" onSubmit={form.handleSubmit(onSubmit)}>
                        <Section title="General">
                            <FormStack level="sections">
                                <FormField control={form.control} name="name" render={({ field, fieldState }) => (
                                    <LabeledInput label="Nombre" required placeholder="Ej: Bodega Central" error={fieldState.error?.message} {...field} />
                                )} />
                                <FormField control={form.control} name="code" render={({ field, fieldState }) => (
                                    <LabeledInput label="Código interno" required placeholder="Ej: BOD-01" error={fieldState.error?.message} {...field} />
                                )} />
                                <FormField control={form.control} name="address" render={({ field, fieldState }) => (
                                    <LabeledInput label="Dirección" placeholder="Ej: Av. Industrial 1234, Santiago" error={fieldState.error?.message} {...field} />
                                )} />
                            </FormStack>
                        </Section>
                    </form>
                </Form>
            </EntityDrawer>
            {recordActions.dialogs}
        </>
    )
}
