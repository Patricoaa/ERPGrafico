"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { LabeledInput, Section } from "@/components/shared"
import { Form, FormField } from "@/components/ui/form"
import { EntityDrawer, useRecordActions } from "@/features/_shared"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { showApiError } from "@/lib/errors"
import { type AppGroup } from "@/types/entities"
import { useGroupMutations } from "../hooks/useGroupMutations"
import { useGroupRecordActions } from "../hooks/useGroupRecordActions"
import { groupActions } from "./groupActions"
import { groupSchema, type GroupFormValues } from "./group/schema"

const EMPTY: GroupFormValues = { name: "" }

interface GroupDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    initialData?: AppGroup
    /** The detail is still loading (ADR-0170): the form stays disabled. */
    recordPending?: boolean
    onSuccess?: () => void
}

/** Grupo (rol o equipo) — arquetipo catálogo (ADR-0170). */
export function GroupDrawer({ open, onOpenChange, initialData, recordPending = false, onSuccess }: GroupDrawerProps) {
    const { saveGroup, isSaving } = useGroupMutations()
    const form = useForm<GroupFormValues>({ resolver: zodResolver(groupSchema), defaultValues: EMPTY })
    useInitializeDrawerForm({
        form, open, initialData, recordPending,
        mapData: (data) => ({ name: data.name || "" }),
        defaultValues: () => EMPTY,
    })

    // Record actions: same definition, confirmation and permission as the row (ADR-0171).
    const recordActions = useGroupRecordActions({ onDeleted: () => { onOpenChange(false); onSuccess?.() } })
    const { forDrawer } = useRecordActions(groupActions, recordActions.ctx, "settings.group")
    const record = initialData?.id != null ? { id: initialData.id, name: initialData.name, kind: initialData.kind } : null

    async function onSubmit(values: GroupFormValues) {
        try {
            await saveGroup({ id: initialData?.id ?? null, payload: values })
            onOpenChange(false)
            onSuccess?.()
        } catch (error: unknown) {
            showApiError(error, "Error al guardar el grupo")
        }
    }

    return (
        <>
            <EntityDrawer
                archetype="catalog"
                size="micro"
                label="settings.group"
                auditType="group"
                record={initialData}
                recordPending={recordPending}
                open={open}
                onOpenChange={onOpenChange}
                actions={forDrawer(record)}
                form={{ id: "group-form", pending: isSaving, fields: ["name"] }}
            >
                <Form {...form}>
                    <form id="group-form" onSubmit={form.handleSubmit(onSubmit)}>
                        <Section title="General">
                            <div className="pt-2">
                                <FormField control={form.control} name="name" render={({ field, fieldState }) => (
                                    <LabeledInput label="Nombre del Grupo" required placeholder="Ej: Bodega, Ventas..." error={fieldState.error?.message} {...field} />
                                )} />
                            </div>
                        </Section>
                    </form>
                </Form>
            </EntityDrawer>
            {recordActions.dialogs}
        </>
    )
}
