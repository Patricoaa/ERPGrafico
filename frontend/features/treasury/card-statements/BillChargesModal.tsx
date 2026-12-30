"use client"

import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { showApiError } from '@/lib/errors'
import { BaseModal, MoneyDisplay, LabeledInput, LabeledSelect, Metric, FormFooter, CancelButton, SubmitButton, FormStack, FormGrid } from "@/components/shared"
import { toast } from 'sonner'
import { useServerDate } from '@/hooks/useServerDate'
import { treasuryApi } from '../api/treasuryApi'
import type { PendingChargeRow, UpcomingInstallment } from '../types'
import { ChevronDown, ChevronRight, ShoppingCart } from 'lucide-react'
import { Collection, useEntityCollection } from '@/components/entity-view'
import { cardChargeLineEntity, chargeLine, installmentLine } from '../entity-view/cardChargeLine.entity'
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { toDateOnlyISO } from '@/lib/utils'
import { businessToday, businessTodayDate } from '@/lib/business-date'

interface BillChargesModalProps {
    cardAccountId: number
    cardAccountName: string
    total: number
    charges: PendingChargeRow[]
    installments?: UpcomingInstallment[]
    currency?: string
    onSuccess: () => void
    onCancel: () => void
}

interface BreakdownItem {
    label: string
    pendingCharges: PendingChargeRow[]
    installmentRows: UpcomingInstallment[]
    subtotal: number
}

function groupByPurchase(
    charges: PendingChargeRow[],
    installments: UpcomingInstallment[],
): BreakdownItem[] {
    const groups = new Map<string, BreakdownItem>()

    if (charges.length > 0) {
        groups.set('pending', {
            label: 'Sin compra asociada',
            pendingCharges: [...charges],
            installmentRows: [],
            subtotal: charges.reduce((s, c) => s + Number(c.amount), 0),
        })
    }

    for (const inst of installments) {
        const key = `uuid-${inst.group_uuid}`
        let g = groups.get(key)
        if (!g) {
            g = {
                label: inst.partner_name || inst.group_display_id || 'Compra en cuotas',
                pendingCharges: [],
                installmentRows: [],
                subtotal: 0,
            }
            groups.set(key, g)
        }
        g.installmentRows.push(inst)
        g.subtotal += Number(inst.principal_amount)
    }

    return Array.from(groups.values())
}

const MONTHS = [
    { value: '1', label: 'Enero' },
    { value: '2', label: 'Febrero' },
    { value: '3', label: 'Marzo' },
    { value: '4', label: 'Abril' },
    { value: '5', label: 'Mayo' },
    { value: '6', label: 'Junio' },
    { value: '7', label: 'Julio' },
    { value: '8', label: 'Agosto' },
    { value: '9', label: 'Septiembre' },
    { value: '10', label: 'Octubre' },
    { value: '11', label: 'Noviembre' },
    { value: '12', label: 'Diciembre' },
]

const billChargesSchema = z.object({
    periodYear: z.number().min(2020, "Año inválido").max(2030, "Año inválido"),
    periodMonth: z.string().min(1, "El mes es requerido"),
    cutOffDate: z.string().min(1, "La fecha de cierre es requerida"),
    dueDate: z.string().min(1, "La fecha de vencimiento es requerida"),
    minimumPayment: z.string().optional(),
    notes: z.string().optional(),
})

type BillChargesFormValues = z.infer<typeof billChargesSchema>

export function BillChargesModal({
    cardAccountId,
    cardAccountName,
    total,
    charges,
    installments = [],
    currency = 'CLP',
    onSuccess,
    onCancel,
}: BillChargesModalProps) {
    const { serverDate, dateString, year } = useServerDate()
    const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set())

    const form = useForm<BillChargesFormValues>({
        resolver: zodResolver(billChargesSchema),
        defaultValues: {
            periodYear: year ?? businessTodayDate().getFullYear(),
            periodMonth: String(serverDate ? serverDate.getMonth() + 1 : businessTodayDate().getMonth() + 1),
            cutOffDate: dateString || businessToday(),
            dueDate: (() => {
                const date = serverDate ? new Date(serverDate.getTime()) : businessTodayDate()
                date.setMonth(date.getMonth() + 1)
                return toDateOnlyISO(date)
            })(),
            minimumPayment: '',
            notes: '',
        },
    })

    const loading = form.formState.isSubmitting

    const groupedCharges = useMemo(
        () => groupByPurchase(charges, installments),
        [charges, installments],
    )

    const toggleGroup = (key: string) => {
        setExpandedGroups(prev => {
            const next = new Set(prev)
            if (next.has(key)) next.delete(key)
            else next.add(key)
            return next
        })
    }

    const handleSubmit = async (data: BillChargesFormValues) => {
        if (!data.cutOffDate || !data.dueDate) {
            toast.error('Las fechas son requeridas')
            return
        }

        try {
            await treasuryApi.billUnbilledCharges({
                card_account: cardAccountId,
                period_year: data.periodYear,
                period_month: parseInt(data.periodMonth),
                cut_off_date: data.cutOffDate,
                due_date: data.dueDate,
                minimum_payment: data.minimumPayment ? parseFloat(data.minimumPayment) : undefined,
                notes: data.notes ?? '',
            })
            onSuccess()
        } catch (error) {
            showApiError(error, 'Error al facturar cargos')
        }
    }

    return (
        <BaseModal
            open
            onOpenChange={onCancel}
            icon={ShoppingCart}
            title="Facturar Cargos No Facturados"
            description={`Facturar ${cardAccountName}`}
            size="lg"
            footer={
                <FormFooter
                    actions={
                        <>
                            <CancelButton onClick={onCancel} />
                            <SubmitButton type="submit" form="bill-charges-form" loading={loading} disabled={loading}>
                                Facturar Cargos
                            </SubmitButton>
                        </>
                    }
                />
            }
        >
            <form id="bill-charges-form" onSubmit={form.handleSubmit(handleSubmit)}>
                <FormStack>
                    <Metric
                        label="Total a facturar"
                        value={<MoneyDisplay showColor={false} amount={total} currency={currency} />}
                    />

                    {/* ── Desglose por grupo de compra ── */}
                    {groupedCharges.length > 0 && (
                        <div className="rounded-md border">
                            <div className="border-b bg-muted/30 px-4 py-2 text-sm font-medium text-muted-foreground">
                                Desglose por compra
                            </div>
                            <div className="divide-y">
                                {groupedCharges.map((g, idx) => {
                                    const key = g.label + idx
                                    const isExpanded = expandedGroups.has(key)
                                    return (
                                        <div key={key}>
                                            <Button
                                                variant="ghost"
                                                type="button"
                                                onClick={() => toggleGroup(key)}
                                                className="flex w-full items-center gap-2 px-4 py-2.5 text-left hover:bg-muted/20 transition-colors shadow-none text-foreground"
                                            >
                                                {isExpanded ? (
                                                    <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                                                ) : (
                                                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                                                )}
                                                <ShoppingCart className="h-4 w-4 shrink-0 text-muted-foreground" />
                                                <div className="flex-1 min-w-0">
                                                    <div className="text-sm font-medium truncate">
                                                        {g.label}
                                                    </div>
                                                    <div className="flex gap-3 text-xs text-muted-foreground">
                                                        {g.installmentRows.length > 0 && (
                                                            <span>{g.installmentRows[0].total_installments} cuotas</span>
                                                        )}
                                                        {g.pendingCharges.length > 0 && (
                                                            <span>{g.pendingCharges.length} cargo(s)</span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="text-sm font-semibold tabular-nums shrink-0">
                                                    <MoneyDisplay showColor={false} amount={g.subtotal} currency={currency} />
                                                </div>
                                            </Button>

                                            {isExpanded && (
                                                <div className="border-t bg-muted/10 px-4 py-2">
                                                    <GroupLines group={g} currency={currency} />
                                                </div>
                                            )}
                                        </div>
                                    )
                                })}
                            </div>
                        </div>
                    )}

                    <FormGrid>
                        <FormGrid.Item span={2}>
                            <div>
                                <LabeledInput
                                    label="Año"
                                    type="number"
                                    min="2020"
                                    max="2030"
                                    {...form.register("periodYear", { valueAsNumber: true })}
                                    required
                                />
                                {form.formState.errors.periodYear && (
                                    <p className="text-xs text-destructive">{form.formState.errors.periodYear.message}</p>
                                )}
                            </div>
                        </FormGrid.Item>
                        <FormGrid.Item span={2}>
                            <LabeledSelect
                                label="Mes"
                                options={MONTHS}
                                value={form.watch("periodMonth")}
                                onChange={(v) => form.setValue("periodMonth", v)}
                                placeholder="Seleccionar mes"
                                required
                            />
                        </FormGrid.Item>
                    </FormGrid>
                    <FormGrid>
                        <FormGrid.Item span={2}>
                            <LabeledInput
                                label="Fecha de Cierre"
                                type="date"
                                {...form.register("cutOffDate")}
                                required
                            />
                        </FormGrid.Item>
                        <FormGrid.Item span={2}>
                            <LabeledInput
                                label="Fecha de Vencimiento"
                                type="date"
                                {...form.register("dueDate")}
                                required
                            />
                        </FormGrid.Item>
                    </FormGrid>
                    <LabeledInput
                        label="Pago Mínimo (opcional)"
                        type="number"
                        step="1"
                        min="0"
                        {...form.register("minimumPayment")}
                        placeholder="0"
                    />
                    <LabeledInput
                        label="Notas (opcional)"
                        as="textarea"
                        rows={3}
                        {...form.register("notes")}
                        placeholder="Notas sobre la facturación"
                    />
                </FormStack>
            </form>
        </BaseModal>
    )
}

/** A purchase's installments and pending charges, read only (entity-view). */
function GroupLines({ group, currency }: { group: { installmentRows: UpcomingInstallment[]; pendingCharges: PendingChargeRow[] }; currency: string }) {
    const { entity, views } = cardChargeLineEntity(currency)
    const rows = useMemo(
        () => [...group.installmentRows.map(installmentLine), ...group.pendingCharges.map(chargeLine)],
        [group.installmentRows, group.pendingCharges],
    )
    const collection = useEntityCollection(entity, { rows, rowCount: rows.length }, { pagination: { mode: "none" } })
    return (
        <Collection.Root collection={collection} label="Cuotas y cargos de la compra">
            <Collection.View table={views.table} />
        </Collection.Root>
    )
}
