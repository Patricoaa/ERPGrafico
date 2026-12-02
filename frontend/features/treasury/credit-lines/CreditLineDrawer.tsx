'use client'

import { useEffect, useState } from 'react'
import { useInitializeDrawerForm } from '@/hooks/useInitializeDrawerForm'
import { useForm, Controller, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useCreditLineMutations } from '../hooks/useCreditLines'
import { LabeledInput, LabeledSelect, LabeledCheckbox, Section } from '@/components/shared'
import { EntityDrawer, useRecordActions } from '@/features/_shared'
import { showApiError } from "@/lib/errors"
import { useCreditLineRecordActions } from '../hooks/useCreditLineRecordActions'
import { creditLineActions } from './creditLineActions'
import { creditLineSchema as schema, type CreditLineFormValues as FormValues } from './schema'
import type { CreditLine, CreditLineCreatePayload } from './types'
import type { TreasuryAccount } from '../types'
import { treasuryApi } from '@/features/treasury'
import { FormStack, FormGrid } from "@/components/shared"

const FIELDS = ['treasury_account', 'code', 'currency', 'credit_limit', 'interest_rate', 'rate_basis', 'spread', 'commitment_fee', 'valid_from', 'valid_until', 'auto_renewal', 'renewal_term_months', 'collateral_notes', 'notes', 'status']

interface Props {
    open: boolean
    onOpenChange: (open: boolean) => void
    creditLine?: CreditLine | null
    treasuryAccountId?: number
}

/** Línea de crédito (sobregiro) de una cuenta corriente — arquetipo catálogo (ADR-0170). */
export function CreditLineDrawer({ open, onOpenChange, creditLine, treasuryAccountId }: Props) {
    const { create, update } = useCreditLineMutations()
    const [checkingAccounts, setCheckingAccounts] = useState<TreasuryAccount[]>([])
    const [accountName, setAccountName] = useState('')

    const form = useForm<FormValues>({
        resolver: zodResolver(schema) as unknown as Resolver<FormValues>,
        defaultValues: {
            treasury_account: treasuryAccountId ?? 0,
            code: '',
            currency: 'CLP',
            credit_limit: '',
            interest_rate: '',
            rate_basis: 'MONTHLY',
            spread: '0',
            commitment_fee: '0',
            valid_from: '',
            valid_until: null,
            auto_renewal: false,
            renewal_term_months: null,
            collateral_notes: '',
            notes: '',
            status: 'ACTIVE',
        },
    })

    useInitializeDrawerForm({
        form,
        open,
        initialData: creditLine,
        defaultValues: () => ({
            treasury_account: treasuryAccountId ?? 0,
            code: '',
            currency: 'CLP' as const,
            credit_limit: '',
            interest_rate: '',
            rate_basis: 'MONTHLY' as const,
            spread: '0',
            commitment_fee: '0',
            valid_from: '',
            valid_until: null,
            auto_renewal: false,
            renewal_term_months: null,
            collateral_notes: '',
            notes: '',
            status: 'ACTIVE' as const,
        }),
        mapData: (data) => ({
            treasury_account: data.treasury_account,
            code: data.code || '',
            currency: data.currency,
            credit_limit: data.credit_limit,
            interest_rate: data.interest_rate,
            rate_basis: data.rate_basis ?? 'MONTHLY',
            spread: data.spread,
            commitment_fee: data.commitment_fee,
            valid_from: data.valid_from,
            valid_until: data.valid_until,
            auto_renewal: data.auto_renewal,
            renewal_term_months: data.renewal_term_months,
            collateral_notes: data.collateral_notes,
            notes: data.notes,
            status: data.status,
        }),
    })

    useEffect(() => {
        if (!open) return
        const load = async () => {
            const accounts = await treasuryApi.getAccounts({ account_type: 'CHECKING' })
            setCheckingAccounts(accounts)
            const taId = creditLine?.treasury_account ?? treasuryAccountId
            if (taId) {
                const acc = accounts.find((a: TreasuryAccount) => a.id === taId)
                setAccountName(acc?.name ?? '')
            }
        }
        load()
    }, [open, creditLine, treasuryAccountId])

    // Record actions: same definition, confirmation and permission as the row (ADR-0171).
    const recordActions = useCreditLineRecordActions({ onArchived: () => onOpenChange(false) })
    const { forDrawer } = useRecordActions(creditLineActions, recordActions.ctx, 'treasury.creditline')

    const onSubmit = async (values: FormValues) => {
        try {
            if (creditLine) {
                await update.mutateAsync({ id: creditLine.id, data: values })
            } else {
                await create.mutateAsync(values as unknown as CreditLineCreatePayload)
            }
            onOpenChange(false)
        } catch (error: unknown) {
            showApiError(error, "No se pudo guardar la línea de crédito")
        }
    }

    const accountOptions = checkingAccounts.map((a: TreasuryAccount) => ({
        value: String(a.id),
        label: `${a.name} (${a.bank_name ?? 'Sin banco'})`,
    }))

    const currencyOptions = [
        { value: 'CLP', label: 'CLP' },
        { value: 'UF', label: 'UF' },
    ]

    const rateBasisOptions = [
        { value: 'MONTHLY', label: 'Mensual' },
        { value: 'ANNUAL', label: 'Anual' },
    ]

    return (
        <>
            <EntityDrawer
                archetype="catalog"
                size="medium"
                label="treasury.creditline"
                record={creditLine}
                open={open}
                onOpenChange={onOpenChange}
                // Opens on top of TreasuryAccountDrawer: anchor to the screen, not to that drawer.
                boundary="screen"
                actions={forDrawer(creditLine)}
                form={{ id: 'credit-line-form', pending: create.isPending || update.isPending, fields: FIELDS }}
            >
                <form id="credit-line-form" onSubmit={form.handleSubmit(onSubmit)}>
                    <Section title="Términos">
                        <FormStack>
                        {/* Cuenta Bancaria */}
                        <Controller control={form.control} name="treasury_account" render={({ field }) => (
                            treasuryAccountId ? (
                                <LabeledInput
                                    name={field.name}
                                    value={accountName || `Cuenta #${treasuryAccountId}`}
                                    disabled
                                    label="Cuenta Bancaria"
                                />
                            ) : (
                                <LabeledSelect
                                    value={field.value ? String(field.value) : ''}
                                    onChange={(v) => {
                                        field.onChange(Number(v))
                                        const acc = checkingAccounts.find((a: TreasuryAccount) => a.id === Number(v))
                                        setAccountName(acc?.name ?? '')
                                    }}
                                    label="Cuenta Bancaria"
                                    options={accountOptions}
                                    placeholder="Seleccionar cuenta"
                                />
                            )
                        )} />

                        <FormGrid>
                            {/* Código */}
                            <FormGrid.Item span={2}><LabeledInput
                                {...form.register('code')}
                                label="Código"
                                placeholder="Código opcional"
                            /></FormGrid.Item>

                            {/* Moneda */}
                            <FormGrid.Item span={2}><Controller control={form.control} name="currency" render={({ field }) => (
                                <LabeledSelect
                                    value={field.value}
                                    onChange={field.onChange}
                                    label="Moneda"
                                    options={currencyOptions}
                                />
                            )} /></FormGrid.Item>
                        </FormGrid>

                        {/* Límite de Crédito */}
                        <LabeledInput
                            {...form.register('credit_limit')}
                            label="Límite de Crédito"
                            type="number"
                            step="1"
                            placeholder="Ej: 5000000"
                        />

                        <FormGrid>
                            {/* Tasa % */}
                            <FormGrid.Item span={2}><LabeledInput
                                {...form.register('interest_rate')}
                                label="Tasa %"
                                type="number"
                                step="0.0001"
                                placeholder="Ej: 1.5"
                            /></FormGrid.Item>

                            {/* Base */}
                            <FormGrid.Item span={2}><Controller control={form.control} name="rate_basis" render={({ field }) => (
                                <LabeledSelect
                                    value={field.value}
                                    onChange={field.onChange}
                                    label="Base"
                                    options={rateBasisOptions}
                                />
                            )} /></FormGrid.Item>

                            {/* Spread % */}
                            <FormGrid.Item><LabeledInput
                                {...form.register('spread')}
                                label="Spread %"
                                type="number"
                                step="0.0001"
                                placeholder="0"
                            /></FormGrid.Item>
                        </FormGrid>

                        <FormGrid>
                            {/* Vigencia Desde */}
                            <FormGrid.Item span={2}><LabeledInput
                                {...form.register('valid_from')}
                                label="Vigencia Desde"
                                type="date"
                            /></FormGrid.Item>

                            {/* Vigencia Hasta */}
                            <FormGrid.Item span={2}><LabeledInput
                                {...form.register('valid_until')}
                                label="Vigencia Hasta"
                                type="date"
                            /></FormGrid.Item>
                        </FormGrid>

                        {/* Renovación Automática */}
                        <Controller control={form.control} name="auto_renewal" render={({ field }) => (
                            <LabeledCheckbox
                                label="Renovación Automática"
                                description="Renovar la línea de crédito automáticamente al vencer"
                                checked={field.value}
                                onCheckedChange={field.onChange}
                            />
                        )} />

                        {form.watch('auto_renewal') && (
                            <LabeledInput
                                {...form.register('renewal_term_months')}
                                label="Plazo Renovación (meses)"
                                type="number"
                                placeholder="Ej: 12"
                            />
                        )}

                        {/* Garantías */}
                        <LabeledInput
                            {...form.register('collateral_notes')}
                            label="Garantías"
                            placeholder="Detalle de garantías..."
                        />

                        {/* Notas */}
                        <LabeledInput
                            {...form.register('notes')}
                            label="Notas"
                            placeholder="Notas adicionales..."
                        />
                        </FormStack>
                    </Section>
                </form>
            </EntityDrawer>
            {recordActions.dialogs}
        </>
    )
}
