"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { LabeledInput, Section, FormStack } from "@/components/shared"
import { Form, FormField } from "@/components/ui/form"
import { EntityDrawer, useRecordActions } from "@/features/_shared"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { showApiError } from "@/lib/errors"
import { useUoMMutations } from "../hooks/useUoMMutations"
import { useUoMCategoryRecordActions } from "../hooks/useUoMCategoryRecordActions"
import type { UoMCategory } from "../hooks/useUoMs"
import { uomCategoryActions } from "../uomCategoryActions"
import { uomCategorySchema, type UoMCategoryFormValues } from "./uom-category/schema"

export type { UoMCategory }

const EMPTY: UoMCategoryFormValues = { name: "" }

interface UoMCategoryDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    initialData?: Partial<UoMCategory>
    /** The detail is still loading (ADR-0170): the form stays disabled. */
    recordPending?: boolean
    onSuccess?: (category?: UoMCategory) => void
}

/** Categoría de unidades de medida — arquetipo catálogo (ADR-0170). */
export function UoMCategoryDrawer({ open, onOpenChange, initialData, recordPending = false, onSuccess }: UoMCategoryDrawerProps) {
    const { saveUoMCategory } = useUoMMutations()
    const [saving, setSaving] = useState(false)

    const form = useForm<UoMCategoryFormValues>({ resolver: zodResolver(uomCategorySchema), defaultValues: EMPTY })
    useInitializeDrawerForm({
        form, open, initialData, recordPending,
        mapData: (data) => ({ name: data.name || "" }),
        defaultValues: () => EMPTY,
    })

    // Record actions: same definition, confirmation and permission as the row (ADR-0171).
    const recordActions = useUoMCategoryRecordActions()
    const { forDrawer } = useRecordActions(uomCategoryActions, recordActions.ctx, "inventory.uomcategory")
    const record = initialData?.id != null
        ? { id: initialData.id, name: initialData.name ?? "", is_active: initialData.is_active !== false }
        : null

    async function onSubmit(data: UoMCategoryFormValues) {
        setSaving(true)
        try {
            // saveUoMCategory invalida categorías, UdM y el detalle; toast a cargo del hook.
            const res = await saveUoMCategory({ id: initialData?.id ?? null, payload: data })
            form.reset()
            onOpenChange(false)
            onSuccess?.(res)
        } catch (error: unknown) {
            showApiError(error, "Error al guardar la categoría")
        } finally {
            setSaving(false)
        }
    }

    return (
        <>
            <EntityDrawer
                archetype="catalog"
                size="micro"
                label="inventory.uomcategory"
                record={initialData}
                recordPending={recordPending}
                open={open}
                onOpenChange={onOpenChange}
                actions={forDrawer(record)}
                form={{ id: "uom-category-form", pending: saving, fields: ["name"] }}
            >
                <Form {...form}>
                    <form id="uom-category-form" onSubmit={(e) => { e.stopPropagation(); void form.handleSubmit(onSubmit)(e) }}>
                        <Section title="General">
                            <FormStack level="sections">
                                <FormField control={form.control} name="name" render={({ field, fieldState }) => (
                                    <LabeledInput label="Nombre" required placeholder="Ej: Peso, Volumen, Unidades" error={fieldState.error?.message} {...field} />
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
