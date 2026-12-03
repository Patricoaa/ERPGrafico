"use client"
import { formatCurrency } from "@/lib/money"

import { showApiError } from "@/lib/errors"
import { useState, useMemo } from "react"
import { BaseModal, Banner, CancelButton, SubmitButton, Chip, LabeledInput, LabeledContainer, PeriodValidationDateInput, FormFooter, FormStack, FormGrid } from "@/components/shared"
import { usePartners, subscribedPercentages } from "@/features/contacts"
import { usePartnerMutations, useOnOpen } from "../hooks"
import { type Partner } from "@/features/contacts"
import { toast } from "sonner"
import { UserPlus, TrendingDown } from "lucide-react"
import { AdvancedContactSelector } from "@/components/selectors/AdvancedContactSelector"
import { Collection, useEntityCollection } from "@/components/entity-view"
import { projectionRowEntity, projectionRowViews, type ProjectionRow } from "../entity-view/projectionRow.entity"

interface AddPartnerModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess?: () => void
    /** Contacto preseleccionado (p. ej. «Incorporar como socio» desde la ficha del contacto). */
    initialContactId?: number
}

export function AddPartnerModal({ open, onOpenChange, onSuccess, initialContactId }: AddPartnerModalProps) {
    const [loading, setLoading] = useState(false)
    const { partners } = usePartners()
    const { recordSubscription } = usePartnerMutations()
    const [formData, setFormData] = useState({
        contact_id: "",
        amount: "",
        date: new Date().toISOString().split('T')[0],
        description: "Incorporación de nuevo socio"
    })

    useOnOpen(open, () => setFormData({
        contact_id: initialContactId ? String(initialContactId) : "",
        amount: "",
        date: new Date().toISOString().split('T')[0],
        description: "Incorporación de nuevo socio",
    }))

    const totalCapital = useMemo(() => partners.reduce((acc: number, p: Partner) => {
        const amount = typeof p.partner_total_contributions === 'string'
            ? parseFloat(p.partner_total_contributions)
            : (p.partner_total_contributions || 0)
        return acc + amount
    }, 0), [partners])

    const handleSubmit = async () => {
        if (!formData.contact_id || !formData.amount) {
            toast.error("Debe completar todos los campos obligatorios.")
            return
        }

        setLoading(true)
        try {
            await recordSubscription.mutateAsync({
                contact_id: parseInt(formData.contact_id),
                amount: parseFloat(formData.amount),
                type: 'SUBSCRIPTION',
                date: formData.date,
                description: formData.description
            })
            toast.success("Socio añadido exitosamente")
            onSuccess?.()
            onOpenChange(false)
        } catch (error: unknown) {
            showApiError(error, "Error al añadir socio")
        } finally {
            setLoading(false)
        }
    }

    const newAmount = parseFloat(formData.amount) || 0
    const projectedTotal = totalCapital + newAmount

    const footerContent = (
        <FormFooter
            actions={
                <>
                    <CancelButton onClick={() => onOpenChange(false)} disabled={loading} />
                    <SubmitButton onClick={handleSubmit} disabled={!formData.contact_id || newAmount <= 0} loading={loading}>
                        Confirmar Incorporación
                    </SubmitButton>
                </>
            }
        />
    )

    return (
        <BaseModal
            open={open}
            onOpenChange={onOpenChange}
            size="lg"
            icon={UserPlus}
            title="Incorporación de Nuevo Socio"
            description="Añada un nuevo integrante a la sociedad y registre su compromiso de capital inicial."
            footer={footerContent}
        >
            <FormStack level="sections">
                {/* Selector de nuevo socio */}
                <div className="p-4 border rounded-md bg-muted/30">
                    <FormStack>
                        <LabeledContainer label="Seleccionar Persona / Empresa">
                            <AdvancedContactSelector
                                value={formData.contact_id}
                                onChange={(val) => setFormData(prev => ({ ...prev, contact_id: val || "" }))}
                                placeholder="Busque por nombre o RUT..."
                                className="border-0 focus-visible:ring-0 h-9"
                            />
                        </LabeledContainer>
                        <FormGrid>
                            <FormGrid.Item span={2}>
                                <LabeledInput
                                    label="Aporte de Capital ($)"
                                    type="number"
                                    value={formData.amount}
                                    onChange={(e) => setFormData(prev => ({ ...prev, amount: e.target.value }))}
                                    placeholder="0"
                                    className="font-mono"
                                />
                            </FormGrid.Item>
                            <FormGrid.Item span={2}>
                                <PeriodValidationDateInput
                                    label="Fecha de Incorporación"
                                    date={formData.date ? new Date(formData.date + 'T12:00:00') : undefined}
                                    onDateChange={(d) => {
                                        if (!d) {
                                            setFormData(prev => ({ ...prev, date: "" }))
                                            return
                                        }
                                        setFormData(prev => ({ ...prev, date: d.toISOString().split('T')[0] }))
                                    }}
                                    validationType="accounting"
                                />
                            </FormGrid.Item>
                        </FormGrid>
                    </FormStack>
                </div>

                {/* Proyección de Dilución */}
                <div className="space-y-3">
                    <div className="flex items-center justify-between px-1">
                        <h4 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                            <TrendingDown className="h-4 w-4" />
                            Proyección de Participación (Dilución)
                        </h4>
                        <Chip size="md" intent="primary">
                            Total Proyectado: {formatCurrency(projectedTotal)}
                        </Chip>
                    </div>

                    <RowTable
                        partners={partners}
                        projectedTotal={projectedTotal}
                        newAmount={newAmount}
                    />
                </div>

                <Banner tone="info">
                    Esta acción registrará la suscripción formal de capital. Los aportes reales (efectivo/activos) deben cargarse a través del Libro Auxiliar o Tesorería.
                </Banner>
            </FormStack>
        </BaseModal>
    )
}

function RowTable({ partners, projectedTotal, newAmount }: { partners: Partner[]; projectedTotal: number; newAmount: number }) {
    const subscribedPctById = useMemo(() => subscribedPercentages(partners), [partners])
    const rows: ProjectionRow[] = useMemo(() => {
        const existing: ProjectionRow[] = partners.map(p => {
            const contributions = typeof p.partner_total_contributions === "string"
                ? parseFloat(p.partner_total_contributions)
                : (p.partner_total_contributions || 0)
            const projectedPerc = projectedTotal > 0 ? (contributions / projectedTotal * 100).toFixed(2) : "0.00"
            return {
                id: `existing-${p.id}`,
                name: p.name,
                type: "existing" as const,
                capital: contributions,
                currentPerc: `${subscribedPctById[p.id] ?? "0.00"}%`,
                projectedPerc: `${projectedPerc}%`,
            }
        })

        if (newAmount <= 0) return existing

        return [
            ...existing,
            {
                id: "new-partner",
                name: "NUEVO SOCIO",
                type: "new" as const,
                capital: newAmount,
                currentPerc: "-",
                projectedPerc: `${(newAmount / projectedTotal * 100).toFixed(2)}%`,
            },
        ]
    }, [partners, projectedTotal, newAmount, subscribedPctById])

    const collection = useEntityCollection(
        projectionRowEntity,
        { rows },
        { pagination: { mode: "none" } }
    )

    return (
        <div className="overflow-x-auto">
            <Collection.Root collection={collection} label="Proyección de participación">
                <Collection.View
                    table={projectionRowViews.table}
                    emptyTitle="Sin socios"
                    emptyDescription="No hay socios registrados."
                />
            </Collection.Root>
        </div>
    )
}
