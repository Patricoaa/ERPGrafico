"use client"

import React, { useId, useMemo } from 'react'
import { useInitializeDrawerForm } from '@/hooks/useInitializeDrawerForm'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { Resolver } from 'react-hook-form'
import * as z from 'zod'
import { Form, FormField } from '@/components/ui/form'
import { Banner, LabeledInput, MoneyDisplay, Section, FormGrid } from "@/components/shared"
import { EntityDrawer } from "@/features/_shared"
import { Send, AlertCircle, Settings } from 'lucide-react'
import { useLoanMutations } from '../hooks/useLoans'
import { showApiError } from '@/lib/errors'
import { AccountSelector } from '@/components/selectors/AccountSelector'
import { useServerDate } from '@/hooks/useServerDate'
import { useTreasurySettings } from '@/features/settings'
import type { BankLoan } from './types'

const schema = z.object({
    date: z.string().min(1, 'Fecha es requerida'),
    opening_fee: z.string().min(1, 'Comisión apertura es requerida'),
    stamp_tax: z.string().min(1, 'Impuesto timbres es requerido'),
    commission_expense_account: z.string().optional(),
    stamp_tax_expense_account: z.string().optional(),
})

type FormValues = z.infer<typeof schema>

interface Props {
    open: boolean
    onOpenChange: (open: boolean) => void
    loan: BankLoan | null
    onSuccess?: () => void
}

export function LoanDisburseDrawer({ open, onOpenChange, loan, onSuccess }: Props) {
    const { disburse, isDisbursing } = useLoanMutations()
    const formId = useId()

    // Leemos la config de tesorería para saber si los settings de gastos
    // están definidos. Si NO lo están y hay cargos > 0, mostramos los
    // selectores como escape híbrido (Opción C).
    const { settings: treasurySettings } = useTreasurySettings()
    const { dateString } = useServerDate()

    const defaultValues = useMemo<FormValues>(() => ({
        date: dateString || new Date().toISOString().slice(0, 10),
        opening_fee: loan?.opening_fee ?? '0',
        stamp_tax: loan?.stamp_tax ?? '0',
        commission_expense_account: '',
        stamp_tax_expense_account: '',
    }), [loan, dateString])

    const form = useForm<FormValues>({
        resolver: zodResolver(schema) as unknown as Resolver<FormValues>,
        defaultValues,
    })

    useInitializeDrawerForm({
        form,
        open,
        initialData: loan,
        defaultValues: () => defaultValues,
        mapData: (l) => ({
            date: dateString || new Date().toISOString().slice(0, 10),
            opening_fee: l.opening_fee ?? '0',
            stamp_tax: l.stamp_tax ?? '0',
            commission_expense_account: '',
            stamp_tax_expense_account: '',
        }),
    })

    // Detección reactiva: ¿hay cargos > 0 sin setting definido?
    const openingFee = parseFloat(form.watch('opening_fee') ?? '0')
    const stampTax = parseFloat(form.watch('stamp_tax') ?? '0')
    const hasOpeningFee = openingFee > 0
    const hasStampTax = stampTax > 0
    const settingHasCommission = !!treasurySettings?.loan_commission_expense_account
    const settingHasStampTax = !!treasurySettings?.loan_stamp_tax_expense_account
    const showCommissionSelector = hasOpeningFee && !settingHasCommission
    const showStampTaxSelector = hasStampTax && !settingHasStampTax
    const anySelectorShown = showCommissionSelector || showStampTaxSelector

    if (!loan) return null

    const onSubmit = async (values: FormValues) => {
        try {
            await disburse({
                id: loan.id,
                payload: {
                    date: values.date,
                    opening_fee: values.opening_fee,
                    stamp_tax: values.stamp_tax,
                    commission_expense_account: values.commission_expense_account
                        ? parseInt(values.commission_expense_account)
                        : null,
                    stamp_tax_expense_account: values.stamp_tax_expense_account
                        ? parseInt(values.stamp_tax_expense_account)
                        : null,
                },
            })
            onSuccess?.()
            onOpenChange(false)
        } catch (error) {
            showApiError(error, "Error al desembolsar crédito")
        }
    }

    return (
        <EntityDrawer
            archetype="catalog"
            label="treasury.bankloan"
            size="complex"
            open={open}
            onOpenChange={onOpenChange}
            form={{ id: formId, pending: isDisbursing, submitLabel: "Confirmar Desembolso" }}
            // The operation is named by what it does and carries the loan it acts on.
            identityOptions={{
                icon: Send,
                overrideTitle: "Desembolsar Crédito",
                overrideSubtitle: (
                    <div className="space-y-1">
                        <div>
                            <span className="font-semibold">{loan.display_id}</span>
                            {' — '}
                            {loan.lender_name}
                            {loan.loan_number ? ` · ${loan.loan_number}` : ''}
                        </div>
                        <div className="text-xs">
                            Capital:&nbsp;
                            <MoneyDisplay amount={parseFloat(loan.principal)} />
                            {' · '}
                            Plazo: {loan.term_months} meses
                        </div>
                    </div>
                ),
            }}
        >
            <>
            <Form {...form}>
                <form id={formId} onSubmit={form.handleSubmit(onSubmit)}>
                    <Section.Header title="Datos del Desembolso" icon={Send} />
                    <FormGrid>
                        <FormGrid.Item><FormField
                            control={form.control}
                            name="date"
                            render={({ field, fieldState }) => (
                                <LabeledInput
                                    label="Fecha de Desembolso"
                                    type="date"
                                    required
                                    {...field}
                                    error={fieldState.error?.message}
                                />
                            )}
                        /></FormGrid.Item>
                    </FormGrid>

                    <Section.Header title="Cargos Materializados" icon={Send} />
                    <p className="text-xs text-muted-foreground -mt-2">
                        Edita los cargos que se aplicarán <strong>en este desembolso</strong>.
                        Si difieren del contrato original ({loan.opening_fee} apertura, {loan.stamp_tax} timbres),
                        la diferencia se registrará en las notas del movimiento.
                    </p>
                    <FormGrid>
                        <FormGrid.Item span={2}><FormField
                            control={form.control}
                            name="opening_fee"
                            render={({ field, fieldState }) => (
                                <LabeledInput
                                    label="Comisión de Apertura"
                                    type="number"
                                    step="1"
                                    required
                                    {...field}
                                    error={fieldState.error?.message}
                                />
                            )}
                        /></FormGrid.Item>
                        <FormGrid.Item span={2}><FormField
                            control={form.control}
                            name="stamp_tax"
                            render={({ field, fieldState }) => (
                                <LabeledInput
                                    label="Impuesto de Timbres"
                                    type="number"
                                    step="1"
                                    required
                                    {...field}
                                    error={fieldState.error?.message}
                                />
                            )}
                        /></FormGrid.Item>
                    </FormGrid>

                    {anySelectorShown && (
                        <Section.Header title="Cuentas de Gasto (escape)" icon={Settings} />
                    )}
                    {anySelectorShown && (
                        <p className="text-xs text-muted-foreground -mt-2">
                            Los settings de Tesorería no tienen configuradas las cuentas de
                            gasto financiero. Selecciónelas acá o configúrelas en
                            <strong> Configuración &rsaquo; Tesorería &rsaquo; Cuentas de Gasto Financiero</strong>.
                        </p>
                    )}

                    {showCommissionSelector && (
                        <FormField
                            control={form.control}
                            name="commission_expense_account"
                            render={({ field, fieldState }) => (
                                <AccountSelector
                                    label="Cuenta de Gasto — Comisión Apertura"
                                    value={field.value}
                                    onChange={(v) => field.onChange(v ?? '')}
                                    accountType="EXPENSE"
                                    error={fieldState.error?.message}
                                />
                            )}
                        />
                    )}

                    {showStampTaxSelector && (
                        <FormField
                            control={form.control}
                            name="stamp_tax_expense_account"
                            render={({ field, fieldState }) => (
                                <AccountSelector
                                    label="Cuenta de Gasto — Impuesto de Timbres (ITE)"
                                    value={field.value}
                                    onChange={(v) => field.onChange(v ?? '')}
                                    accountType="EXPENSE"
                                    error={fieldState.error?.message}
                                />
                            )}
                        />
                    )}

                    {(showCommissionSelector || showStampTaxSelector) && (
                        <Banner tone="info" icon={AlertCircle} title="Escape por desembolso">
                            Está configurando las cuentas sólo para este desembolso.
                            Para que el sistema las use siempre, configúrelas en
                            Configuración &rsaquo; Tesorería &rsaquo; Cuentas de Gasto Financiero.
                        </Banner>
                    )}
                </form>
            </Form>
            </>
        </EntityDrawer>
    )
}
