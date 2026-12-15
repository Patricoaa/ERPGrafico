"use client"

import { useMemo } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { parseISO } from "date-fns"
import { HandCoins } from "lucide-react"
import type { RowSelectionState } from "@tanstack/react-table"
import {
    BaseModal, CancelButton, FormStack, DatePicker, FormFooter, FormGrid, LabeledContainer, LabeledInput, LabeledSelect,
    MoneyDisplay, Section, SubmitButton,
} from "@/components/shared"
import { Collection, toNumber, useEntityCollection } from "@/components/entity-view"
import { Form, FormField } from "@/components/ui/form"
import { getFieldErrorMessage } from "@/lib/errors"
import { toDateOnlyISO } from "@/lib/utils"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { useTerminalProviders } from "../hooks/useTerminalProviders"
import { useTerminalSettlementMutations, useUnsettledTerminalSales } from "../hooks/useTerminalSettlements"
import { terminalSaleEntity, terminalSaleViews } from "../entity-view/terminalSale.entity"
import {
    manualSettlementSchema, toManualSettlementPayload, type ManualSettlementFormValues,
} from "./TerminalSettlementModals.schema"

interface ManualTerminalSettlementModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    /** Opens the created settlement. */
    onCreated?: (id: number) => void
}

const EMPTY: ManualSettlementFormValues = { provider: "", settlement_date: "", sales: [], commission_amount: "", notes: "" }
const FIELDS = ["provider", "settlement_date", "sales", "commission_amount", "notes"] as const
const SALE_COLUMNS = ["code", "transactionAt", "paymentType", "totalAmount", "commissionAmount"] as const

/**
 * Registro manual de un abono (ADR-0224): para depósitos que TUU no informa. Cubre ventas concretas
 * con tarjeta, completadas y sin abono vigente. Queda en borrador y se confirma igual que uno automático.
 */
export function ManualTerminalSettlementModal({ open, onOpenChange, onCreated }: ManualTerminalSettlementModalProps) {
    const { createManualSettlement, isCreatingManual } = useTerminalSettlementMutations()
    const { providers } = useTerminalProviders()
    const providerOptions = useMemo(() => providers.map((p) => ({ value: String(p.id), label: p.name })), [providers])

    const form = useForm<ManualSettlementFormValues>({
        resolver: zodResolver(manualSettlementSchema),
        defaultValues: EMPTY,
    })
    useInitializeDrawerForm({ form, open, initialData: null, defaultValues: EMPTY })

    const providerId = useWatch({ control: form.control, name: "provider" })
    const selected = useWatch({ control: form.control, name: "sales" })
    const commissionText = useWatch({ control: form.control, name: "commission_amount" })
    const { sales, totalCount, isLoading } = useUnsettledTerminalSales(providerId ? { provider: Number(providerId) } : null)

    const selection = useMemo(
        () => ({
            state: Object.fromEntries(selected.map((id) => [String(id), true])),
            onChange: (next: RowSelectionState) => form.setValue(
                "sales",
                Object.entries(next).filter(([, on]) => on).map(([id]) => Number(id)),
                { shouldValidate: form.formState.isSubmitted },
            ),
        }),
        [selected, form],
    )
    const collection = useEntityCollection(
        terminalSaleEntity,
        { rows: sales, rowCount: totalCount, isLoading },
        { pagination: { mode: "none" }, selection, openable: () => false },
    )

    const chosen = sales.filter((s) => selected.includes(s.id))
    const gross = chosen.reduce((acc, s) => acc + (toNumber(s.total_amount) ?? 0), 0)
    const missingCommission = chosen.some((s) => s.commission_amount === null)
    const commission = commissionText !== ""
        ? Number(commissionText)
        : chosen.reduce((acc, s) => acc + (toNumber(s.commission_amount) ?? 0), 0)

    const onSubmit = async (values: ManualSettlementFormValues) => {
        try {
            const created = await createManualSettlement(toManualSettlementPayload(values))
            onOpenChange(false)
            onCreated?.(created.id)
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
            size="lg"
            icon={HandCoins}
            title="Registrar abono manual"
            description="Para un depósito que TUU no informó: elija las ventas que cubre. Queda en borrador hasta confirmarlo."
            footer={
                <FormFooter
                    actions={
                        <>
                            <CancelButton onClick={() => onOpenChange(false)} />
                            <SubmitButton type="submit" form="manual-settlement-form" loading={isCreatingManual} disabled={isCreatingManual}>
                                Registrar abono
                            </SubmitButton>
                        </>
                    }
                />
            }
        >
            <Form {...form}>
                <form id="manual-settlement-form" onSubmit={form.handleSubmit(onSubmit)}>
                    <FormStack>
                        <FormGrid>
                            <FormGrid.Item span={2}>
                                <FormField
                                    control={form.control}
                                    name="provider"
                                    render={({ field, fieldState }) => (
                                        <LabeledSelect
                                            label="Proveedor"
                                            required
                                            value={field.value}
                                            onChange={(v) => {
                                                field.onChange(v)
                                                form.setValue("sales", [])
                                            }}
                                            options={providerOptions}
                                            placeholder="Elija el proveedor"
                                            error={fieldState.error?.message}
                                        />
                                    )}
                                />
                            </FormGrid.Item>
                            <FormGrid.Item span={2}>
                                <FormField
                                    control={form.control}
                                    name="settlement_date"
                                    render={({ field, fieldState }) => (
                                        <LabeledContainer label="Fecha del depósito" required error={fieldState.error?.message}>
                                            <DatePicker
                                                date={field.value ? parseISO(field.value) : undefined}
                                                onDateChange={(d) => field.onChange(d ? toDateOnlyISO(d) : "")}
                                                placeholder="Elija la fecha"
                                                className="w-full border-none bg-transparent hover:bg-transparent shadow-none"
                                            />
                                        </LabeledContainer>
                                    )}
                                />
                            </FormGrid.Item>
                            <FormGrid.Item span={2}>
                                <FormField
                                    control={form.control}
                                    name="commission_amount"
                                    render={({ field, fieldState }) => (
                                        <LabeledInput
                                            label="Comisión total (con IVA)"
                                            inputMode="numeric"
                                            value={field.value}
                                            onChange={field.onChange}
                                            placeholder="La de cada venta"
                                            error={fieldState.error?.message}
                                            hint={missingCommission && commissionText === "" ? "Hay ventas sin comisión: indique el total descontado." : "Vacío: suma la comisión de cada venta."}
                                        />
                                    )}
                                />
                            </FormGrid.Item>
                            <FormGrid.Item span={2}>
                                <FormField
                                    control={form.control}
                                    name="notes"
                                    render={({ field, fieldState }) => (
                                        <LabeledInput label="Notas" value={field.value} onChange={field.onChange} error={fieldState.error?.message} />
                                    )}
                                />
                            </FormGrid.Item>
                        </FormGrid>

                        <Section.Scope>
                            <Section.Header title="Ventas sin abono" />
                            <Collection.Root collection={collection} selection="bulk" label="Ventas sin abono">
                                <Collection.View
                                    table={{ ...terminalSaleViews.table, columns: [...SALE_COLUMNS] }}
                                    emptyTitle={providerId ? "Sin ventas pendientes" : "Elija un proveedor"}
                                    emptyDescription={providerId ? "Todas las ventas con tarjeta de este proveedor ya tienen abono." : "Se listan sus ventas con tarjeta sin abono."}
                                />
                            </Collection.Root>
                            {form.formState.errors.sales?.message && (
                                <p className="text-2xs text-destructive">{form.formState.errors.sales.message}</p>
                            )}
                        </Section.Scope>

                        <Section>
                            <Section.Row variant="stat" title="Ventas" value={chosen.length} />
                            <Section.Row variant="stat" title="Bruto" value={<MoneyDisplay amount={gross} />} />
                            <Section.Row variant="stat" title="Comisión" value={<MoneyDisplay amount={-Math.abs(commission)} />} />
                            <Section.Row variant="stat" title="Depósito esperado" strong value={<MoneyDisplay amount={gross - commission} />} />
                        </Section>
                    </FormStack>
                </form>
            </Form>
        </BaseModal>
    )
}

export default ManualTerminalSettlementModal
