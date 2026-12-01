"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Archive, ArchiveRestore } from "lucide-react"
import { ActionConfirmModal, LabeledInput, Section, type DocumentActionItem } from "@/components/shared"
import { Form, FormField } from "@/components/ui/form"
import { useAuth } from "@/contexts/AuthContext"
import { EntityDrawer, changePermissionOf } from "@/features/_shared"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { showApiError } from "@/lib/errors"
import { type WarehouseInitialData } from "@/types/forms"
import { useWarehouseMutations } from "../hooks/useWarehouseMutations"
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
    const { saveWarehouse, archiveWarehouse } = useWarehouseMutations()
    const [saving, setSaving] = useState(false)
    const [confirmArchive, setConfirmArchive] = useState(false)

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

    const isActive = initialData?.is_active !== false
    // Archiving is an edit (PATCH is_active): without the change permission it stays visible, disabled.
    const canChange = useAuth().can(changePermissionOf("inventory.warehouse"))
    const gate = canChange ? {} : { disabled: true, disabledReason: "No tienes permiso para editar bodega" }
    const actions: DocumentActionItem[] = initialData?.id ? [
        isActive
            ? { id: "archive", label: "Archivar", icon: Archive, destructive: true, onClick: () => setConfirmArchive(true), ...gate }
            : { id: "restore", label: "Restaurar", icon: ArchiveRestore, onClick: () => setConfirmArchive(true), ...gate },
    ] : []

    async function toggleArchive() {
        if (!initialData?.id) return
        try {
            await archiveWarehouse({ id: initialData.id, is_active: !isActive })
            onSuccess?.()
        } catch (error: unknown) {
            showApiError(error, `No se puede ${isActive ? "archivar" : "restaurar"} la bodega`)
        }
    }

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
                actions={actions}
                form={{ id: "warehouse-form", pending: saving, fields: [...WAREHOUSE_FORM_FIELDS] }}
            >
                <Form {...form}>
                    <form id="warehouse-form" onSubmit={form.handleSubmit(onSubmit)}>
                        <Section title="General">
                            <div className="space-y-6 pt-2">
                                <FormField control={form.control} name="name" render={({ field, fieldState }) => (
                                    <LabeledInput label="Nombre" required placeholder="Ej: Bodega Central" error={fieldState.error?.message} {...field} />
                                )} />
                                <FormField control={form.control} name="code" render={({ field, fieldState }) => (
                                    <LabeledInput label="Código interno" required placeholder="Ej: BOD-01" error={fieldState.error?.message} {...field} />
                                )} />
                                <FormField control={form.control} name="address" render={({ field, fieldState }) => (
                                    <LabeledInput label="Dirección" placeholder="Ej: Av. Industrial 1234, Santiago" error={fieldState.error?.message} {...field} />
                                )} />
                            </div>
                        </Section>
                    </form>
                </Form>
            </EntityDrawer>
            <ActionConfirmModal
                open={confirmArchive}
                onOpenChange={setConfirmArchive}
                onConfirm={toggleArchive}
                title={isActive ? "Archivar bodega" : "Restaurar bodega"}
                description={isActive
                    ? `¿Archivar la bodega ${initialData?.name ?? ""}? Dejará de estar disponible para nuevas operaciones; puede restaurarla más adelante.`
                    : `¿Restaurar la bodega ${initialData?.name ?? ""}?`}
                variant={isActive ? "warning" : "default"}
                confirmText={isActive ? "Archivar" : "Restaurar"}
            />
        </>
    )
}
