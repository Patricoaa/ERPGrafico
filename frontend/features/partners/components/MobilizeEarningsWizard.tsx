"use client"

import { showApiError } from "@/lib/errors"
import React, { useState, useEffect, useMemo } from "react"
import { FormStack, LabeledInput, PeriodValidationDateInput, GenericWizard, type WizardStep, DataCell, Section } from "@/components/shared"
import { EditableCollection, editableSchema, toEditableErrors, type EditableErrors, type EditableRowValue } from "@/components/entity-view"
import { availableEarningsOf, mobilizeEarningsEditable } from "../entity-view/partnerPayout.entity"
import { usePartners } from "@/features/contacts"
import { usePartnerMutations } from "../hooks"
import { toast } from "sonner"

import { ArrowRightLeft } from "lucide-react"
import { type Partner } from "@/features/contacts"
import { toDateOnlyISO } from "@/lib/utils"
import { businessToday } from "@/lib/business-date"

interface MobilizeEarningsWizardProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess?: () => void
    initialPartnerId?: number
}

export function MobilizeEarningsWizard({ open, onOpenChange, onSuccess, initialPartnerId }: MobilizeEarningsWizardProps) {
    const [loading, setLoading] = useState(false)
    const { partners: allPartners } = usePartners()
    const { mobilizeRetainedEarnings } = usePartnerMutations()
    const [partners, setPartners] = useState<Partner[]>([])
    const [mobilizations, setMobilizations] = useState<Record<number, { dividend: number, reinvest: number }>>({})
    const [date, setDate] = useState(() => businessToday())
    const [description, setDescription] = useState("Movilización de utilidades retenidas")

    const prevOpen = React.useRef(open)
    useEffect(() => {
        if (open && !prevOpen.current) {
            requestAnimationFrame(() => {
                setDate(businessToday())
                setDescription("Movilización de utilidades retenidas")
            })
        }
        prevOpen.current = open
    }, [open])

    useEffect(() => {
        if (!open) return
        let availablePartners = allPartners.filter((p: Partner) => parseFloat(p.partner_earnings_balance || "0") > 0)
        if (initialPartnerId) {
            availablePartners = availablePartners.filter((p: Partner) => p.id === initialPartnerId)
        }
        const initial: Record<number, { dividend: number, reinvest: number }> = {}
        availablePartners.forEach((p: Partner) => {
            initial[p.id] = { dividend: 0, reinvest: 0 }
        })
        // eslint-disable-next-line react-hooks/set-state-in-effect -- reinicia el borrador al abrir con la lista cacheada
        setPartners(availablePartners)
        setMobilizations(initial)
    }, [open, initialPartnerId, allPartners])

    const handleExecute = async () => {
        setLoading(true)
        try {
            const payload = Object.keys(mobilizations).map(idStr => {
                const id = parseInt(idStr)
                return {
                    partner_id: id,
                    dividend_amount: mobilizations[id].dividend,
                    reinvest_amount: mobilizations[id].reinvest
                }
            }).filter(m => m.dividend_amount > 0 || m.reinvest_amount > 0)

            await mobilizeRetainedEarnings.mutateAsync({
                date,
                description,
                mobilizations: payload
            })

            toast.success("Utilidades movilizadas correctamente.")
            onSuccess?.()
            onOpenChange(false)
        } catch (error: unknown) {
            showApiError(error, "Error al movilizar utilidades")
        } finally {
            setLoading(false)
        }
    }

    const { mobilizationValue, mobilizationErrors } = useMemo(() => {
        const value: EditableRowValue[] = partners.map((p) => ({
            key: String(p.id),
            values: { dividend: mobilizations[p.id]?.dividend ?? 0, reinvest: mobilizations[p.id]?.reinvest ?? 0 },
        }))
        const parsed = editableSchema(mobilizeEarningsEditable, partners).safeParse(value)
        const errors: EditableErrors = parsed.success ? {} : toEditableErrors(parsed.error, value)
        // Both amounts draw on the same balance: their sum is capped too (a rule across two cells).
        for (const p of partners) {
            const { dividend = 0, reinvest = 0 } = mobilizations[p.id] ?? {}
            const key = String(p.id)
            if (dividend + reinvest > availableEarningsOf(p) && !errors[key]?.reinvest) {
                errors[key] = { ...errors[key], reinvest: "La suma supera lo disponible" }
            }
        }
        return { mobilizationValue: value, mobilizationErrors: errors }
    }, [partners, mobilizations])

    const steps: WizardStep[] = useMemo(() => {
        const totalDividend = Object.values(mobilizations).reduce((s, v) => s + v.dividend, 0)
        const totalReinvest = Object.values(mobilizations).reduce((s, v) => s + v.reinvest, 0)
        const totalMobilized = totalDividend + totalReinvest

        const hasErrors = partners.some(partner => {
            const available = parseFloat(partner.partner_earnings_balance || "0")
            const divValue = mobilizations[partner.id]?.dividend || 0
            const reinvValue = mobilizations[partner.id]?.reinvest || 0
            return (divValue + reinvValue) > available
        })

        return [
            {
                id: 1,
                title: "Asignación de Saldos",
                isValid: totalMobilized > 0 && !hasErrors,
                component: (
                    <div className="space-y-4">
                        <div className="flex justify-between items-end mb-4">
                            <div>
                                <p className="text-3xs font-bold uppercase text-muted-foreground tracking-widest">Total a Movilizar</p>
                                <DataCell.Currency value={totalMobilized} weight="bold" className="justify-start text-2xl text-primary mt-1" />
                            </div>
                        </div>

                        {partners.length === 0 ? (
                            <div className="text-center py-8 text-muted-foreground text-sm">
                                No hay socios con utilidades retenidas disponibles.
                            </div>
                        ) : (
                                <EditableCollection
                                    definition={mobilizeEarningsEditable}
                                    rows={partners}
                                    value={mobilizationValue}
                                    onChange={(next) => setMobilizations(Object.fromEntries(next.map((v) => [Number(v.key), { dividend: v.values.dividend ?? 0, reinvest: v.values.reinvest ?? 0 }])))}
                                    errors={mobilizationErrors}
                                    label="Montos a movilizar por socio"
                                />
                        )}
                        {hasErrors && (
                            <p className="text-xs text-destructive mt-2 text-right font-medium">
                                Los montos asignados no pueden superar el disponible de cada socio.
                            </p>
                        )}
                    </div>
                )
            },
            {
                id: 2,
                title: "Confirmación",
                isValid: true,
                component: (
                    <FormStack level="sections">
                        <div className="bg-muted/30 p-4 rounded-md flex items-start gap-3 border border-border/50">
                            <ArrowRightLeft className="w-5 h-5 text-primary mt-0.5" />
                            <div className="space-y-1">
                                <h4 className=" font-semibold text-sm">Resumen de Movilización</h4>
                                <p className="text-xs text-muted-foreground leading-relaxed">
                                    Se procederá a movilizar utilidades retenidas pasadas.
                                    Este proceso generará automáticamente los asientos contables correspondientes
                                    disminuyendo la cuenta de utilidades retenidas y abonando a las cuentas de dividendos por pagar o capital suscrito.
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="surface-panel space-y-1 p-3">
                                <p className="text-3xs uppercase text-muted-foreground font-bold tracking-wider">A Dividendos Pagar</p>
                                <DataCell.Currency value={totalDividend} weight="semibold" className="justify-start text-xl text-foreground" />
                            </div>
                            <div className="surface-panel space-y-1 p-3">
                                <p className="text-3xs uppercase text-muted-foreground font-bold tracking-wider">A Re-Inversión</p>
                                <DataCell.Currency value={totalReinvest} weight="semibold" className="justify-start text-xl text-muted-foreground" />
                            </div>
                        </div>

                        <div className="pt-2">
                            <FormStack>
                                <Section.Header title="Opciones Adicionales" />

                                <PeriodValidationDateInput
                                    label="Fecha Contable"
                                    date={date ? new Date(date + 'T12:00:00') : undefined}
                                    onDateChange={(d) => {
                                        if (!d) {
                                            setDate("")
                                            return
                                        }
                                        setDate(toDateOnlyISO(d))
                                    }}
                                    validationType="accounting"
                                />

                                <LabeledInput
                                    label="Descripción del Asiento"
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    placeholder="Distribución extraordinaria de utilidades..."
                                />
                            </FormStack>
                        </div>
                    </FormStack>
                )
            }
        ]
    }, [partners, mobilizations, date, description, mobilizationValue, mobilizationErrors])

    return (
        <GenericWizard
            open={open}
            onOpenChange={onOpenChange}
            title="Movilizar Utilidades Retenidas"
            steps={steps}
            onComplete={handleExecute}
            onClose={() => onOpenChange(false)}
            isCompleting={loading}
        />
    )
}
