"use client"

import { showApiError } from '@/lib/errors'
import { BaseModal, MoneyDisplay, LabeledInput, LabeledSelect, Metric, FormFooter, CancelButton, SubmitButton, FormStack } from "@/components/shared"
import { PlusCircle } from 'lucide-react'
import { toast } from 'sonner'
import { useServerDate } from '@/hooks/useServerDate'
import { treasuryApi } from '../api/treasuryApi'
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"

interface AddChargeModalProps {
    cardAccountId: number
    cardAccountName: string
    currency?: string
    onSuccess: () => void
    onCancel: () => void
}

const CHARGE_TYPES = [
    { value: 'COMMISSION', label: 'Comisión' },
    { value: 'TAX', label: 'Impuesto' },
    { value: 'FEE', label: 'Cargo' },
    { value: 'INSURANCE', label: 'Seguro' },
    { value: 'INTEREST', label: 'Interés' },
    { value: 'OTHER', label: 'Otro' },
]

const addChargeSchema = z.object({
    amount: z.string().min(1, "El monto es requerido"),
    chargeType: z.string().min(1, "El tipo es requerido"),
    description: z.string().optional(),
    date: z.string().min(1, "La fecha es requerida"),
})

type AddChargeFormValues = z.infer<typeof addChargeSchema>

export function AddChargeModal({
    cardAccountId,
    cardAccountName,
    currency = 'CLP',
    onSuccess,
    onCancel,
}: AddChargeModalProps) {
    const { dateString } = useServerDate()

    const form = useForm<AddChargeFormValues>({
        resolver: zodResolver(addChargeSchema),
        defaultValues: {
            amount: "",
            chargeType: "OTHER",
            description: "",
            date: dateString || new Date().toISOString().split('T')[0],
        },
    })

    const amount = form.watch("amount")
    const numericAmount = parseFloat(amount) || 0
    const loading = form.formState.isSubmitting

    const handleSubmit = async (data: AddChargeFormValues) => {
        if (!data.amount || parseFloat(data.amount) <= 0) {
            toast.error('El monto debe ser mayor a cero')
            return
        }

        try {
            await treasuryApi.addUnbilledCharge({
                card_account: cardAccountId,
                amount: parseFloat(data.amount),
                charge_type: data.chargeType,
                description: data.description ?? "",
                date: data.date,
            })
            onSuccess()
        } catch (error) {
            showApiError(error, 'Error al agregar cargo')
        }
    }

    return (
        <BaseModal
            open
            onOpenChange={onCancel}
            icon={PlusCircle}
            title="Agregar Cargo No Facturado"
            description={`Cargo a la tarjeta ${cardAccountName}`}
            size="sm"
            footer={
                <FormFooter
                    actions={
                        <>
                            <CancelButton onClick={onCancel} />
                            <SubmitButton type="submit" form="add-charge-form" loading={loading} disabled={loading || !amount || parseFloat(amount) <= 0}>
                                Agregar Cargo
                            </SubmitButton>
                        </>
                    }
                />
            }
        >
            <form id="add-charge-form" onSubmit={form.handleSubmit(handleSubmit)}>
                <FormStack>
                    {numericAmount > 0 && (
                        <Metric
                            label="Monto"
                            value={<MoneyDisplay showColor={false} amount={numericAmount} currency={currency} />}
                        />
                    )}
                    <LabeledInput
                        label="Monto"
                        type="number"
                        step="1"
                        min="0"
                        {...form.register("amount")}
                        placeholder="0"
                        required
                    />
                    {form.formState.errors.amount && (
                        <p className="text-xs text-destructive">{form.formState.errors.amount.message}</p>
                    )}
                    <LabeledSelect
                        label="Tipo de Cargo"
                        options={CHARGE_TYPES}
                        value={form.watch("chargeType")}
                        onChange={(v) => form.setValue("chargeType", v)}
                        placeholder="Seleccionar tipo"
                        required
                    />
                    <LabeledInput
                        label="Fecha"
                        type="date"
                        {...form.register("date")}
                        required
                    />
                    <LabeledInput
                        label="Descripción (opcional)"
                        as="textarea"
                        rows={3}
                        {...form.register("description")}
                        placeholder="Descripción del cargo"
                    />
                </FormStack>
            </form>
        </BaseModal>
    )
}
