"use client"

import { useMemo } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Undo2 } from "lucide-react"
import {
    BaseModal, CancelButton, FormFooter, FormStack, LabeledInput, LabeledSelect, MoneyDisplay, Section, SubmitButton,
} from "@/components/shared"
import { Form, FormField } from "@/components/ui/form"
import { formatDate } from "@/components/entity-view"
import { getFieldErrorMessage } from "@/lib/errors"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { useTerminalSettlementAdjustmentMutations, useTerminalSettlements } from "../hooks/useTerminalSettlements"
import type { TerminalSettlementAdjustment } from "../types"
import {
    resolveReversedSaleSchema, toResolveReversedSalePayload, type ResolveReversedSaleFormValues,
} from "./TerminalSettlementModals.schema"

interface ResolveReversedSaleModalProps {
    adjustment: TerminalSettlementAdjustment
    open: boolean
    onOpenChange: (open: boolean) => void
}

const EMPTY: ResolveReversedSaleFormValues = { applied_settlement: "", amount: "", notes: "" }
const FIELDS = ["applied_settlement", "amount", "notes"] as const

/**
 * Venta anulada después de abonar (ADR-0224, fase 3): TUU la descuenta de un depósito posterior.
 * Se indica en qué abono confirmado lo hizo; se registra el asiento (CxC del terminal contra
 * banco) y un egreso del banco que se concilia junto al ingreso de ese abono.
 */
export function ResolveReversedSaleModal({ adjustment, open, onOpenChange }: ResolveReversedSaleModalProps) {
    const { resolveAdjustment, isResolving } = useTerminalSettlementAdjustmentMutations()
    const { settlements, isLoading } = useTerminalSettlements({
        provider: adjustment.provider,
        status: "CONFIRMED",
        page_size: 100,
    })
    const options = useMemo(
        () => settlements.map((s) => ({
            value: String(s.id),
            label: `${s.display_id}${s.external_id ? ` · ID ${s.external_id}` : ""} · ${formatDate(s.settlement_date)}`,
        })),
        [settlements],
    )

    const form = useForm<ResolveReversedSaleFormValues>({
        resolver: zodResolver(resolveReversedSaleSchema),
        defaultValues: EMPTY,
    })
    useInitializeDrawerForm({ form, open, initialData: null, defaultValues: EMPTY })

    const onSubmit = async (values: ResolveReversedSaleFormValues) => {
        try {
            await resolveAdjustment({ id: adjustment.id, payload: toResolveReversedSalePayload(values) })
            onOpenChange(false)
        } catch (error: unknown) {
            for (const field of FIELDS) {
                const message = getFieldErrorMessage(error, field)
                if (message) form.setError(field, { message })
            }
        }
    }

    return (
        <BaseModal
            open={open}
            onOpenChange={onOpenChange}
            size="sm"
            asDialog
            icon={Undo2}
            title={`Registrar descuento de ${adjustment.sale_display_id}`}
            description="Indique en qué abono descontó TUU la venta anulada. Se registra el asiento y un egreso del banco."
            footer={
                <FormFooter
                    actions={
                        <>
                            <CancelButton onClick={() => onOpenChange(false)} />
                            <SubmitButton type="submit" form="resolve-reversed-sale-form" loading={isResolving} disabled={isResolving}>
                                Registrar descuento
                            </SubmitButton>
                        </>
                    }
                />
            }
        >
            <Form {...form}>
                <form id="resolve-reversed-sale-form" onSubmit={form.handleSubmit(onSubmit)}>
                    <FormStack>
                        <Section>
                            <Section.Row variant="stat" title="Abono original" value={adjustment.settlement_display_id} plain />
                            <Section.Row variant="stat" title="Venta anulada" strong value={<MoneyDisplay amount={adjustment.amount} />} />
                        </Section>
                        <FormField
                            control={form.control}
                            name="applied_settlement"
                            render={({ field, fieldState }) => (
                                <LabeledSelect
                                    label="Descontado en el abono"
                                    required
                                    value={field.value}
                                    onChange={field.onChange}
                                    options={options}
                                    placeholder={isLoading ? "Cargando abonos…" : "Elija el abono confirmado"}
                                    error={fieldState.error?.message}
                                />
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="amount"
                            render={({ field, fieldState }) => (
                                <LabeledInput
                                    label="Monto descontado"
                                    inputMode="numeric"
                                    value={field.value}
                                    onChange={field.onChange}
                                    placeholder="El bruto de la venta"
                                    error={fieldState.error?.message}
                                />
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="notes"
                            render={({ field, fieldState }) => (
                                <LabeledInput label="Notas" value={field.value} onChange={field.onChange} error={fieldState.error?.message} />
                            )}
                        />
                    </FormStack>
                </form>
            </Form>
        </BaseModal>
    )
}

export default ResolveReversedSaleModal
