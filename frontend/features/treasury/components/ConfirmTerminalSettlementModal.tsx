"use client"

import { useMemo } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Check } from "lucide-react"
import { BaseModal, CancelButton, FormStack, FormFooter, LabeledSelect, MoneyDisplay, Section, SubmitButton } from "@/components/shared"
import { Form, FormField } from "@/components/ui/form"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { usePaymentMethods } from "../hooks/useMasterData"
import { useTerminalProviders } from "../hooks/useTerminalProviders"
import { useTerminalSettlementMutations } from "../hooks/useTerminalSettlements"
import type { TerminalSettlement } from "../types"
import { confirmSettlementSchema, toPaymentMethodId, type ConfirmSettlementFormValues } from "./TerminalSettlementModals.schema"

interface ConfirmTerminalSettlementModalProps {
    settlement: TerminalSettlement
    open: boolean
    onOpenChange: (open: boolean) => void
}

const EMPTY: ConfirmSettlementFormValues = { payment_method: "" }

/**
 * Confirma un abono (ADR-0224): registra el ingreso del depósito en el banco elegido y el asiento
 * banco + comisión contra la cuenta por cobrar del terminal. El método por defecto es el de la cuenta
 * de depósito configurada en el proveedor.
 */
export function ConfirmTerminalSettlementModal({ settlement, open, onOpenChange }: ConfirmTerminalSettlementModalProps) {
    const { confirmSettlement, isConfirming } = useTerminalSettlementMutations()
    const { methods } = usePaymentMethods()
    const { providers } = useTerminalProviders()
    const provider = providers.find((p) => p.id === settlement.provider)

    const options = useMemo(
        () => (methods ?? [])
            .filter((m) => m.is_active && m.allow_for_sales && m.method_type !== "CARD_TERMINAL")
            .map((m) => ({ value: String(m.id), label: `${m.name} · ${m.treasury_account_name}` })),
        [methods],
    )
    const defaultMethod = useMemo(() => {
        const account = provider?.default_deposit_account
        const method = (methods ?? []).find((m) => account && m.treasury_account === account && m.method_type !== "CARD_TERMINAL" && m.is_active)
        return method ? String(method.id) : ""
    }, [methods, provider?.default_deposit_account])

    const form = useForm<ConfirmSettlementFormValues>({
        resolver: zodResolver(confirmSettlementSchema),
        defaultValues: EMPTY,
    })
    useInitializeDrawerForm({ form, open, initialData: { payment_method: defaultMethod }, defaultValues: EMPTY })

    const onSubmit = async (values: ConfirmSettlementFormValues) => {
        try {
            await confirmSettlement({ id: settlement.id, paymentMethod: toPaymentMethodId(values) })
            onOpenChange(false)
        } catch {
            // The hook toasts the error; the modal stays open to pick another method.
        }
    }

    return (
        <BaseModal
            open={open}
            onOpenChange={onOpenChange}
            size="sm"
            asDialog
            icon={Check}
            title={`Confirmar abono ${settlement.display_id}`}
            description="Registra el depósito en el banco y descuenta la comisión de la cuenta por cobrar del terminal."
            footer={
                <FormFooter
                    actions={
                        <>
                            <CancelButton onClick={() => onOpenChange(false)} />
                            <SubmitButton type="submit" form="confirm-settlement-form" loading={isConfirming} disabled={isConfirming}>
                                Confirmar abono
                            </SubmitButton>
                        </>
                    }
                />
            }
        >
            <Form {...form}>
                <form id="confirm-settlement-form" onSubmit={form.handleSubmit(onSubmit)}>
                    <FormStack>
                        <Section>
                            <Section.Row variant="stat" title="Bruto" value={<MoneyDisplay amount={settlement.gross_amount} />} />
                            <Section.Row variant="stat" title="Comisión (con IVA)" value={<MoneyDisplay amount={-Math.abs(Number(settlement.commission_amount))} />} />
                            <Section.Row variant="stat" title="Depósito" strong value={<MoneyDisplay amount={settlement.net_amount} />} />
                        </Section>
                        <FormField
                            control={form.control}
                            name="payment_method"
                            render={({ field, fieldState }) => (
                                <LabeledSelect
                                    label="Método de depósito"
                                    value={field.value}
                                    onChange={field.onChange}
                                    options={options}
                                    placeholder="Cuenta de depósito del proveedor"
                                    error={fieldState.error?.message}
                                    hint={provider?.default_deposit_account_name ? `Por defecto: ${provider.default_deposit_account_name}` : "El proveedor no tiene cuenta de depósito por defecto"}
                                />
                            )}
                        />
                    </FormStack>
                </form>
            </Form>
        </BaseModal>
    )
}

export default ConfirmTerminalSettlementModal
