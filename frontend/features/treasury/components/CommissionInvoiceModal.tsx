"use client"

import { useMemo, useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { FileSpreadsheet } from "lucide-react"
import {
    AttachmentField, BaseModal, CancelButton, DTE_ATTACHMENT_ACCEPT, firstUploadedFile, FormFooter, FormGrid, FormStack, LabeledSelect,
    MoneyDisplay, Section, SubmitButton, uploadValues,
} from "@/components/shared"
import { Form, FormField } from "@/components/ui/form"
import { getFieldErrorMessage } from "@/lib/errors"
import { FiscalMatchPickerPanel } from "@/features/tax"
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

const FIELDS = ["provider", "year", "month", "fiscal_match_id", "document_attachment"] as const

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
export function CommissionInvoiceModal({ open, onOpenChange: setOpen }: CommissionInvoiceModalProps) {
    const onOpenChange = (next: boolean) => {
        if (!next) setPicked(null)
        setOpen(next)
    }
    const { createInvoice, isCreatingInvoice } = useTerminalSettlementMutations()
    const { providers } = useTerminalProviders()
    const { year: serverYear, month: serverMonth } = useServerDate()
    const providerOptions = useMemo(() => providers.map((p) => ({ value: String(p.id), label: p.name })), [providers])
    const yearOptions = useMemo(() => {
        const current = serverYear ?? new Date().getFullYear()
        return [current, current - 1, current - 2].map((y) => ({ value: String(y), label: String(y) }))
    }, [serverYear])

    const defaults = useMemo<CommissionInvoiceFormValues>(
        () => ({
            provider: providers.length === 1 ? String(providers[0].id) : "",
            ...previousMonth(serverYear, serverMonth),
            fiscal_match_id: 0,
            document_attachment: null,
        }),
        [providers, serverYear, serverMonth],
    )
    const form = useForm<CommissionInvoiceFormValues>({
        resolver: zodResolver(commissionInvoiceSchema),
        defaultValues: defaults,
    })
    useInitializeDrawerForm({ form, open, initialData: null, defaultValues: defaults })

    const [provider, year, month] = useWatch({ control: form.control, name: ["provider", "year", "month"] })
    // Folio y total del documento elegido: solo para mostrar y calcular la diferencia.
    const [picked, setPicked] = useState<{ folio: string; total: number } | null>(null)
    const period = provider && year && month ? { provider: Number(provider), year: Number(year), month: Number(month) } : null
    const { preview, isLoading } = useTerminalSettlementInvoicePreview(period)
    const selectedProvider = providers.find((p) => String(p.id) === provider)
    const providerName = selectedProvider?.name ?? "el proveedor"
    const supplierTaxId = selectedProvider?.supplier_tax_id

    const discounted = Number(preview?.commission ?? 0)
    const difference = (picked?.total ?? 0) - discounted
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
            size="lg"
            icon={FileSpreadsheet}
            title="Facturar comisiones del mes"
            description="Elija el DTE mensual del proveedor en el RCV. Entran los abonos confirmados cuyo depósito cae en el mes."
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

                        <Section title="DTE del proveedor">
                            <FormField
                                control={form.control}
                                name="fiscal_match_id"
                                render={({ fieldState }) => (
                                    <div className="space-y-2">
                                        <p className="text-xs text-muted-foreground">
                                            Elija la factura del RCV: de ahí salen el folio, la fecha, el neto y el IVA.
                                        </p>
                                        <FiscalMatchPickerPanel
                                            preInvoiceContext={{
                                                direction: "purchase",
                                                sii_code: 33,
                                                counterparty_rut: supplierTaxId,
                                            }}
                                            selectedFiscalMatchId={form.getValues("fiscal_match_id") || null}
                                            onAssign={(id, folio, item) => {
                                                form.setValue("fiscal_match_id", id, { shouldValidate: true })
                                                setPicked({ folio, total: Number(item.amount) || 0 })
                                            }}
                                        />
                                        {fieldState.error?.message && (
                                            <p className="text-xs text-destructive">{fieldState.error.message}</p>
                                        )}
                                    </div>
                                )}
                            />
                            {picked && (
                                <>
                                    <Section.Row variant="stat" title="Folio elegido" plain value={picked.folio} />
                                    <Section.Row variant="stat" title="Total del DTE" strong value={<MoneyDisplay amount={picked.total} />} />
                                </>
                            )}
                            {hasSettlements && picked && (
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
                                    <AttachmentField value={uploadValues(field.value)} onChange={(value) => field.onChange(firstUploadedFile(value))} sources={["upload"]} accept={DTE_ATTACHMENT_ACCEPT} required />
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
