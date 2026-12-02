"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { LabeledInput, MultiTagInput, Section, FormStack } from "@/components/shared"
import { Form, FormField } from "@/components/ui/form"
import { EntityDrawer, useRecordActions } from "@/features/_shared"
import { useAttributes, type Attribute } from "@/features/inventory/hooks/useAttributes"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { useSuggestions } from "@/hooks/useSuggestions"
import { showApiError } from "@/lib/errors"
import { attributeActions } from "./attributeActions"
import { useAttributeRecordActions } from "../hooks/useAttributeRecordActions"
import { attributeSchema, type AttributeFormValues } from "./attribute/schema"

const EMPTY: AttributeFormValues = { name: "", values: [] }

interface AttributeDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    initialData?: Partial<Attribute>
    /** The detail is still loading (ADR-0170): the form stays disabled. */
    recordPending?: boolean
    onSuccess?: () => void
}

/** Atributo de producto — arquetipo catálogo (ADR-0170). */
export function AttributeDrawer({ open, onOpenChange, initialData, recordPending = false, onSuccess }: AttributeDrawerProps) {
    const { saveAttribute, createAttributeValue, isSaving } = useAttributes()

    const form = useForm<AttributeFormValues>({ resolver: zodResolver(attributeSchema), defaultValues: EMPTY })
    const attrValues = form.watch("values")
    const { suggestions, isLoading: isLoadingSuggestions } = useSuggestions("/inventory/attribute-values/filter-suggestions/", "")

    useInitializeDrawerForm<Partial<Attribute>, AttributeFormValues>({
        form,
        open,
        initialData: initialData && Object.keys(initialData).length > 0 ? initialData : null,
        recordPending,
        mapData: (data) => ({ name: data.name || "", values: data.values?.map((v) => v.value) ?? [] }),
        defaultValues: EMPTY,
        guardName: initialData?.name,
    })

    // Record actions: same definition, confirmation and permission as the row (ADR-0171).
    const recordActions = useAttributeRecordActions()
    const { forDrawer } = useRecordActions(attributeActions, recordActions.ctx, "inventory.attribute")
    const record = initialData?.id != null
        ? { id: initialData.id, name: initialData.name ?? "", is_active: initialData.is_active !== false }
        : null

    async function onSubmit(data: AttributeFormValues) {
        try {
            const saved = await saveAttribute({ id: initialData?.id ?? null, payload: { name: data.name } })
            const existing = new Set((initialData?.values ?? []).map((v) => v.value))
            const newValues = data.values.filter((v) => !existing.has(v))
            if (newValues.length > 0) {
                await Promise.all(newValues.map((value) => createAttributeValue({ attribute: saved.id, value })))
            }
            form.reset()
            onOpenChange(false)
            onSuccess?.()
        } catch (error: unknown) {
            showApiError(error, "Error al guardar el atributo")
        }
    }

    return (
        <>
            <EntityDrawer
                archetype="catalog"
                size="simple"
                label="inventory.attribute"
                // Its comments model is `productattribute`, not the label's `attribute`.
                auditType="attribute"
                record={initialData?.id != null ? initialData : null}
                recordPending={recordPending}
                open={open}
                onOpenChange={onOpenChange}
                actions={forDrawer(record)}
                form={{ id: "attribute-form", pending: isSaving, fields: ["name", "values"] }}
            >
                <Form {...form}>
                    <form id="attribute-form" onSubmit={form.handleSubmit(onSubmit)}>
                        <Section title="General">
                            <FormStack level="sections">
                                <FormField control={form.control} name="name" render={({ field, fieldState }) => (
                                    <LabeledInput label="Nombre del Atributo" required placeholder="Ej: Color, Talla" error={fieldState.error?.message} {...field} />
                                )} />
                                <MultiTagInput
                                    label="Valores del Atributo"
                                    placeholder="Escribe un valor y pulsa Enter..."
                                    values={attrValues}
                                    onAdd={(v) => form.setValue("values", [...attrValues, v], { shouldDirty: true })}
                                    onRemove={(v) => form.setValue("values", attrValues.filter((t) => t !== v), { shouldDirty: true })}
                                    suggestions={suggestions}
                                    isLoadingSuggestions={isLoadingSuggestions}
                                    hint="Define los valores posibles (ej: Rojo, Azul, Verde). Puedes escribir nuevos o seleccionar de los existentes."
                                />
                            </FormStack>
                        </Section>
                    </form>
                </Form>
            </EntityDrawer>
            {recordActions.dialogs}
        </>
    )
}
