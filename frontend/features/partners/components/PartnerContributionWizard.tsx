"use client"

import { useMemo } from "react"
import { ArrowDownCircle, Lock } from "lucide-react"
import { toast } from "sonner"
import { Banner, Chip, FadeIn, FormGrid, FormStack, GenericWizard, LabeledInput, LabeledSelect, type WizardStep } from "@/components/shared"
import { netEquityPercentages } from "@/features/contacts"
import { formatCurrency } from "@/lib/money"
import { usePartnerMovementForm, usePartnerMutations } from "../hooks"
import { AssetSection, CashSection, MovementMethodChoice, PartnerChoice, PartnerStatusSummary } from "./partnerMovementFields"

interface PartnerContributionWizardProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess?: () => void
    initialPartnerId?: string
    initialAmount?: string
    lockAmount?: boolean
}

export function PartnerContributionWizard({
    open,
    onOpenChange,
    onSuccess,
    initialPartnerId,
    initialAmount,
    lockAmount = false
}: PartnerContributionWizardProps) {
    const { createTransaction, recordGoodsMovement } = usePartnerMutations()
    const form = usePartnerMovementForm({
        open, onOpenChange, onSuccess, initialPartnerId,
        initialCash: initialAmount ? { amount: initialAmount, description: "Pago de capital pendiente" } : undefined,
    })
    const { partners, selectedPartner, method, cashData } = form
    const { assetData, setAssetData, setUom, productUoMs } = form.assets
    const equityPctById = useMemo(() => netEquityPercentages(partners), [partners])
    const assetTotalValue = (Number(assetData.quantity) || 0) * (Number(assetData.unitCost) || 0)

    const handleComplete = async () => {
        const contactId = parseInt(form.partnerId)
        const amount = parseFloat(lockAmount && initialAmount ? initialAmount : cashData.amount)
        if (method === "CASH" && !(amount > 0)) {
            toast.error("El importe del pago debe ser mayor a cero.")
            return
        }
        await form.submit(
            () => method === "CASH"
                ? createTransaction.mutateAsync({
                    contactId,
                    data: {
                        transaction_type: "CAPITAL_CASH",
                        amount,
                        date: cashData.date,
                        treasury_account_id: parseInt(cashData.treasuryAccountId),
                        description: cashData.description,
                    },
                })
                : recordGoodsMovement.mutateAsync({
                    contactId,
                    data: {
                        direction: "CONTRIBUTION",
                        product_id: Number(assetData.productId),
                        warehouse_id: Number(assetData.warehouseId),
                        quantity: Number(assetData.quantity),
                        uom_id: assetData.uomId ? Number(assetData.uomId) : undefined,
                        unit_cost: Number(assetData.unitCost),
                        description: assetData.description,
                    },
                }),
            { success: "Aporte registrado exitosamente", error: "Error al registrar aporte" },
        )
    }

    const steps: WizardStep[] = [
        {
            id: "partner",
            title: "Selección de Socio",
            description: "Identifique quién realiza el aporte",
            isValid: !!form.partnerId,
            component: (
                <PartnerChoice form={form} label="Socio Aportante" disabled={!!initialPartnerId}>
                    {selectedPartner && (
                        <PartnerStatusSummary
                            className="bg-muted/30"
                            title="Estado Societario"
                            chip={<Chip size="xs" intent="primary">Activo</Chip>}
                            figures={[
                                { label: "Capital Pendiente", value: <span className="text-warning-text">{formatCurrency(selectedPartner.partner_pending_capital)}</span> },
                                { label: "Participación", value: <span className="text-primary">{equityPctById[selectedPartner.id] ?? "0"}%</span> },
                            ]}
                        />
                    )}
                </PartnerChoice>
            )
        },
        {
            id: "method",
            title: "Tipo de Recurso",
            description: "¿Qué se está aportando?",
            isValid: !!method,
            component: (
                <MovementMethodChoice
                    form={form}
                    cashDescription="Caja, banco o transferencia bancaria electrónica."
                    assetsDescription="Materias primas, insumos o productos para la venta."
                />
            )
        },
        {
            id: "details",
            title: "Detalles del Aporte",
            description: "Complete la información de registro",
            isValid: method === "CASH"
                ? (!!cashData.amount && !!cashData.treasuryAccountId)
                : (!!assetData.productId && !!assetData.warehouseId && !!assetData.quantity && Number(assetData.unitCost) > 0),
            component: method === "CASH" ? (
                <FadeIn className="py-4">
                    <FormStack>
                        {lockAmount && (
                            <Banner
                                tone="info"
                                icon={Lock}
                                bleed="lg"
                                title="Pago total del capital pendiente"
                                value={<span className="text-sm font-black font-mono">{formatCurrency(parseFloat(cashData.amount) || 0)}</span>}
                            />
                        )}
                        <CashSection
                            form={form}
                            amountLabel="Importe en Efectivo"
                            amountDisabled={lockAmount}
                            accountLabel="Cuenta de Destino"
                            referencePlaceholder="Ej: Aporte inicial"
                        />
                    </FormStack>
                </FadeIn>
            ) : (
                <FadeIn className="py-4">
                    <FormStack>
                        <AssetSection form={form} warehouseLabel="Almacén de Entrada">
                            <FormGrid.Item span={2}>
                                <LabeledSelect
                                    label="Unidad"
                                    value={assetData.uomId}
                                    onChange={setUom}
                                    disabled={productUoMs.length === 0}
                                    options={productUoMs.map(u => ({ label: u.name, value: u.id.toString() }))}
                                    placeholder="UoM"
                                />
                            </FormGrid.Item>
                            <FormGrid.Item span="full">
                                <LabeledInput
                                    label="Valor Unitario Acordado"
                                    type="number"
                                    value={assetData.unitCost}
                                    onChange={(e) => setAssetData(prev => ({ ...prev, unitCost: e.target.value }))}
                                    className="font-mono font-bold text-right border-warning/30 bg-warning/5"
                                />
                            </FormGrid.Item>
                        </AssetSection>
                        {assetTotalValue > 0 && (
                            <Banner
                                tone="success"
                                icon={ArrowDownCircle}
                                bleed="lg"
                                title="Valorización total del aporte"
                                value={<span className="text-sm font-black font-mono">{formatCurrency(assetTotalValue)}</span>}
                            />
                        )}
                    </FormStack>
                </FadeIn>
            )
        }
    ]

    return (
        <GenericWizard
            open={open}
            onOpenChange={onOpenChange}
            title={
                <div className="flex items-center gap-3">
                    <ArrowDownCircle className="h-5 w-5" />
                    <span>Asistente de Aporte de Capital</span>
                </div>
            }
            steps={steps}
            onComplete={handleComplete}
            isCompleting={form.isCompleting}
            isLoading={form.isLoading}
            completeButtonLabel="Registrar Aporte"
            completeButtonIcon={<ArrowDownCircle className="h-4 w-4" />}
            size="lg"
        />
    )
}
