"use client"

import { showApiError } from "@/lib/errors"
import { useState, useEffect, useId } from "react"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { useIdempotencyKey } from "@/hooks/useIdempotencyKey"
import { useForm, type Control, type FieldValues } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import type { JournalEntryInitialData } from "@/types/forms"
import * as z from "zod"
import { format } from "date-fns"
import { toDate } from "@/lib/utils"
import { Form, FormField, FormMessage } from "@/components/ui/form"
import { toast } from "sonner"
import { accountingApi } from "@/features/accounting/api/accountingApi"
import { useAccounts } from "@/features/accounting/hooks/useAccounts"
import { useServerDate } from "@/hooks/useServerDate"
import { EntityDrawer } from "@/features/_shared"
import { LabeledInput, PeriodValidationDateInput, Section, FormStack, FormGrid } from "@/components/shared"
import { AccountingLinesTable } from "./AccountingLinesTable"
import { useGlobalModalActions } from "@/components/providers/GlobalModalProvider"
import type { JournalEntry } from "@/features/accounting/hooks/useJournalEntries"
import { businessTodayDate } from "@/lib/business-date"

const journalItemSchema = z.object({
    id: z.number().optional(),
    account: z.string().min(1, "Cuenta requerida"),
    partner: z.string().optional(),
    label: z.string().optional(),
    debit: z.number().min(0),
    credit: z.number().min(0),
})

const journalEntrySchema = z
    .object({
        date: z.date(),
        description: z.string().min(3, "La descripción debe tener al menos 3 caracteres"),
        items: z.array(journalItemSchema).min(2, "El asiento debe tener al menos 2 líneas"),
    })
    .refine(
        (data) => {
            const totalDebit = data.items.reduce((sum, item) => sum + (item.debit || 0), 0)
            const totalCredit = data.items.reduce((sum, item) => sum + (item.credit || 0), 0)
            return Math.abs(totalDebit - totalCredit) < 0.01
        },
        { message: "El asiento no está cuadrado (Debe != Haber)", path: ["items"] },
    )

type JournalEntryFormValues = z.infer<typeof journalEntrySchema>

const LABEL = "accounting.journalentry"
const AUDIT_TYPE = "journal_entry"

export interface JournalEntryEditDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    /** Data the form is initialised with (list row or detail). */
    initialData?: JournalEntryInitialData
    /** The record's detail (carries `edit_lock`); absent while it loads or on create. */
    record?: JournalEntry | null
    recordPending?: boolean
    mode?: "create" | "edit"
    entityId?: number
    onSuccess?: () => void
    onLoadingChange?: (loading: boolean) => void
}

/**
 * Manual journal entry: a draft is created/edited in the entity frame (`catalog` archetype). A posted
 * entry is immutable (`edit_lock`, ADR-0091): the frame disables the workspace and hides the footer.
 */
export function JournalEntryEditDrawer({
    open,
    onOpenChange,
    initialData,
    record,
    recordPending = false,
    mode: modeProp,
    entityId: entityIdProp,
    onSuccess,
    onLoadingChange,
}: JournalEntryEditDrawerProps) {
    const formId = useId()
    const [loading, setLoading] = useState(false)
    const [isPeriodValid, setIsPeriodValid] = useState(true)
    const createKey = useIdempotencyKey()

    const entityId = entityIdProp ?? initialData?.id
    const mode = modeProp ?? (initialData ? "edit" : "create")

    useEffect(() => {
        if (onLoadingChange) onLoadingChange(loading)
    }, [loading, onLoadingChange])

    const { isLoading: isAccountsLoading } = useAccounts({ filters: { is_leaf: true } })
    const { serverDate, isLoading: isServerDateLoading } = useServerDate()
    const isFetchingInitialData = open && (isAccountsLoading || isServerDateLoading)

    const { setEntityDisplay } = useGlobalModalActions()

    useEffect(() => {
        if (entityId) setEntityDisplay(LABEL, Number(entityId), `#${entityId}`)
    }, [entityId, setEntityDisplay])

    const form = useForm<JournalEntryFormValues>({
        resolver: zodResolver(journalEntrySchema),
        defaultValues: initialData
            ? {
                  ...initialData,
                  date: toDate(initialData.date),
                  items: initialData.items.map((item) => ({
                      ...item,
                      account: item.account.toString(),
                      debit: parseFloat(item.debit as unknown as string),
                      credit: parseFloat(item.credit as unknown as string),
                  })),
              }
            : {
                  date: serverDate || businessTodayDate(),
                  description: "",
                  items: [
                      { account: "", label: "", debit: 0, credit: 0 },
                      { account: "", label: "", debit: 0, credit: 0 },
                  ],
              },
    })

    useInitializeDrawerForm({
        form,
        open,
        initialData,
        defaultValues: () => ({
            date: serverDate || businessTodayDate(),
            description: "",
            items: [
                { account: "", label: "", debit: 0, credit: 0 },
                { account: "", label: "", debit: 0, credit: 0 },
            ],
        }),
        mapData: (data) => ({
            date: toDate(data.date),
            description: data.description,
            items: data.items.map((item) => ({
                account: item.account?.toString() ?? "",
                partner: item.partner?.toString() ?? "",
                label: item.label ?? "",
                debit: Number(item.debit ?? 0),
                credit: Number(item.credit ?? 0),
            })),
        }),
    })

    async function onSubmit(data: JournalEntryFormValues) {
        setLoading(true)
        try {
            if (!isPeriodValid) {
                toast.error("No se puede registrar el asiento: El periodo contable está cerrado.")
                setLoading(false)
                return
            }

            const payload: Record<string, unknown> = {
                ...data,
                items: data.items.map((i) => ({ ...i, partner: i.partner || null })),
                date: format(data.date, "yyyy-MM-dd"),
            }

            if (initialData?.id) {
                await accountingApi.updateEntry(initialData.id, payload)
                toast.success("Asiento actualizado correctamente")
            } else {
                try {
                    await accountingApi.createEntry(payload, createKey.keyFor(payload))
                } catch (error: unknown) {
                    createKey.failed(error)
                    throw error
                }
                createKey.succeeded()
                toast.success("Asiento creado correctamente")
            }

            onOpenChange(false)
            onSuccess?.()
        } catch (error: unknown) {
            showApiError(error, "Error al guardar el asiento")
        } finally {
            setLoading(false)
        }
    }

    const description = form.watch("description")

    const renderFields = (readOnly: boolean) => (
        <Form {...form}>
            <form id={formId} onSubmit={form.handleSubmit(onSubmit)}>
                <FormStack level="sections">
                    <FormGrid columns={12}>
                        <FormGrid.Item span={4}>
                            <FormField
                                control={form.control}
                                name="date"
                                render={({ field }) => (
                                    <PeriodValidationDateInput
                                        date={field.value}
                                        onDateChange={field.onChange}
                                        validationType="accounting"
                                        onValidityChange={setIsPeriodValid}
                                        label="Fecha"
                                        required
                                        disabled={readOnly}
                                    />
                                )}
                            />
                        </FormGrid.Item>
                        <FormGrid.Item span={8}>
                            <FormField
                                control={form.control}
                                name="description"
                                render={({ field, fieldState }) => (
                                    <LabeledInput
                                        label="Glosa"
                                        required
                                        placeholder="Venta de mercadería..."
                                        error={fieldState.error?.message}
                                        {...field}
                                    />
                                )}
                            />
                        </FormGrid.Item>
                    </FormGrid>

                    <section className="space-y-4">
                        <Section.Header title="Líneas del Asiento" />

                        <AccountingLinesTable
                            control={form.control as unknown as Control<FieldValues>}
                            name="items"
                            disabled={readOnly}
                        />
                    </section>

                    <FormMessage className="text-right" />
                    {form.formState.errors.items?.root && (
                        <div className="text-destructive text-sm text-right font-medium">
                            {form.formState.errors.items.root.message}
                        </div>
                    )}
                </FormStack>
            </form>
        </Form>
    )

    return (
        <EntityDrawer
            archetype="catalog"
            label={LABEL}
            record={record ?? (entityId ? { id: entityId } : null)}
            recordPending={recordPending}
            open={open}
            onOpenChange={onOpenChange}
            isLoading={isFetchingInitialData}
            auditType={AUDIT_TYPE}
            identityOptions={{ overrideSubtitle: description || "Registro manual de movimiento" }}
            form={{
                id: formId,
                pending: loading,
                submitLabel: mode === "create" ? "Crear Asiento" : "Actualizar Asiento",
            }}
        >
            {(ctx) => renderFields(ctx.readOnly)}
        </EntityDrawer>
    )
}
