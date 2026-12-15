"use client"

import { useMemo } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { parseISO } from "date-fns"
import { FileSpreadsheet } from "lucide-react"
import {
    BaseModal, CancelButton, DatePicker, DocumentAttachmentDropzone, FormFooter, FormGrid, FormStack, LabeledContainer,
    LabeledInput, LabeledSelect, MoneyDisplay, Section, SubmitButton,
} from "@/components/shared"
import { Form, FormField } from "@/components/ui/form"
import { getFieldErrorMessage } from "@/lib/errors"
import { toDateOnlyISO } from "@/lib/utils"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { useServerDate } from "@/hooks/useServerDate"
import { useTerminalProviders } from "../hooks/useTerminalProviders"
import { useTerminalSettlementInvoicePreview, useTerminalSettlementMutations } from "../hooks/useTerminalSettlements"
import {
    commissionInvoiceSchema, toCommissionInvoiceFormData, type CommissionInvoiceFormValues,
} from "./TerminalSettlementModals.schema"

interface CommissionInvoiceModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
}

const MONTHS = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
].map((label, i) => ({ value: String(i + 1), label }))

const FIELDS = ["provider", "year", "month", "number", "date", "total_net", "total_tax", "document_attachment"] as const

/** Mes anterior al de hoy: la factura de comisiones llega a comienzos del mes siguiente. */
function previousMonth(year: number | null, month: number | null) {
    if (!year || !month) return { year: "", month: "" }
    return month === 1 ? { year: String(year - 1), month: "12" } : { year: String(year), month: String(month - 1) }
}

/**
 * Factura mensual de comisiones (ADR-0224, fase 4). Toma los abonos confirmados y sin factura cuyo
 * depósito cae en el mes, y registra el DTE con su neto e IVA (el DTE manda). Cancela la cuenta puente
 * por lo que TUU descontó; si el DTE no calza, la diferencia queda como saldo con el proveedor.
 */
export function CommissionInvoiceModal({ open, onOpenChange }: CommissionInvoiceModalProps) {
    const { createInvoice, isCreatingInvoice } = useTerminalSettlementMutations()
    const { providers } = useTerminalProviders()
    const { year: serverYear, month: serverMonth, dateString } = useServerDate()
    const providerOptions = useMemo(() => providers.map((p) => ({ value: String(p.id), label: p.name })), [providers])
    const yearOptions = useMemo(() => {
        const current = serverYear ?? new Date().getFullYear()
        return [current, current - 1, current - 2].map((y) => ({ value: String(y), label: String(y) }))
    }, [serverYear])

    const defaults = useMemo<CommissionInvoiceFormValues>(
        () => ({
            provider: providers.length === 1 ? String(providers[0].id) : "",
            ...previousMonth(serverYear, serverMonth),
            number: "",
            date: dateString,
            total_net: "",
            total_tax: "",
            document_attachment: null,
        }),
        [providers, serverYear, serverMonth, dateString],
    )
    const form = useForm<CommissionInvoiceFormValues>({
        resolver: zodResolver(commissionInvoiceSchema),
        defaultValues: defaults,
    })
    useInitializeDrawerForm({ form, open, initialData: null, defaultValues: defaults })

    const [provider, year, month, net, tax] = useWatch({
        control: form.control,
        name: ["provider", "year", "month", "total_net", "total_tax"],
    })
    const period = provider && year && month ? { provider: Number(provider), year: Number(year), month: Number(month) } : null
    const { preview, isLoading } = useTerminalSettlementInvoicePreview(period)
    const providerName = providers.find((p) => String(p.id) === provider)?.name ?? "el proveedor"

    const dteTotal = (Number(net) || 0) + (Number(tax) || 0)
    const discounted = Number(preview?.commission ?? 0)
    const difference = dteTotal - discounted
    const hasSettlements = (preview?.count ?? 0) > 0

    const onSubmit = async (values: CommissionInvoiceFormValues) => {
        try {
            await createInvoice(toCommissionInvoiceFormData(values))
            onOpenChange(false)
        } catch (error: unknown) {
            for (const field of FIELDS) {
                const message = getFieldErrorMessage(error, field)
                if (message) form.setError(field, { message })
            }
        }
    }

    return (
        <BaseModal
            open={open}
            onOpenChange={onOpenChange}
            size="md"
            icon={FileSpreadsheet}
            title="Facturar comisiones del mes"
            description="Registre el DTE mensual del proveedor. Entran los abonos confirmados cuyo depósito cae en el mes."
            footer={
                <FormFooter
                    actions={
                        <>
                            <CancelButton onClick={() => onOpenChange(false)} />
                            <SubmitButton
                                type="submit"
                                form="commission-invoice-form"
                                loading={isCreatingInvoice}
                                disabled={isCreatingInvoice || !hasSettlements}
                            >
                                Registrar factura
                            </SubmitButton>
                        </>
                    }
                />
            }
        >
            <Form {...form}>
                <form id="commission-invoice-form" onSubmit={form.handleSubmit(onSubmit)}>
                    <FormStack level="sections">
                        <FormGrid>
                            <FormGrid.Item span={2}>
                                <FormField
                                    control={form.control}
                                    name="provider"
                                    render={({ field, fieldState }) => (
                                        <LabeledSelect
                                            label="Proveedor"
                                            required
                                            value={field.value}
                                            onChange={field.onChange}
                                            options={providerOptions}
                                            error={fieldState.error?.message}
                                        />
                                    )}
                                />
                            </FormGrid.Item>
                            <FormGrid.Item span={1}>
                                <FormField
                                    control={form.control}
                                    name="month"
                                    render={({ field, fieldState }) => (
                                        <LabeledSelect label="Mes" required value={field.value} onChange={field.onChange} options={MONTHS} error={fieldState.error?.message} />
                                    )}
                                />
                            </FormGrid.Item>
                            <FormGrid.Item span={1}>
                                <FormField
                                    control={form.control}
                                    name="year"
                                    render={({ field, fieldState }) => (
                                        <LabeledSelect label="Año" required value={field.value} onChange={field.onChange} options={yearOptions} error={fieldState.error?.message} />
                                    )}
                                />
                            </FormGrid.Item>
                        </FormGrid>

                        <Section title="Abonos del mes">
                            <Section.Row
                                variant="stat"
                                title="Abonos sin facturar"
                                plain
                                value={isLoading ? "…" : String(preview?.count ?? 0)}
                            />
                            <Section.Row
                                variant="stat"
                                title="Comisión descontada (con IVA)"
                                strong
                                value={<MoneyDisplay amount={preview?.commission ?? 0} />}
                            />
                            <Section.Row
                                variant="stat"
                                title="Desglose estimado"
                                plain
                                value={
                                    <span className="inline-flex gap-1">
                                        <MoneyDisplay amount={preview?.commission_net ?? 0} /> + IVA <MoneyDisplay amount={preview?.commission_vat ?? 0} />
                                    </span>
                                }
                            />
                            {period && !isLoading && !hasSettlements && (
                                <Section.Note>No hay abonos confirmados sin facturar en ese mes.</Section.Note>
                            )}
                        </Section>

                        <Section title="Datos del DTE">
                            <FormGrid>
                                <FormGrid.Item span={2}>
                                    <FormField
                                        control={form.control}
                                        name="number"
                                        render={({ field, fieldState }) => (
                                            <LabeledInput label="Folio" required placeholder="Ej: 2803924" value={field.value} onChange={field.onChange} error={fieldState.error?.message} />
                                        )}
                                    />
                                </FormGrid.Item>
                                <FormGrid.Item span={2}>
                                    <FormField
                                        control={form.control}
                                        name="date"
                                        render={({ field, fieldState }) => (
                                            <LabeledContainer label="Fecha de emisión" required error={fieldState.error?.message}>
                                                <DatePicker
                                                    date={field.value ? parseISO(field.value) : undefined}
                                                    onDateChange={(d) => field.onChange(d ? toDateOnlyISO(d) : "")}
                                                    placeholder="Elija la fecha"
                                                    className="w-full border-none bg-transparent hover:bg-transparent shadow-none"
                                                />
                                            </LabeledContainer>
                                        )}
                                    />
                                </FormGrid.Item>
                                <FormGrid.Item span={2}>
                                    <FormField
                                        control={form.control}
                                        name="total_net"
                                        render={({ field, fieldState }) => (
                                            <LabeledInput label="Neto del DTE" required inputMode="numeric" value={field.value} onChange={field.onChange} error={fieldState.error?.message} />
                                        )}
                                    />
                                </FormGrid.Item>
                                <FormGrid.Item span={2}>
                                    <FormField
                                        control={form.control}
                                        name="total_tax"
                                        render={({ field, fieldState }) => (
                                            <LabeledInput label="IVA del DTE" required inputMode="numeric" value={field.value} onChange={field.onChange} error={fieldState.error?.message} />
                                        )}
                                    />
                                </FormGrid.Item>
                            </FormGrid>
                            <Section.Row variant="stat" title="Total del DTE" strong value={<MoneyDisplay amount={dteTotal} />} />
                            {hasSettlements && dteTotal > 0 && (
                                <Section.Note>
                                    {difference === 0
                                        ? "El DTE cuadra con lo que TUU descontó en los abonos."
                                        : difference > 0
                                            ? <>El DTE supera lo descontado: quedará un saldo por pagar a {providerName} de <MoneyDisplay amount={difference} />.</>
                                            : <>El DTE es menor que lo descontado: quedará un saldo a favor con {providerName} de <MoneyDisplay amount={-difference} />.</>}
                                </Section.Note>
                            )}
                        </Section>

                        <FormField
                            control={form.control}
                            name="document_attachment"
                            render={({ field, fieldState }) => (
                                <div>
                                    <DocumentAttachmentDropzone file={field.value} onFileChange={field.onChange} dteType="FACTURA" />
                                    {fieldState.error?.message && (
                                        <p className="mt-1 text-xs text-destructive">{fieldState.error.message}</p>
                                    )}
                                </div>
                            )}
                        />
                    </FormStack>
                </form>
            </Form>
        </BaseModal>
    )
}

export default CommissionInvoiceModal
