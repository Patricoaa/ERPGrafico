"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { FileText } from "lucide-react"
import { toast } from "sonner"
import {
    FormGrid,
    FormStack,
    LabeledInput,
    LabeledSelect,
    LabeledSwitch,
    PeriodValidationDateInput,
    Section,
} from "@/components/shared"
import { AdvancedContactSelector } from "@/components/selectors/AdvancedContactSelector"
import { ProductSelector } from "@/components/selectors/ProductSelector"
import { Form, FormField } from "@/components/ui/form"
import { EntityDrawer, relationsTab } from "@/features/_shared"
import { DocumentRelationsTab, relationsTotal, useDocumentRelations } from "@/features/documents"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { showApiError } from "@/lib/errors"
import { useSubscriptionMutations, type Subscription } from "../hooks/useSubscriptions"
import { RECURRENCE_OPTIONS, subscriptionSchema, type SubscriptionFormValues } from "./subscriptionDrawerSchema"
import { toDateOnlyISO } from "@/lib/utils"

const FORM_ID = "subscription-form"
const FIELDS = [
    "product", "supplier", "start_date", "end_date", "amount", "is_variable_amount", "recurrence_period",
    "payment_day_type", "payment_day", "payment_interval_days", "renewal_notice_days", "default_invoice_type", "notes",
]

const EMPTY: SubscriptionFormValues = {
    product: "",
    supplier: "",
    start_date: "",
    end_date: null,
    amount: 0,
    is_variable_amount: false,
    recurrence_period: "MONTHLY",
    payment_day_type: null,
    payment_day: null,
    payment_interval_days: null,
    renewal_notice_days: 30,
    default_invoice_type: "FACTURA",
    notes: "",
}

const toFormValues = (s: Subscription): SubscriptionFormValues => ({
    product: String(s.product),
    supplier: String(s.supplier),
    start_date: s.start_date,
    end_date: s.end_date,
    amount: Number(s.amount),
    is_variable_amount: s.is_variable_amount,
    recurrence_period: subscriptionSchema.shape.recurrence_period.safeParse(s.recurrence_period).data ?? "MONTHLY",
    payment_day_type: s.payment_day_type,
    payment_day: s.payment_day,
    payment_interval_days: s.payment_interval_days,
    renewal_notice_days: s.renewal_notice_days,
    default_invoice_type: s.default_invoice_type,
    notes: s.notes ?? "",
})

const isoDate = (d: Date | undefined) => (d ? toDateOnlyISO(d) : null)
const asDate = (v: string | null) => (v ? new Date(v + "T12:00:00") : undefined)
const intOrNull = (v: string) => (v === "" ? null : Number.parseInt(v, 10))

export interface SubscriptionDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    subscription: Subscription | null
    /** Servicio ya elegido (al crear desde la ficha del producto). */
    productId?: number
    /** The detail is still loading (ADR-0170): the form stays disabled. */
    recordPending?: boolean
    onSaved?: (subscription: Subscription) => void
}

/** Contrato recurrente con un proveedor (ADR-0215): el servicio, el monto neto y el calendario. */
export function SubscriptionDrawer({ open, onOpenChange, subscription, productId, recordPending = false, onSaved }: SubscriptionDrawerProps) {
    const { saveSubscription, isSaving } = useSubscriptionMutations()
    const { data: relations } = useDocumentRelations("inventory.subscription", subscription?.id ?? null, { window: "recent" })
    const editing = subscription !== null
    const ended = subscription?.status === "CANCELLED" || subscription?.status === "EXPIRED"

    const form = useForm<SubscriptionFormValues>({ resolver: zodResolver(subscriptionSchema), defaultValues: EMPTY })
    useInitializeDrawerForm({
        form,
        open,
        initialData: subscription,
        recordPending,
        mapData: toFormValues,
        defaultValues: () => ({ ...EMPTY, product: productId ? String(productId) : "" }),
    })
    const dayType = form.watch("payment_day_type")

    const onSubmit = async (values: SubscriptionFormValues) => {
        try {
            const saved = await saveSubscription({
                id: subscription?.id ?? null,
                payload: {
                    ...values,
                    product: Number(values.product),
                    supplier: Number(values.supplier),
                    payment_day: values.payment_day_type === "FIXED_DAY" ? values.payment_day : null,
                    payment_interval_days: values.payment_day_type === "INTERVAL" ? values.payment_interval_days : null,
                },
            })
            toast.success(editing ? "Suscripción actualizada" : "Suscripción creada")
            onOpenChange(false)
            onSaved?.(saved)
        } catch (e: unknown) {
            showApiError(e, "Error al guardar la suscripción")
        }
    }

    const formNode = (
        <Form {...form}>
            <form id={FORM_ID} onSubmit={form.handleSubmit(onSubmit)}>
                <FormStack level="sections">
                    <FormStack>
                        <Section.Header title="Qué y con quién" />
                        <FormGrid>
                            <FormGrid.Item span="full">
                                <FormField control={form.control} name="product" render={({ field, fieldState }) => (
                                    <ProductSelector
                                        label="Servicio"
                                        required
                                        value={field.value}
                                        onChange={(v) => field.onChange(v ?? "")}
                                        productTypes={["SERVICE"]}
                                        canBePurchased
                                        context="purchase"
                                        disabled={editing || !!productId}
                                        error={fieldState.error?.message}
                                    />
                                )} />
                            </FormGrid.Item>
                            <FormGrid.Item span="full">
                                <FormField control={form.control} name="supplier" render={({ field, fieldState }) => (
                                    <AdvancedContactSelector
                                        label="Proveedor"
                                        required
                                        value={field.value}
                                        onChange={(v) => field.onChange(v ?? "")}
                                        contactType="SUPPLIER"
                                        error={fieldState.error?.message}
                                    />
                                )} />
                            </FormGrid.Item>
                        </FormGrid>
                    </FormStack>

                    <FormStack>
                        <Section.Header title="Monto" />
                        <FormGrid>
                            <FormGrid.Item span={2}>
                                <FormField control={form.control} name="amount" render={({ field, fieldState }) => (
                                    <LabeledInput
                                        label="Monto neto por período (sin IVA)"
                                        type="number"
                                        min={0}
                                        hint="La OC de cada período le suma el IVA de la línea."
                                        error={fieldState.error?.message}
                                        name={field.name}
                                        ref={field.ref}
                                        onBlur={field.onBlur}
                                        value={field.value}
                                        onChange={(e) => field.onChange(e.target.value === "" ? 0 : Number(e.target.value))}
                                    />
                                )} />
                            </FormGrid.Item>
                            <FormGrid.Item span={2}>
                                <FormField control={form.control} name="default_invoice_type" render={({ field, fieldState }) => (
                                    <LabeledSelect
                                        label="Documento esperado"
                                        value={field.value ?? ""}
                                        onChange={(v) => field.onChange(v === "FACTURA" || v === "BOLETA" ? v : null)}
                                        options={[{ label: "Factura", value: "FACTURA" }, { label: "Boleta", value: "BOLETA" }]}
                                        error={fieldState.error?.message}
                                    />
                                )} />
                            </FormGrid.Item>
                            <FormGrid.Item span="full">
                                <FormField control={form.control} name="is_variable_amount" render={({ field }) => (
                                    <LabeledSwitch
                                        label="Monto variable"
                                        description="Cambia cada período (luz, agua): la OC queda en borrador para completar con la factura."
                                        checked={field.value}
                                        onCheckedChange={field.onChange}
                                    />
                                )} />
                            </FormGrid.Item>
                        </FormGrid>
                    </FormStack>

                    <FormStack>
                        <Section.Header title="Calendario" />
                        <FormGrid>
                            <FormGrid.Item span={2}>
                                <FormField control={form.control} name="start_date" render={({ field, fieldState }) => (
                                    <PeriodValidationDateInput
                                        label="Inicio"
                                        required
                                        date={asDate(field.value)}
                                        onDateChange={(d) => field.onChange(isoDate(d) ?? "")}
                                        disabled={editing}
                                        error={fieldState.error?.message}
                                        validationType="tax"
                                    />
                                )} />
                            </FormGrid.Item>
                            <FormGrid.Item span={2}>
                                <FormField control={form.control} name="end_date" render={({ field, fieldState }) => (
                                    <PeriodValidationDateInput
                                        label="Término (vacío: indefinido)"
                                        date={asDate(field.value)}
                                        onDateChange={(d) => field.onChange(isoDate(d))}
                                        error={fieldState.error?.message}
                                        validationType="tax"
                                    />
                                )} />
                            </FormGrid.Item>
                            <FormGrid.Item span={2}>
                                <FormField control={form.control} name="recurrence_period" render={({ field, fieldState }) => (
                                    <LabeledSelect
                                        label="Frecuencia"
                                        required
                                        value={field.value}
                                        onChange={field.onChange}
                                        options={[...RECURRENCE_OPTIONS]}
                                        error={fieldState.error?.message}
                                    />
                                )} />
                            </FormGrid.Item>
                            <FormGrid.Item span={2}>
                                <FormField control={form.control} name="payment_day_type" render={({ field, fieldState }) => (
                                    <LabeledSelect
                                        label="Fecha de cada OC"
                                        value={field.value ?? "START"}
                                        onChange={(v) => field.onChange(v === "INTERVAL" || v === "FIXED_DAY" ? v : null)}
                                        options={[
                                            { label: "Según el inicio", value: "START" },
                                            { label: "Día fijo del mes", value: "FIXED_DAY" },
                                            { label: "Cada N días", value: "INTERVAL" },
                                        ]}
                                        error={fieldState.error?.message}
                                    />
                                )} />
                            </FormGrid.Item>
                            {dayType === "FIXED_DAY" && (
                                <FormGrid.Item span={2}>
                                    <FormField control={form.control} name="payment_day" render={({ field, fieldState }) => (
                                        <LabeledInput
                                            label="Día del mes"
                                            type="number"
                                            min={1}
                                            max={31}
                                            error={fieldState.error?.message}
                                            value={field.value ?? ""}
                                            onChange={(e) => field.onChange(intOrNull(e.target.value))}
                                        />
                                    )} />
                                </FormGrid.Item>
                            )}
                            {dayType === "INTERVAL" && (
                                <FormGrid.Item span={2}>
                                    <FormField control={form.control} name="payment_interval_days" render={({ field, fieldState }) => (
                                        <LabeledInput
                                            label="Cada cuántos días"
                                            type="number"
                                            min={1}
                                            error={fieldState.error?.message}
                                            value={field.value ?? ""}
                                            onChange={(e) => field.onChange(intOrNull(e.target.value))}
                                        />
                                    )} />
                                </FormGrid.Item>
                            )}
                            <FormGrid.Item span={2}>
                                <FormField control={form.control} name="renewal_notice_days" render={({ field, fieldState }) => (
                                    <LabeledInput
                                        label="Avisar del término (días antes)"
                                        type="number"
                                        min={0}
                                        error={fieldState.error?.message}
                                        value={field.value}
                                        onChange={(e) => field.onChange(intOrNull(e.target.value) ?? 0)}
                                    />
                                )} />
                            </FormGrid.Item>
                        </FormGrid>
                    </FormStack>

                    <FormField control={form.control} name="notes" render={({ field, fieldState }) => (
                        <LabeledInput label="Notas" error={fieldState.error?.message} {...field} />
                    )} />
                </FormStack>
            </form>
        </Form>
    )

    return (
        <EntityDrawer
            archetype="master"
            size="medium"
            label="inventory.subscription"
            record={subscription}
            recordPending={recordPending}
            open={open}
            onOpenChange={onOpenChange}
            // Cancelado o vencido: solo lectura (el servicio tampoco lo deja editar).
            form={{ id: FORM_ID, pending: isSaving, fields: FIELDS, lockFields: ended, disabled: ended }}
        >
            {subscription ? (
                <EntityDrawer.Tabs
                    tabs={[
                        // forceMount: the footer submits the form from any tab.
                        { value: "details", label: "Suscripción", icon: FileText, form: true, forceMount: true, content: formNode },
                        {
                            ...relationsTab("inventory.subscription", subscription.id),
                            badge: relationsTotal(relations),
                            content: <DocumentRelationsTab label="inventory.subscription" id={subscription.id} sectionActions={{}} rowActions={() => []} />,
                        },
                    ]}
                />
            ) : formNode}
        </EntityDrawer>
    )
}
