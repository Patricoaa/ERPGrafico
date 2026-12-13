"use client"

import { FormField } from "@/components/ui/form"
import { FormGrid, FormStack, LabeledInput, LabeledSelect, PeriodValidationDateInput, LabeledSwitch, Section, fadeInClass } from "@/components/shared"
import { type UseFormReturn } from "react-hook-form"
import { type ProductFormValues } from "./schema"
import {CalendarClock, DollarSign, Calendar, Wallet} from "lucide-react"
import { AdvancedContactSelector } from "@/components/selectors/AdvancedContactSelector"
import { cn } from "@/lib/utils"

interface ProductSubscriptionTabProps {
    form: UseFormReturn<ProductFormValues>
    isEditing?: boolean
}

export function ProductSubscriptionTab({ form, isEditing }: ProductSubscriptionTabProps) {
    return (
        <div className={cn("space-y-10", fadeInClass({ duration: 500 }))}>
            <div className="grid grid-cols-4 gap-x-8 gap-y-10 items-start">
                {/* 1. Subscription Setup */}
                <div className="col-span-2">
                    <FormStack>
                        <Section.Header title="Configuración de Servicio" icon={CalendarClock} />
                        <FormGrid>
                            <FormGrid.Item span={2}>
                                <FormField
                                    control={form.control}
                                    name="subscription_supplier"
                                    render={({ field, fieldState }) => (
                                        <AdvancedContactSelector
                                            label="Proveedor"
                                            value={field.value || ""}
                                            onChange={field.onChange}
                                            contactType="SUPPLIER"
                                            placeholder="Buscar..."
                                            disabled={isEditing}
                                            error={fieldState.error?.message}
                                            className="h-full px-3 text-xs font-black uppercase"
                                        />
                                    )}
                                />
                            </FormGrid.Item>

                            <FormGrid.Item span={2}>
                                <FormField
                                    control={form.control}
                                    name="subscription_start_date"
                                    render={({ field }) => (
                                        <PeriodValidationDateInput
                                            date={field.value ? new Date(field.value + 'T12:00:00') : undefined}
                                            onDateChange={(date) => {
                                                if (!date) {
                                                    field.onChange(null)
                                                    return
                                                }
                                                field.onChange(date.toISOString().split('T')[0])
                                            }}
                                            label="Fecha Inicio"
                                            disabled={isEditing}
                                            validationType="tax"
                                        />
                                    )}
                                />
                            </FormGrid.Item>

                            <FormGrid.Item span="full">
                                <FormField
                                    control={form.control}
                                    name="recurrence_period"
                                    render={({ field, fieldState }) => (
                                        <LabeledSelect
                                            label="Frecuencia de Facturación"
                                            value={field.value}
                                            onChange={field.onChange}
                                            options={[
                                                { label: "Semanal", value: "WEEKLY" },
                                                { label: "Mensual", value: "MONTHLY" },
                                                { label: "Trimestral", value: "QUARTERLY" },
                                                { label: "Semestral", value: "SEMIANNUAL" },
                                                { label: "Anual", value: "ANNUAL" }
                                            ]}
                                            error={fieldState.error?.message}
                                        />
                                    )}
                                />
                            </FormGrid.Item>

                            <FormGrid.Item span={2}>
                                <FormField
                                    control={form.control}
                                    name="payment_day_type"
                                    render={({ field, fieldState }) => (
                                        <LabeledSelect
                                            label="Método de Ciclo"
                                            value={field.value}
                                            onChange={field.onChange}
                                            options={[
                                                { label: "Intervalo Días", value: "INTERVAL" },
                                                { label: "Día Fijo", value: "FIXED_DAY" }
                                            ]}
                                            error={fieldState.error?.message}
                                        />
                                    )}
                                />
                            </FormGrid.Item>

                            <FormGrid.Item span={2}>
                                {form.watch("payment_day_type") === "FIXED_DAY" && (
                                    <FormField
                                        control={form.control}
                                        name="payment_day"
                                        render={({ field, fieldState }) => (
                                            <LabeledInput
                                                label="Día del Mes"
                                                type="number"
                                                min={1}
                                                max={31}
                                                error={fieldState.error?.message}
                                                {...field}
                                                value={field.value ?? ""}
                                                className="font-mono font-black"
                                            />
                                        )}
                                    />
                                )}

                                {form.watch("payment_day_type") === "INTERVAL" && (
                                    <FormField
                                        control={form.control}
                                        name="payment_interval_days"
                                        render={({ field, fieldState }) => (
                                            <LabeledInput
                                                label="Cada N días"
                                                type="number"
                                                min={1}
                                                error={fieldState.error?.message}
                                                {...field}
                                                value={field.value ?? ""}
                                                className="font-mono font-black"
                                            />
                                        )}
                                    />
                                )}
                            </FormGrid.Item>
                        </FormGrid>
                    </FormStack>
                </div>

                {/* 2. Financials */}
                <div className="col-span-2">
                    <FormStack>
                        <Section.Header title="Condiciones y Cuentas" icon={Wallet} />
                        <FormGrid>
                            <FormGrid.Item span={2}>
                                <FormField
                                    control={form.control}
                                    name="default_invoice_type"
                                    render={({ field, fieldState }) => (
                                        <LabeledSelect
                                            label="Tipo Documento"
                                            value={field.value}
                                            onChange={field.onChange}
                                            options={[
                                                { label: "Factura (A)", value: "FACTURA" },
                                                { label: "Boleta (B)", value: "BOLETA" }
                                            ]}
                                            error={fieldState.error?.message}
                                        />
                                    )}
                                />
                            </FormGrid.Item>

                            <FormGrid.Item span={2}>
                                <FormField
                                    control={form.control}
                                    name="subscription_amount"
                                    render={({ field, fieldState }) => (
                                        <LabeledInput
                                            label="Monto neto (sin IVA)"
                                            type="number"
                                            min={0}
                                            error={fieldState.error?.message}
                                            {...field}
                                            value={field.value ?? ""}
                                            className="font-mono h-6"
                                            icon={<DollarSign className="h-3 w-3 opacity-40" />}
                                        />
                                    )}
                                />
                            </FormGrid.Item>

                            <FormGrid.Item span="full">
                                <FormField
                                    control={form.control}
                                    name="is_variable_amount"
                                    render={({ field }) => (
                                        <LabeledSwitch
                                            label="Costo Variable"
                                            description="El monto se ajusta según consumo cada periodo."
                                            checked={field.value ?? false}
                                            onCheckedChange={field.onChange}
                                            color="info"
                                            icon={<Wallet className="h-4 w-4 transition-colors"/>}
                                            className="h-full"
                                        />
                                    )}
                                />
                            </FormGrid.Item>

                            {/* Validity Section integrated into Grid */}
                            <FormGrid.Item span="full">
                                <FormStack>
                                    <Section.Header title="Vigencia de Contrato" icon={Calendar} />
                                    <FormField
                                        control={form.control}
                                        name="is_indefinite"
                                        render={({ field }) => (
                                            <LabeledSwitch
                                                label="Contrato Indefinido"
                                                description="Renovación automática hasta cancelación manual."
                                                checked={field.value}
                                                onCheckedChange={field.onChange}
                                                color="info"
                                                className="h-full"
                                                icon={<Calendar className="h-4 w-4 transition-colors"/>}

                                            />
                                        )}
                                    />

                                    {!form.watch("is_indefinite") && (
                                        <div className={fadeInClass({ from: "top", duration: 300 })}>
                                            <FormField
                                                control={form.control}
                                                name="contract_end_date"
                                                render={({ field }) => (
                                                    <PeriodValidationDateInput
                                                        date={field.value ? new Date(field.value + 'T12:00:00') : undefined}
                                                        onDateChange={(date) => {
                                                            if (!date) {
                                                                field.onChange(null)
                                                                return
                                                            }
                                                            field.onChange(date.toISOString().split('T')[0])
                                                        }}
                                                        label="Fecha Término"
                                                        validationType="tax"
                                                    />
                                                )}
                                            />
                                        </div>
                                    )}
                                </FormStack>
                            </FormGrid.Item>
                        </FormGrid>
                    </FormStack>
                </div>
            </div>
        </div>
    )
}
