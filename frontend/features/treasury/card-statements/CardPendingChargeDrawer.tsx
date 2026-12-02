"use client"

import { useId, useState } from "react"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { DollarSign, Tag, Trash2 } from "lucide-react"
import { EntityDrawer } from "@/features/_shared"
import { useServerDate } from "@/hooks/useServerDate"
import { toDateOnlyISO } from "@/lib/utils"
import { Form, FormField } from "@/components/ui/form"
import { ActionConfirmModal, LabeledInput, LabeledSelect, Section } from "@/components/shared"
import { showApiError } from "@/lib/errors"
import { toast } from 'sonner'
import { treasuryApi } from '../api/treasuryApi'
import type { PendingChargeRow } from '../types'

const CHARGE_TYPES = [
    { value: 'COMMISSION', label: 'Comisión' },
    { value: 'TAX', label: 'Impuesto' },
    { value: 'FEE', label: 'Cargo' },
    { value: 'INSURANCE', label: 'Seguro' },
    { value: 'INTEREST', label: 'Interés' },
    { value: 'OTHER', label: 'Otro' },
]

const chargeSchema = z.object({
    amount: z.string().refine(
        (val) => !isNaN(Number(val)) && Number(val) > 0,
        "El monto debe ser mayor a 0",
    ),
    charge_type: z.string().min(1, "Seleccione un tipo de cargo"),
    date: z.string().min(1, "La fecha es requerida"),
    description: z.string().optional(),
})

type ChargeFormValues = z.infer<typeof chargeSchema>

interface CardPendingChargeDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    cardAccountId: number
    cardAccountName: string
    currency?: string
    charge?: PendingChargeRow | null
    onSuccess?: () => void
}

export function CardPendingChargeDrawer({
    open,
    onOpenChange,
    cardAccountId,
    cardAccountName,
    currency = 'CLP', // eslint-disable-line @typescript-eslint/no-unused-vars
    charge,
    onSuccess,
}: CardPendingChargeDrawerProps) {
    const { serverDate, isLoading: isServerDateLoading } = useServerDate()
    const [loading, setLoading] = useState(false)
    const [confirmDelete, setConfirmDelete] = useState(false)
    const formId = useId()

    const form = useForm<ChargeFormValues>({
        resolver: zodResolver(chargeSchema),
        defaultValues: {
            amount: "",
            charge_type: "",
            date: "",
            description: "",
        },
    })

    useInitializeDrawerForm({
        form,
        open,
        initialData: charge,
        defaultValues: () => ({
            amount: "",
            charge_type: "",
            date: serverDate ? toDateOnlyISO(serverDate) : new Date().toISOString().split('T')[0],
            description: "",
        }),
        mapData: (data) => ({
            amount: String(Number(data.amount)),
            charge_type: data.charge_type || '',
            date: data.date?.split('T')[0] ?? '',
            description: data.description ?? '',
        }),
    })

    const onSubmit = async (values: ChargeFormValues) => {
        try {
            setLoading(true)
            if (charge) {
                await treasuryApi.updateUnbilledCharge({
                    id: charge.id,
                    amount: values.amount,
                    charge_type: values.charge_type,
                    description: values.description,
                    date: values.date,
                })
                toast.success('Cargo actualizado exitosamente')
            } else {
                await treasuryApi.addUnbilledCharge({
                    card_account: cardAccountId,
                    amount: values.amount,
                    charge_type: values.charge_type,
                    description: values.description,
                    date: values.date,
                })
                toast.success('Cargo agregado exitosamente')
            }
            onSuccess?.()
            onOpenChange(false)
        } catch (error) {
            showApiError(error, 'Error al guardar el cargo')
        } finally {
            setLoading(false)
        }
    }

    const handleDelete = async () => {
        if (!charge) return
        try {
            setLoading(true)
            await treasuryApi.deleteUnbilledCharge(charge.id)
            toast.success('Cargo eliminado exitosamente')
            onSuccess?.()
            onOpenChange(false)
        } catch (error) {
            showApiError(error, 'Error al eliminar el cargo')
        } finally {
            setLoading(false)
        }
    }

    return (
        <>
            <EntityDrawer
                archetype="catalog"
                label="treasury.cardpendingcharge"
                size="simple"
                record={charge}
                open={open}
                onOpenChange={onOpenChange}
                isLoading={isServerDateLoading}
                actions={charge ? [{ id: "delete", label: "Eliminar", icon: Trash2, destructive: true, disabled: loading, onClick: () => setConfirmDelete(true) }] : []}
                form={{ id: formId, pending: loading, fields: ["amount", "charge_type", "date", "description"], submitLabel: charge ? "Guardar Cambios" : "Agregar Cargo" }}
                // The title names the card the charge belongs to (page context), not the record.
                identityOptions={{
                    overrideTitle: charge ? "Editar Cargo" : "Agregar Cargo No Facturado",
                    overrideSubtitle: `${charge ? 'Editar' : 'Nuevo'} cargo en ${cardAccountName}`,
                }}
            >
                {(ctx) => (
                    <div className="space-y-6 p-6">
                        <Form {...form}>
                            <form id={formId} onSubmit={form.handleSubmit(onSubmit)}>
                                <fieldset disabled={ctx.readOnly} className="contents">
                                <div className="space-y-4">
                                    <Section.Header spaced title="Detalles del Cargo" icon={Tag} />

                                    <FormField
                                        control={form.control}
                                        name="amount"
                                        render={({ field, fieldState }) => (
                                            <LabeledInput
                                                label="Monto"
                                                type="number"
                                                step="1"
                                                icon={<DollarSign className="h-4 w-4 opacity-40" />}
                                                placeholder="0"
                                                required
                                                error={fieldState.error?.message}
                                                {...field}
                                            />
                                        )}
                                    />

                                    <FormField
                                        control={form.control}
                                        name="charge_type"
                                        render={({ field, fieldState }) => (
                                            <LabeledSelect
                                                label="Tipo de Cargo"
                                                options={CHARGE_TYPES}
                                                value={field.value}
                                                onChange={field.onChange}
                                                placeholder="Seleccionar tipo"
                                                required
                                                error={fieldState.error?.message}
                                            />
                                        )}
                                    />

                                    <FormField
                                        control={form.control}
                                        name="date"
                                        render={({ field, fieldState }) => (
                                            <LabeledInput
                                                label="Fecha"
                                                type="date"
                                                required
                                                error={fieldState.error?.message}
                                                {...field}
                                            />
                                        )}
                                    />

                                    <FormField
                                        control={form.control}
                                        name="description"
                                        render={({ field }) => (
                                            <LabeledInput
                                                label="Descripción (opcional)"
                                                as="textarea"
                                                rows={3}
                                                placeholder="Descripción del cargo"
                                                {...field}
                                            />
                                        )}
                                    />
                                </div>
                                </fieldset>
                            </form>
                        </Form>
                    </div>
                )}
            </EntityDrawer>

            <ActionConfirmModal
                open={confirmDelete}
                onOpenChange={setConfirmDelete}
                title="Eliminar cargo"
                description="El cargo no facturado se eliminará. Esta acción no se puede deshacer."
                variant="destructive"
                confirmText="Eliminar"
                onConfirm={handleDelete}
            />
        </>
    )
}
