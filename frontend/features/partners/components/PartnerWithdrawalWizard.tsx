"use client"

import { ArrowUpCircle } from "lucide-react"
import { Banner, Chip, DataCell, FadeIn, FormGrid, FormStack, GenericWizard, LabeledInput, type WizardStep } from "@/components/shared"
import { formatCurrency } from "@/lib/money"
import { usePartnerMovementForm, usePartnerMutations } from "../hooks"
import { AssetSection, CashSection, MovementMethodChoice, PartnerChoice, PartnerStatusSummary } from "./partnerMovementFields"

interface PartnerWithdrawalWizardProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess?: () => void
    initialPartnerId?: string
}

export function PartnerWithdrawalWizard({
    open,
    onOpenChange,
    onSuccess,
    initialPartnerId
}: PartnerWithdrawalWizardProps) {
    const { createTransaction, recordGoodsMovement } = usePartnerMutations()
    const form = usePartnerMovementForm({ open, onOpenChange, onSuccess, initialPartnerId })
    const { selectedPartner, method, cashData } = form
    const { assetData, productDetails } = form.assets

    const handleComplete = () => {
        const contactId = parseInt(form.partnerId)
        return form.submit(
            () => method === "CASH"
                ? createTransaction.mutateAsync({
                    contactId,
                    data: {
                        transaction_type: "PROV_WITHDRAWAL",
                        amount: parseFloat(cashData.amount),
                        date: cashData.date,
                        treasury_account_id: parseInt(cashData.treasuryAccountId),
                        description: cashData.description || "Retiro Provisorio de Utilidades",
                    },
                })
                : recordGoodsMovement.mutateAsync({
                    contactId,
                    data: {
                        direction: "WITHDRAWAL",
                        product_id: Number(assetData.productId),
                        warehouse_id: Number(assetData.warehouseId),
                        quantity: Number(assetData.quantity),
                        uom_id: assetData.uomId ? Number(assetData.uomId) : undefined,
                        description: assetData.description,
                    },
                }),
            { success: "Retiro registrado exitosamente", error: "Error al registrar retiro" },
        )
    }

    const steps: WizardStep[] = [
        {
            id: "partner",
            title: "Selección de Socio",
            description: "Identifique quién realiza el retiro",
            isValid: !!form.partnerId,
            component: (
                <PartnerChoice form={form} label="Socio Solicitante" disabled={!!initialPartnerId}>
                    {selectedPartner && (
                        <PartnerStatusSummary
                            className="bg-destructive/5 border-destructive/20"
                            title="Pasivo con el Socio"
                            chip={<Chip size="xs" intent="destructive">Deuda del Socio</Chip>}
                            figures={[
                                { label: "Retiros Acumulados", value: <DataCell.CurrencyFlow value={selectedPartner.partner_provisional_withdrawals_balance} direction="outflow" showIcon={false} /> },
                                { label: "Utilidades x Distribuir", value: <DataCell.CurrencyFlow value={selectedPartner.partner_earnings_balance} direction="inflow" showIcon={false} /> },
                            ]}
                        />
                    )}
                </PartnerChoice>
            )
        },
        {
            id: "method",
            title: "Tipo de Recurso",
            description: "¿Qué se está retirando?",
            isValid: !!method,
            component: (
                <MovementMethodChoice
                    form={form}
                    cashDescription="Egreso de caja o transferencia bancaria."
                    assetsDescription="Retiro de mercaderías o productos del inventario."
                />
            )
        },
        {
            id: "details",
            title: "Detalles del Retiro",
            description: "Complete la información de registro",
            isValid: method === "CASH"
                ? (!!cashData.amount && !!cashData.treasuryAccountId)
                : (!!assetData.productId && !!assetData.warehouseId && !!assetData.quantity),
            component: method === "CASH" ? (
                <FadeIn className="py-4">
                    <CashSection
                        form={form}
                        amountLabel="Importe a Retirar"
                        amountClassName="text-destructive"
                        accountLabel="Cuenta de Origen"
                        referencePlaceholder="Ej: Adelanto utilidades Octubre"
                    />
                </FadeIn>
            ) : (
                <FadeIn className="py-4">
                    <FormStack>
                        <AssetSection form={form} warehouseLabel="Almacén de Salida" quantityClassName="text-destructive">
                            <FormGrid.Item span={2}>
                                <div className="space-y-1.5 font-mono">
                                    <span className="text-3xs font-bold uppercase tracking-wider text-muted-foreground">Stock Actual</span>
                                    <div className="h-10 px-3 flex items-center bg-muted/50 rounded-md border border-border/50 text-sm font-medium">
                                        {productDetails?.qty_on_hand ?? '0'} {productDetails?.uom_name ?? ''}
                                    </div>
                                </div>
                            </FormGrid.Item>
                            <FormGrid.Item span="full">
                                <LabeledInput
                                    label="Costo Unitario del Producto"
                                    type="text"
                                    readOnly
                                    value={formatCurrency(productDetails?.cost_price || 0)}
                                    className="font-mono font-bold text-right opacity-60 bg-muted/50"
                                />
                            </FormGrid.Item>
                        </AssetSection>
                        <Banner tone="destructive" bleed="lg" title="Atención: esta operación disminuye el stock disponible" />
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
                    <ArrowUpCircle className="h-5 w-5" />
                    <span>Asistente de Retiro de Capital / Utilidades</span>
                </div>
            }
            steps={steps}
            onComplete={handleComplete}
            isCompleting={form.isCompleting}
            isLoading={form.isLoading}
            completeButtonLabel="Confirmar Retiro"
            completeButtonIcon={<ArrowUpCircle className="h-4 w-4" />}
            size="lg"
        />
    )
}
