"use client"

import React, { useEffect, useId, useState } from "react"
import { frozenFieldsOf } from "@/lib/edit-policy"
import { Lock, ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { useForm, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Form, FormField } from "@/components/ui/form"
import { LabeledInput, LabeledSelect, MultiSelectTagInput, Section, FormGrid } from "@/components/shared"
import { EntityDrawer, useRecordActions } from "@/features/_shared"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { TreasuryAccountSelector } from "@/components/selectors/TreasuryAccountSelector"
import { usePaymentMethods } from "@/features/treasury/hooks/useMasterData"
import { usePaymentMethodRecordActions } from "../hooks/useMasterDataRecordActions"
import type { PaymentMethod, PaymentMethodCreatePayload, PaymentMethodUpdatePayload } from "@/features/treasury/types"
import { paymentMethodActions } from "./paymentMethodActions"

const paymentMethodSchema = z.object({
    name: z.string().min(1, "El nombre es requerido"),
    method_type: z.string().min(1, "El tipo es requerido"),
    treasury_account: z.string().min(1, "La cuenta es requerida"),
    settlement_account: z.string().nullable().optional(),
    requires_reference: z.boolean().default(false),
    allow_for_sales: z.boolean().default(true),
    allow_for_purchases: z.boolean().default(true),
})

type PaymentMethodFormValues = z.infer<typeof paymentMethodSchema>

const EMPTY: PaymentMethodFormValues = {
    name: "",
    method_type: "",
    treasury_account: "",
    settlement_account: null,
    requires_reference: false,
    allow_for_sales: true,
    allow_for_purchases: true,
}
const FIELDS = ["name", "method_type", "treasury_account", "settlement_account", "requires_reference", "allow_for_sales", "allow_for_purchases"]

const idOf = (value: unknown): string | null => {
    if (!value) return null
    return typeof value === "object" ? String((value as { id: number }).id) : String(value)
}

export interface PaymentMethodDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    /** Absent → create. */
    method: PaymentMethod | null
    /** The detail (with `edit_lock`) is still loading (ADR-0170): the form stays disabled. */
    recordPending?: boolean
    onSuccess: () => void
}

/** Ficha de un método de pago — arquetipo catálogo (ADR-0170). */
export function PaymentMethodDrawer({ open, onOpenChange, method, recordPending = false, onSuccess }: PaymentMethodDrawerProps) {
    const frozen = frozenFieldsOf(method)
    const { createMethod, updateMethod, isCreating, isUpdating } = usePaymentMethods()
    const isSaving = isCreating || isUpdating
    // Unique per instance: the page keeps a closed creation drawer mounted next to the record's one.
    const formId = useId()

    const [showAdvanced, setShowAdvanced] = useState(false)

    const form = useForm<PaymentMethodFormValues>({
        resolver: zodResolver(paymentMethodSchema) as unknown as Resolver<PaymentMethodFormValues>,
        defaultValues: EMPTY,
    })
    useInitializeDrawerForm({
        form,
        open,
        initialData: method,
        recordPending,
        defaultValues: () => EMPTY,
        mapData: (data) => ({
            name: data.name || "",
            method_type: data.method_type || "",
            treasury_account: idOf(data.treasury_account) ?? "",
            settlement_account: idOf(data.settlement_account),
            requires_reference: data.requires_reference || false,
            allow_for_sales: data.allow_for_sales ?? true,
            allow_for_purchases: data.allow_for_purchases ?? true,
        }),
    })

    useEffect(() => {
        if (open) setShowAdvanced(false)
    }, [open, method?.id])

    // Record actions: same definition, confirmation and permission as the row (ADR-0171).
    const recordActions = usePaymentMethodRecordActions()
    const { forDrawer } = useRecordActions(paymentMethodActions, recordActions.ctx, "treasury.paymentmethod")

    // Al crear, el uso (ventas/compras) se deriva del tipo; el usuario no está obligado
    // a configurarlo (queda en "Avanzado"). Débito/crédito empresa → solo compras;
    // terminal → solo ventas; resto → ambos.
    const watchedType = form.watch("method_type")
    useEffect(() => {
        if (method) return // editar: respetar lo guardado
        if (watchedType === "DEBIT_CARD" || watchedType === "CREDIT_CARD") {
            form.setValue("allow_for_sales", false)
            form.setValue("allow_for_purchases", true)
        } else if (watchedType === "CARD_TERMINAL") {
            form.setValue("allow_for_sales", true)
            form.setValue("allow_for_purchases", false)
        } else {
            form.setValue("allow_for_sales", true)
            form.setValue("allow_for_purchases", true)
        }
    }, [watchedType, method, form])

    const onSubmit = async (formData: PaymentMethodFormValues) => {
        // La liquidación aparte solo existe en CARD_TERMINAL (la fija el backend desde el proveedor).
        const data = { ...formData, settlement_account: null }
        try {
            if (method) {
                await updateMethod({ id: method.id, payload: data as unknown as PaymentMethodUpdatePayload })
            } else {
                await createMethod(data as unknown as PaymentMethodCreatePayload)
            }
            onSuccess()
        } catch {
            // Error handled by hook
        }
    }

    return (
        <>
            <EntityDrawer
                archetype="catalog"
                size="medium"
                label="treasury.paymentmethod"
                record={method}
                recordPending={recordPending}
                open={open}
                onOpenChange={onOpenChange}
                actions={recordPending ? [] : forDrawer(method)}
                form={{ id: formId, pending: isSaving, fields: FIELDS, submitLabel: method ? "Guardar Cambios" : "Crear Método" }}
            >
                {(ctx) => {
                    const locked = ctx.readOnly
                    return (
                        <Form {...form}>
                            <form id={formId} onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                            <FormGrid>
                            <FormGrid.Item span={1}><div className="col-span-4">
                                <FormField
                                    control={form.control}
                                    name="name"
                                    render={({ field, fieldState }) => (
                                        <LabeledInput
                                            label="Nombre"
                                            required
                                            error={fieldState.error?.message}
                                            placeholder="Ej: Visa Santander Debito"
                                            {...field}
                                        />
                                    )}
                                />
                            </div></FormGrid.Item>
                            <FormGrid.Item span={1}><div className="col-span-2">
                                <FormField
                                    control={form.control}
                                    name="method_type"
                                    render={({ field, fieldState }) => (
                                        <LabeledSelect
                                            label="Tipo"
                                            disabled={locked || frozen.has("method_type")}
                                            value={field.value}
                                            onChange={field.onChange}
                                            error={fieldState.error?.message}
                                            options={[
                                                { value: "CASH", label: "Efectivo Directo" },
                                                { value: "CARD_TERMINAL", label: "Tarjeta (terminal de cobro)" },
                                                { value: "TRANSFER", label: "Transferencia Bancaria" },
                                                { value: "DEBIT_CARD", label: "Tarjeta Débito Empresa" },
                                                { value: "CREDIT_CARD", label: "Tarjeta Crédito Empresa" },
                                                { value: "CHECK", label: "Cheque" },
                                            ]}
                                        />
                                    )}
                                />
                            </div></FormGrid.Item>
                            <FormGrid.Item span={1}><div className="col-span-2">
                                <FormField
                                    control={form.control}
                                    name="treasury_account"
                                    render={({ field, fieldState }) => (
                                        <TreasuryAccountSelector
                                            label="Cuenta de tesorería"
                                            disabled={locked || frozen.has("treasury_account")}
                                            value={field.value}
                                            onChange={field.onChange}
                                            error={fieldState.error?.message}
                                        />
                                    )}
                                />
                            </div></FormGrid.Item>
                            <FormGrid.Item span={1}>{watchedType === "CARD_TERMINAL" && (
                                <div className="col-span-2">
                                    <FormField
                                        control={form.control}
                                        name="settlement_account"
                                        render={({ field, fieldState }) => (
                                            <TreasuryAccountSelector
                                                label="Cuenta de liquidación (destino real)"
                                                value={field.value}
                                                onChange={field.onChange}
                                                error={fieldState.error?.message}
                                                disabled
                                            />
                                        )}
                                    />
                                    <p className="text-4xs text-muted-foreground italic mt-1">Gestionado automáticamente por el proveedor de terminal de cobro.</p>
                                </div>
                            )}</FormGrid.Item>

                            <FormGrid.Item span={1}><div className="col-span-4">
                                <Button
                                    variant="ghost"
                                    type="button"
                                    onClick={() => setShowAdvanced((v) => !v)}
                                    className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors h-auto w-auto p-0 border-none bg-transparent hover:bg-transparent shadow-none"
                                >
                                    <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", showAdvanced && "rotate-180")} />
                                    Avanzado · Permisos de uso
                                </Button>
                                {!showAdvanced && (
                                    <p className="text-2xs text-muted-foreground mt-1 ml-5">
                                        Por defecto se deriva del tipo. Ábrelo solo si necesitas restringir ventas/compras.
                                    </p>
                                )}
                                {showAdvanced && (
                                    <div className="pt-3">
                                        <Section.Header title="Permisos de Uso" icon={Lock} />
                                        <FormField
                                            control={form.control}
                                            name="allow_for_sales"
                                            render={() => (
                                                <div className="pt-2">
                                                    <MultiSelectTagInput
                                                        label="Habilitado para"
                                                        options={[
                                                            { label: "Ventas", value: "sales" },
                                                            { label: "Compras", value: "purchases" }
                                                        ]}
                                                        value={[
                                                            ...(form.watch("allow_for_sales") ? ["sales"] : []),
                                                            ...(form.watch("allow_for_purchases") ? ["purchases"] : [])
                                                        ]}
                                                        onChange={(vals) => {
                                                            form.setValue("allow_for_sales", vals.includes("sales"))
                                                            form.setValue("allow_for_purchases", vals.includes("purchases"))
                                                        }}
                                                        placeholder="Defina dónde se permite este método..."
                                                        disabled={locked}
                                                    />
                                                </div>
                                            )}
                                        />
                                    </div>
                                )}
                            </div></FormGrid.Item>
                            </FormGrid>
                            </form>
                        </Form>
                    )
                }}
            </EntityDrawer>
            {recordActions.dialogs}
        </>
    )
}

export default PaymentMethodDrawer
