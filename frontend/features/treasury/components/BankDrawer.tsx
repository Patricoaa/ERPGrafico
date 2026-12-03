"use client"

import { useId } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Form, FormField } from "@/components/ui/form"
import { LabeledInput, FormGrid, FormStack, Section } from "@/components/shared"
import { EntityDrawer, useRecordActions } from "@/features/_shared"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { useBanks } from "@/features/treasury/hooks/useMasterData"
import { useBankRecordActions } from "../hooks/useMasterDataRecordActions"
import type { Bank } from "@/features/treasury/types"
import { bankActions } from "./bankActions"

const bankSchema = z.object({
    name: z.string().min(1, "El nombre es requerido"),
    code: z.string().nullable().optional(),
    swift_code: z.string().max(11, "Máximo 11 caracteres").nullable().optional(),
})

type BankFormValues = z.infer<typeof bankSchema>

const EMPTY: BankFormValues = { name: "", code: "", swift_code: "" }
const FIELDS = ["name", "code", "swift_code"]

export interface BankDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    /** Absent → create. */
    bank: Bank | null
    /** The detail (with `edit_lock`) is still loading (ADR-0170): the form stays disabled. */
    recordPending?: boolean
    onSuccess: () => void
}

/** Ficha de un banco — arquetipo catálogo (ADR-0170). */
export function BankDrawer({ open, onOpenChange, bank, recordPending = false, onSuccess }: BankDrawerProps) {
    const { createBank, updateBank, isCreating, isUpdating } = useBanks()
    const isSaving = isCreating || isUpdating
    // Unique per instance: the page keeps a closed creation drawer mounted next to the record's one.
    const formId = useId()

    const form = useForm<BankFormValues>({ resolver: zodResolver(bankSchema), defaultValues: EMPTY })
    useInitializeDrawerForm({
        form,
        open,
        initialData: bank,
        recordPending,
        defaultValues: () => EMPTY,
        mapData: (data) => ({ name: data.name || "", code: data.code || "", swift_code: data.swift_code || "" }),
    })

    // Record actions: same definition, confirmation and permission as the row (ADR-0171).
    const recordActions = useBankRecordActions(bank)
    const { forDrawer } = useRecordActions(bankActions, recordActions.ctx, "treasury.bank")

    const onSubmit = async (data: BankFormValues) => {
        try {
            if (bank) await updateBank({ id: bank.id, payload: data })
            else await createBank(data)
            onSuccess()
        } catch {
            // Error handled by hook
        }
    }

    return (
        <>
            <EntityDrawer
                archetype="catalog"
                size="medium"
                label="treasury.bank"
                record={bank}
                recordPending={recordPending}
                open={open}
                onOpenChange={onOpenChange}
                actions={recordPending ? [] : forDrawer(bank)}
                form={{ id: formId, pending: isSaving, fields: FIELDS, submitLabel: bank ? "Guardar Cambios" : "Crear Banco" }}
            >
                <Form {...form}>
                    <form id={formId} onSubmit={form.handleSubmit(onSubmit)}><FormStack>
                        <Section.Header title="Datos del banco" />
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field, fieldState }) => (
                                <LabeledInput
                                    label="Nombre"
                                    required
                                    error={fieldState.error?.message}
                                    placeholder="Ej: Banco de Chile"
                                    {...field}
                                    value={field.value || ""}
                                />
                            )}
                        />
                        <FormGrid>
                            <FormGrid.Item span={2}><FormField
                                control={form.control}
                                name="code"
                                render={({ field, fieldState }) => (
                                    <LabeledInput
                                        label="Código (Alias)"
                                        error={fieldState.error?.message}
                                        placeholder="Ej: BCHILE"
                                        {...field}
                                        value={field.value || ""}
                                    />
                                )}
                            /></FormGrid.Item>
                            <FormGrid.Item span={2}><FormField
                                control={form.control}
                                name="swift_code"
                                render={({ field, fieldState }) => (
                                    <LabeledInput
                                        label="Código SWIFT/BIC"
                                        error={fieldState.error?.message}
                                        placeholder="Ej: BCHICLRM"
                                        maxLength={11}
                                        hint="Código internacional para transferencias"
                                        {...field}
                                        value={field.value || ""}
                                    />
                                )}
                            /></FormGrid.Item>
                        </FormGrid>
                    </FormStack></form>
                </Form>
            </EntityDrawer>
            {recordActions.dialogs}
        </>
    )
}

export default BankDrawer
