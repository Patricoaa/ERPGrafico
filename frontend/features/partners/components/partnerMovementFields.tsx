"use client"

import type { ReactNode } from "react"
import { Banknote, Package, Users, Wallet } from "lucide-react"
import { ProductSelector } from "@/components/selectors/ProductSelector"
import {
    ChoiceCard, ChoiceGroup, FadeIn, FormGrid, FormStack, LabeledContainer, LabeledInput, LabeledSelect, PeriodValidationDateInput,
} from "@/components/shared"
import { cn, toDateOnlyISO } from "@/lib/utils"
import type { PartnerMovementForm } from "../hooks/usePartnerMovementForm"

interface FieldsProps {
    form: PartnerMovementForm
}

/** Elección del socio; `children` es el resumen del socio elegido. */
export function PartnerChoice({ form, label, disabled, children }: FieldsProps & { label: string; disabled: boolean; children: ReactNode }) {
    return (
        <div className="py-4">
            <FormStack>
                <LabeledSelect
                    label={<div className="flex items-center"><Users className="h-3.5 w-3.5 mr-1 opacity-50" /> {label}</div>}
                    value={form.partnerId}
                    onChange={form.setPartnerId}
                    disabled={disabled}
                    placeholder="Seleccione un socio"
                    options={form.partners.map(p => ({
                        value: p.id.toString(),
                        label: (
                            <span>
                                {p.name}
                                {p.tax_id && <span className="text-muted-foreground ml-2 font-mono text-3xs">{p.tax_id}</span>}
                            </span>
                        ),
                    }))}
                />
                {children}
            </FormStack>
        </div>
    )
}

/** Recuadro con el estado del socio elegido y dos cifras. */
export function PartnerStatusSummary({ title, chip, figures, className }: {
    title: string
    chip: ReactNode
    figures: { label: string; value: ReactNode }[]
    className: string
}) {
    return (
        <FadeIn className={cn("p-3 border-2 border-dashed rounded-md space-y-2", className)}>
            <div className="flex justify-between items-center text-3xs text-muted-foreground uppercase font-bold">
                <span>{title}</span>
                {chip}
            </div>
            <div className="grid grid-cols-2 gap-4 pt-1">
                {figures.map(({ label, value }) => (
                    <div key={label} className="space-y-0.5">
                        <p className="text-4xs text-muted-foreground font-medium uppercase">{label}</p>
                        <p className="text-sm font-black font-mono">{value}</p>
                    </div>
                ))}
            </div>
        </FadeIn>
    )
}

export function MovementMethodChoice({ form, cashDescription, assetsDescription }: FieldsProps & { cashDescription: string; assetsDescription: string }) {
    return (
        <ChoiceGroup label="Tipo de Recurso" columns="grid-cols-2" activation="select">
            <ChoiceCard
                variant="light"
                selected={form.method === "CASH"}
                onSelect={() => form.setMethod("CASH")}
                title="Efectivo"
                description={cashDescription}
                icon={Wallet}
            />
            <ChoiceCard
                variant="light"
                selected={form.method === "ASSETS"}
                onSelect={() => form.setMethod("ASSETS")}
                title="Bienes / Stock"
                description={assetsDescription}
                icon={Package}
            />
        </ChoiceGroup>
    )
}

interface CashSectionProps extends FieldsProps {
    amountLabel: string
    amountClassName?: string
    amountDisabled?: boolean
    accountLabel: string
    referencePlaceholder: string
}

export function CashSection({ form, amountLabel, amountClassName, amountDisabled, accountLabel, referencePlaceholder }: CashSectionProps) {
    const { cashData, updateCash } = form
    return (
        <FormGrid>
            <FormGrid.Item span={2}>
                <LabeledInput
                    label={amountLabel}
                    type="number"
                    value={cashData.amount}
                    onChange={(e) => updateCash({ amount: e.target.value })}
                    disabled={amountDisabled}
                    className={cn("font-mono text-lg font-black", amountClassName)}
                    placeholder="0"
                    icon={<Banknote className="h-4 w-4 opacity-50" />}
                />
            </FormGrid.Item>
            <FormGrid.Item span={2}>
                <LabeledSelect
                    label={accountLabel}
                    value={cashData.treasuryAccountId}
                    onChange={(treasuryAccountId) => updateCash({ treasuryAccountId })}
                    options={form.treasuryAccounts.map(a => ({ label: a.name, value: a.id.toString() }))}
                    placeholder="Seleccione cuenta"
                />
            </FormGrid.Item>
            <FormGrid.Item span={2}>
                <PeriodValidationDateInput
                    label="Fecha"
                    date={cashData.date ? new Date(cashData.date + "T12:00:00") : undefined}
                    onDateChange={(d) => updateCash({ date: d ? toDateOnlyISO(d) : "" })}
                    validationType="accounting"
                />
            </FormGrid.Item>
            <FormGrid.Item span={2}>
                <LabeledInput
                    label="Referencia (Opcional)"
                    value={cashData.description}
                    onChange={(e) => updateCash({ description: e.target.value })}
                    placeholder={referencePlaceholder}
                />
            </FormGrid.Item>
        </FormGrid>
    )
}

/** Bodega, producto y cantidad; `children` son los campos propios de cada asistente. */
export function AssetSection({ form, warehouseLabel, quantityClassName, children }: FieldsProps & {
    warehouseLabel: string
    quantityClassName?: string
    children: ReactNode
}) {
    const { assetData, setAssetData } = form.assets
    return (
        <>
            <FormGrid>
                <FormGrid.Item span={2}>
                    <LabeledSelect
                        label={warehouseLabel}
                        value={assetData.warehouseId}
                        onChange={(v) => setAssetData(prev => ({ ...prev, warehouseId: v }))}
                        options={form.warehouses.map(w => ({ label: w.name, value: w.id.toString() }))}
                        placeholder="Almacén"
                    />
                </FormGrid.Item>
                <FormGrid.Item span={2}>
                    <LabeledContainer label="Producto / Recurso">
                        <ProductSelector
                            value={assetData.productId}
                            onChange={(val) => setAssetData(prev => ({ ...prev, productId: val || "" }))}
                            productTypes={["STORABLE"]}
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
                        className={cn("font-mono font-bold text-right", quantityClassName)}
                        placeholder="0.00"
                    />
                </FormGrid.Item>
                {children}
            </FormGrid>
        </>
    )
}
