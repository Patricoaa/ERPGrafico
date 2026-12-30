"use client"

import React, { useState, useEffect, useId, useRef } from "react"
import { useForm, useWatch } from "react-hook-form"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { shouldKeepIdempotencyKey } from "@/lib/idempotency"
import { generateUuidV4 } from "@/lib/uuid"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { showApiError } from "@/lib/errors"
import { ArrowLeftRight, DollarSign } from "lucide-react"
import { EntityDrawer } from "@/features/_shared"
import { TreasuryAccountSelector } from "@/components/selectors"
import { PeriodValidationDateInput, fadeInClass, FormStack } from "@/components/shared"
import { useServerDate } from "@/hooks/useServerDate"
import { useTreasuryAccounts } from "@/features/treasury/hooks/useTreasuryAccounts"
import { useTransfer } from "@/features/treasury/hooks/useTransfer"
import { Form, FormField } from "@/components/ui/form"
import { LabeledInput, MoneyDisplay, Section } from "@/components/shared"
import { cn, toDateOnlyISO } from "@/lib/utils"

const transferSchema = z.object({
    from_account_id: z.string().min(1, "Seleccione una cuenta de origen"),
    to_account_id: z.string().min(1, "Seleccione una cuenta de destino"),
    amount: z.string().refine((val) => !isNaN(Number(val)) && Number(val) > 0, "El monto debe ser mayor a 0"),
    date: z.date({ message: "La fecha es requerida" }),
    notes: z.string().optional(),
}).refine((data) => data.from_account_id !== data.to_account_id, {
    message: "La cuenta de origen y destino no pueden ser la misma",
    path: ["to_account_id"]
})

type TransferFormValues = z.infer<typeof transferSchema>

interface TransferDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess?: () => void
}

export function TransferDrawer({ open, onOpenChange, onSuccess }: TransferDrawerProps) {
    const { accounts, isLoading: isAccountsLoading } = useTreasuryAccounts()
    const { createTransfer, isCreating } = useTransfer()
    const { serverDate, isLoading: isServerDateLoading } = useServerDate()
    const formId = useId()

    const isFetchingInitialData = open && (isAccountsLoading || isServerDateLoading)
    const [isDateValid, setIsDateValid] = useState(true)

    const form = useForm<TransferFormValues>({
        resolver: zodResolver(transferSchema),
        defaultValues: {
            from_account_id: "",
            to_account_id: "",
            amount: "",
            notes: "",
        }
    })

    useInitializeDrawerForm({
        form,
        open,
        initialData: null,
        defaultValues: () => ({
            from_account_id: "",
            to_account_id: "",
            amount: "",
            notes: "",
        })
    })

    const fromAccountId = useWatch({ control: form.control, name: "from_account_id" })
    const toAccountId = useWatch({ control: form.control, name: "to_account_id" })
    const amount = useWatch({ control: form.control, name: "amount" })

    useEffect(() => {
        if (serverDate && !form.getValues("date")) {
            form.setValue("date", serverDate)
        }
    }, [serverDate, form])

    // Una clave por intención de traspaso, junto con la hora enviada: un reintento sin respuesta debe
    // repetir clave y cuerpo exactos. Se descarta al completar o si el servidor rechaza el traspaso.
    const attemptRef = useRef<{ key: string; time: string } | null>(null)

    const onSubmit = async (values: TransferFormValues) => {
        attemptRef.current ??= { key: generateUuidV4(), time: new Date().toTimeString().split(' ')[0] ?? "" }
        const { key, time } = attemptRef.current
        try {
            await createTransfer({
                payload: {
                    from_account_id: values.from_account_id,
                    to_account_id: values.to_account_id,
                    amount: parseFloat(values.amount),
                    notes: values.notes,
                    date: toDateOnlyISO(values.date) + 'T' + time,
                },
                idempotencyKey: key,
            })
            attemptRef.current = null
            onOpenChange(false)
            onSuccess?.()
            form.reset()
        } catch (error: unknown) {
            if (!shouldKeepIdempotencyKey(error)) attemptRef.current = null
            showApiError(error, "Error al realizar traspaso")
        }
    }

    const sourceAccount = accounts.find(a => a.id.toString() === fromAccountId)

    return (
        <EntityDrawer
            archetype="catalog"
            label="treasury.transfer"
            size="medium"
            open={open}
            onOpenChange={onOpenChange}
            isLoading={isFetchingInitialData}
            form={{ id: formId, pending: isCreating, disabled: !isDateValid, submitLabel: "Confirmar Traspaso" }}
            // The operation is named by what it does, not as a new «Traspaso» record.
            identityOptions={{
                overrideTitle: "Traspaso entre Cuentas",
                overrideSubtitle: "Mueva fondos entre sus cuentas de tesorería de forma inmediata.",
            }}
        >
            <>
                        <Form {...form}>
                            <form id={formId} onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}>
                                
                                    {/* Section 1: Accounts */}
                                    <FormStack>
                                        <Section.Header title="Flujo de Fondos" icon={ArrowLeftRight} />
                                        <FormField
                                            control={form.control}
                                            name="from_account_id"
                                            render={({ field, fieldState }) => (
                                                <div className="relative">
                                                    <TreasuryAccountSelector
                                                        label="Cuenta Origen"
                                                        required
                                                        value={field.value}
                                                        onChange={(v) => field.onChange(v ?? "")}
                                                        excludeId={toAccountId ? Number(toAccountId) : undefined}
                                                        error={fieldState.error?.message}
                                                    />
                                                    {sourceAccount && (
                                                        <div className="absolute -bottom-5 right-1 px-1.5 py-0.5 rounded bg-muted/30 border border-muted/50">
                                                            <p className="text-3xs font-mono leading-none">
                                                                DISP: <span className="text-success-text"><MoneyDisplay amount={sourceAccount.current_balance} weight="bold" /></span>
                                                            </p>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name="to_account_id"
                                            render={({ field, fieldState }) => (
                                                <TreasuryAccountSelector
                                                    label="Cuenta Destino"
                                                    required
                                                    value={field.value}
                                                    onChange={(v) => field.onChange(v ?? "")}
                                                    excludeId={fromAccountId ? Number(fromAccountId) : undefined}
                                                    error={fieldState.error?.message}
                                                />
                                            )}
                                        />
                                    </FormStack>

                                    {/* Section 2: Transaction Details */}
                                    <FormStack>
                                        <Section.Header title="Detalles de la Transacción" icon={DollarSign} />
                                        <FormField
                                            control={form.control}
                                            name="amount"
                                            render={({ field, fieldState }) => (
                                                <LabeledInput
                                                    label="Monto a Traspasar"
                                                    type="number"
                                                    icon={<DollarSign className="h-4 w-4 opacity-40" />}
                                                    placeholder="0"
                                                    className="text-lg font-black tracking-tight"
                                                    required
                                                    error={fieldState.error?.message}
                                                    {...field}
                                                />
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name="date"
                                            render={({ field }) => (
                                                <PeriodValidationDateInput
                                                    date={field.value}
                                                    onDateChange={field.onChange}
                                                    label="Fecha Efectiva"
                                                    validationType="accounting"
                                                    onValidityChange={setIsDateValid}
                                                    required
                                                />
                                            )}
                                        />
                                        {sourceAccount && toAccountId && amount && !isNaN(parseFloat(amount)) && (
                                            <div className={cn("p-2.5 rounded-md bg-warning/5 border border-warning/20 flex flex-col items-center justify-center", fadeInClass({ zoom: true, fade: false, duration: 300 }))}>
                                                <p className="text-xs font-medium text-warning-text mb-1">Impacto en Origen</p>
                                                <p className="text-xs font-bold text-warning-text">
                                                    <MoneyDisplay amount={(sourceAccount.current_balance ?? 0) - parseFloat(amount)} />
                                                </p>
                                            </div>
                                        )}
                                        <FormField
                                            control={form.control}
                                            name="notes"
                                            render={({ field, fieldState }) => (
                                                    <LabeledInput
                                                        label="Notas o Glosa (opcional)"
                                                        as="textarea"
                                                    placeholder="Describa el motivo del traspaso..."
                                                    rows={2}
                                                    error={fieldState.error?.message}
                                                    {...field}
                                                />
                                            )}
                                        />
                                    </FormStack>
                                
                            </form>
                        </Form>
            </>
        </EntityDrawer>
    )
}

export default TransferDrawer
