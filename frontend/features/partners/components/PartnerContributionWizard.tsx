"use client"
import { formatCurrency } from "@/lib/money"

import React, { useState, useMemo } from "react"
import {
    Wallet,
    Package,
    Users,
    ArrowDownCircle,
    Banknote,
    Lock
} from "lucide-react"
import { Banner, FormGrid, FormStack, LabeledInput, LabeledSelect, LabeledContainer, PeriodValidationDateInput, Chip, ChoiceCard, ChoiceGroup, GenericWizard, FadeIn, type WizardStep } from "@/components/shared"
import { usePartners, netEquityPercentages } from "@/features/contacts"
import { type TreasuryAccount } from "@/features/treasury"
import { useTreasuryAccounts } from "@/features/settings"
import { usePartnerMutations, usePartnerWarehouses, usePartnerInventoryAdjustment, usePartnerAssetEntry, useOnOpen } from "../hooks"
import { ProductSelector } from "@/components/selectors/ProductSelector"
import { toast } from "sonner"
import { showApiError } from "@/lib/errors"

interface PartnerContributionWizardProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess?: () => void
    initialPartnerId?: string
    initialAmount?: string
    lockAmount?: boolean
}

type ContributionMethod = "CASH" | "ASSETS"

export function PartnerContributionWizard({
    open,
    onOpenChange,
    onSuccess,
    initialPartnerId,
    initialAmount,
    lockAmount = false
}: PartnerContributionWizardProps) {
    const [isCompleting, setIsCompleting] = useState(false)

    // Data lists (cacheadas por TanStack Query)
    const { partners, isLoading: partnersLoading } = usePartners()
    const { data: warehouses = [], isLoading: warehousesLoading } = usePartnerWarehouses(open)
    const { data: accountsData, isLoading: accountsLoading } = useTreasuryAccounts(open)
    const treasuryAccounts = (accountsData ?? []) as unknown as TreasuryAccount[]
    const loading = open && (partnersLoading || warehousesLoading || accountsLoading)
    const { createTransaction } = usePartnerMutations()
    const inventoryAdjustment = usePartnerInventoryAdjustment()

    // Form State
    const [partnerId, setPartnerId] = useState(initialPartnerId || "")
    const [method, setMethod] = useState<ContributionMethod>("CASH")

    // Cash specific
    const [cashData, setCashData] = useState({
        amount: "",
        treasuryAccountId: "",
        date: new Date().toISOString().split('T')[0],
        description: ""
    })

    // Assets specific (borrador, producto y UoM base)
    const { assetData, setAssetData, productUoMs, reset: resetAssets } = usePartnerAssetEntry()

    const resetForm = () => {
        setPartnerId(initialPartnerId || "")
        setMethod("CASH")
        setCashData({
            amount: initialAmount || "",
            treasuryAccountId: "",
            date: new Date().toISOString().split('T')[0],
            description: initialAmount ? "Pago de capital pendiente" : ""
        })
        resetAssets()
    }

    useOnOpen(open, () => {
        if (initialAmount) {
            setCashData(prev => ({ ...prev, amount: initialAmount, description: "Pago de capital pendiente" }))
        }
        if (initialPartnerId) setPartnerId(initialPartnerId)
    }, resetForm)

    // Helpers
    const selectedPartner = partners.find(p => p.id.toString() === partnerId)
    const equityPctById = useMemo(() => netEquityPercentages(partners), [partners])
    const assetTotalValue = (Number(assetData.quantity) || 0) * (Number(assetData.unitCost) || 0)

    const handleComplete = async () => {
        setIsCompleting(true)
        try {
            if (method === "CASH") {
                const amountToSubmit = lockAmount && initialAmount
                    ? parseFloat(initialAmount)
                    : parseFloat(cashData.amount)

                if (!amountToSubmit || amountToSubmit <= 0) {
                    toast.error("El importe del pago debe ser mayor a cero.")
                    setIsCompleting(false)
                    return
                }

                await createTransaction.mutateAsync({
                    contactId: parseInt(partnerId),
                    data: {
                        transaction_type: 'CAPITAL_CASH',
                        amount: amountToSubmit,
                        date: cashData.date,
                        treasury_account_id: parseInt(cashData.treasuryAccountId),
                        description: cashData.description
                    }
                })
            } else {
                await inventoryAdjustment.mutateAsync({
                    product_id: assetData.productId,
                    warehouse_id: assetData.warehouseId,
                    quantity: Number(assetData.quantity),
                    uom_id: assetData.uomId || undefined,
                    unit_cost: Number(assetData.unitCost),
                    adjustment_reason: 'PARTNER_CONTRIBUTION',
                    description: assetData.description || 'Aporte de capital en bienes',
                    partner_contact_id: partnerId
                })
            }

            toast.success("Aporte registrado exitosamente")
            onSuccess?.()
            onOpenChange(false)
        } catch (error) {
            showApiError(error, "Error al registrar aporte")
        } finally {
            setIsCompleting(false)
        }
    }

    const steps: WizardStep[] = [
        {
            id: "partner",
            title: "Selección de Socio",
            description: "Identifique quién realiza el aporte",
            isValid: !!partnerId,
            component: (
                <div className="py-4">
                    <FormStack>
                        <LabeledSelect
                            label={<div className="flex items-center"><Users className="h-3.5 w-3.5 mr-1 opacity-50" /> Socio Aportante</div>}
                            value={partnerId}
                            onChange={setPartnerId}
                            disabled={!!initialPartnerId}
                            placeholder="Seleccione un socio"
                            options={partners.map(p => ({
                                value: p.id.toString(),
                                label: (
                                    <span>
                                        {p.name}
                                        {p.tax_id && <span className="text-muted-foreground ml-2 font-mono text-3xs">{p.tax_id}</span>}
                                    </span>
                                ),
                            }))}
                        />
                        {selectedPartner && (
                            <FadeIn className="p-3 bg-muted/30 border-2 border-dashed rounded-md space-y-2">
                                <div className="flex justify-between items-center text-3xs text-muted-foreground uppercase font-bold">
                                    <span>Estado Societario</span>
                                    <Chip size="xs" intent="primary">Activo</Chip>
                                </div>
                                <div className="grid grid-cols-2 gap-4 pt-1">
                                    <div className="space-y-0.5">
                                        <p className="text-4xs text-muted-foreground font-medium uppercase">Capital Pendiente</p>
                                        <p className="text-sm font-black text-warning-text font-mono">{formatCurrency(selectedPartner.partner_pending_capital)}</p>
                                    </div>
                                    <div className="space-y-0.5">
                                        <p className="text-4xs text-muted-foreground font-medium uppercase">Participación</p>
                                        <p className="text-sm font-black text-primary font-mono">{equityPctById[selectedPartner.id] ?? "0"}%</p>
                                    </div>
                                </div>
                            </FadeIn>
                        )}
                    </FormStack>
                </div>
            )
        },
        {
            id: "method",
            title: "Tipo de Recurso",
            description: "¿Qué se está aportando?",
            isValid: !!method,
            component: (
                <ChoiceGroup
                    label="Tipo de Recurso"
                    columns="grid-cols-2"
                    activation="select"
                >
                    <ChoiceCard
                        variant="light"
                        selected={method === "CASH"}
                        onSelect={() => setMethod("CASH")}
                        title="Efectivo"
                        description="Caja, banco o transferencia bancaria electrónica."
                        icon={Wallet}
                    />
                    <ChoiceCard
                        variant="light"
                        selected={method === "ASSETS"}
                        onSelect={() => setMethod("ASSETS")}
                        title="Bienes / Stock"
                        description="Materias primas, insumos o productos para la venta."
                        icon={Package}
                    />
                </ChoiceGroup>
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
                        <FormGrid>
                            <FormGrid.Item span={2}>
                                <LabeledInput
                                    label="Importe en Efectivo"
                                    type="number"
                                    value={cashData.amount}
                                    onChange={(e) => setCashData(prev => ({ ...prev, amount: e.target.value }))}
                                    disabled={lockAmount}
                                    className="font-mono text-lg font-black"
                                    placeholder="0"
                                    icon={<Banknote className="h-4 w-4 opacity-50" />}
                                />
                            </FormGrid.Item>
                            <FormGrid.Item span={2}>
                                <LabeledSelect
                                    label="Cuenta de Destino"
                                    value={cashData.treasuryAccountId}
                                    onChange={(v) => setCashData(prev => ({ ...prev, treasuryAccountId: v }))}
                                    options={treasuryAccounts.map(a => ({ label: a.name, value: a.id.toString() }))}
                                    placeholder="Seleccione cuenta"
                                />
                            </FormGrid.Item>
                            <FormGrid.Item span={2}>
                                <PeriodValidationDateInput
                                    label="Fecha"
                                    date={cashData.date ? new Date(cashData.date + 'T12:00:00') : undefined}
                                    onDateChange={(d) => {
                                        if (!d) {
                                            setCashData(prev => ({ ...prev, date: "" }))
                                            return
                                        }
                                        setCashData(prev => ({ ...prev, date: d.toISOString().split('T')[0] }))
                                    }}
                                    validationType="accounting"
                                />
                            </FormGrid.Item>
                            <FormGrid.Item span={2}>
                                <LabeledInput
                                    label="Referencia (Opcional)"
                                    value={cashData.description}
                                    onChange={(e) => setCashData(prev => ({ ...prev, description: e.target.value }))}
                                    placeholder="Ej: Aporte inicial"
                                />
                            </FormGrid.Item>
                        </FormGrid>
                    </FormStack>
                </FadeIn>
            ) : (
                <FadeIn className="py-4">
                    <FormStack>
                        <FormGrid>
                            <FormGrid.Item span={2}>
                                <LabeledSelect
                                    label="Almacén de Entrada"
                                    value={assetData.warehouseId}
                                    onChange={(v) => setAssetData(prev => ({ ...prev, warehouseId: v }))}
                                    options={warehouses.map(w => ({ label: w.name, value: w.id.toString() }))}
                                    placeholder="Almacén"
                                />
                            </FormGrid.Item>
                            <FormGrid.Item span={2}>
                                <LabeledContainer label="Producto / Recurso">
                                    <ProductSelector
                                        value={assetData.productId}
                                        onChange={(val) => setAssetData(prev => ({ ...prev, productId: val || "" }))}
                                        productTypes={["STORABLE", "MANUFACTURABLE"]}
                                        customFilter={(p) =>
                                            !(p.product_type === 'MANUFACTURABLE' && (p.requires_advanced_manufacturing || p.mfg_auto_finalize))
                                        }
                                    />
                                </LabeledContainer>
                            </FormGrid.Item>
                        </FormGrid>

                        <FormGrid>
                            <FormGrid.Item span={2}>
                                <LabeledInput
                                    label="Cantidad"
                                    type="number"
                                    value={assetData.quantity}
                                    onChange={(e) => setAssetData(prev => ({ ...prev, quantity: e.target.value }))}
                                    className="font-mono font-bold text-right"
                                    placeholder="0.00"
                                />
                            </FormGrid.Item>
                            <FormGrid.Item span={2}>
                                <LabeledSelect
                                    label="Unidad"
                                    value={assetData.uomId}
                                    onChange={(v) => setAssetData(prev => ({ ...prev, uomId: v }))}
                                    disabled={productUoMs.length === 0}
                                    options={productUoMs.map(u => ({ label: u.name, value: u.id.toString() }))}
                                    placeholder="UoM"
                                />
                            </FormGrid.Item>
                            <FormGrid.Item span="full">
                                <LabeledInput
                                    label="Costo Unitario"
                                    type="number"
                                    value={assetData.unitCost}
                                    onChange={(e) => setAssetData(prev => ({ ...prev, unitCost: e.target.value }))}
                                    className="font-mono font-bold text-right border-warning/30 bg-warning/5"
                                />
                            </FormGrid.Item>
                        </FormGrid>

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
            isCompleting={isCompleting}
            isLoading={loading}
            completeButtonLabel="Registrar Aporte"
            completeButtonIcon={<ArrowDownCircle className="h-4 w-4" />}
            size="lg"
        />
    )
}
