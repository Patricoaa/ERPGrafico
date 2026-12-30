"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { showApiError } from "@/lib/errors"

import { BaseModal, Banner, CancelButton, Chip, FormFooter, LabeledInput, LabeledSelect, PeriodValidationDateInput, RouteLoading, SubmitButton, FormStack, FormGrid } from '@/components/shared'
import { EditableCollection, editableErrorsFromForm, focusFirstEditableError, initialEditableValues } from "@/components/entity-view"
import { hasPartialLines, linePending, matchesLineType, receiptLinesEditable, returnLinesEditable, toReceiptLineData, type LineTypeFilter } from "@/features/_shared"
import type { OrderLine } from "@/features/orders"
import { inventoryApi, type Warehouse } from "@/features/inventory"
import { useLineScanner } from "@/features/documents"
import { purchasingApi } from "../api/purchasingApi"
import { useReceiptData } from "../hooks/useReceiptData"
import { receiptFormSchema, type ReceiptFormValues } from "../schema"
import { toast } from "sonner"
import { Package } from "lucide-react"
import { formatEntityDisplay } from "@/lib/entity-registry"
import { useServerDate } from "@/hooks/useServerDate"
import { shouldKeepIdempotencyKey } from "@/lib/idempotency"
import { generateUuidV4 } from "@/lib/uuid"
import { toDateOnlyISO } from "@/lib/utils"

interface PurchaseOrder {
    id: number
    number: string
    supplier_name: string
    lines: OrderLine[]
    receiving_status: string
    warehouse: number
}

interface ReceiptModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    orderId: number
    onSuccess?: () => void
    isRefund?: boolean
    filterType?: LineTypeFilter
}

const FORM_ID = "purchase-receipt-form"

export function ReceiptModal({
    open,
    onOpenChange,
    orderId,
    onSuccess,
    isRefund = false,
    filterType = 'ALL'
}: ReceiptModalProps) {
    const { order: orderData, warehouses, isLoading } = useReceiptData(orderId, open && !!orderId)
    const order = orderData as unknown as PurchaseOrder | null
    const [submitting, setSubmitting] = useState(false)

    return (
        <BaseModal
            open={open}
            onOpenChange={onOpenChange}
            size="xl"
            icon={Package}
            title={`${isRefund ? "Devolver Productos" : (filterType === 'SERVICE' ? "Confirmar Entrega de Servicios" : "Recibir Orden")} ${formatEntityDisplay('purchasing.purchaseorder', { number: order?.number || "" })}`}
            description={`Proveedor: ${order?.supplier_name || ""}`}
            footer={
                <FormFooter
                    actions={
                        <>
                            <CancelButton onClick={() => onOpenChange(false)} disabled={submitting} />
                            <SubmitButton type="submit" form={FORM_ID} loading={submitting} disabled={isLoading || !order}>
                                {isRefund ? 'Confirmar Devolución' : (filterType === 'SERVICE' ? 'Confirmar Entrega' : 'Confirmar Recepción')}
                            </SubmitButton>
                        </>
                    }
                />
            }
        >
            {isLoading ? (
                <RouteLoading label="Cargando orden" />
            ) : order && (
                    // Mounted once the order and the warehouses are loaded: the defaults come from both.
                    <ReceiptForm
                        key={order.id}
                        order={order}
                        warehouses={warehouses}
                        isRefund={isRefund}
                        filterType={filterType}
                        onSubmittingChange={setSubmitting}
                        onDone={() => {
                            onOpenChange(false)
                            onSuccess?.()
                        }}
                    />
            )}
        </BaseModal>
    )
}

interface ReceiptFormProps {
    order: PurchaseOrder
    warehouses: Warehouse[]
    isRefund: boolean
    filterType: LineTypeFilter
    onSubmittingChange: (submitting: boolean) => void
    onDone: () => void
}

function ReceiptForm({ order, warehouses, isRefund, filterType, onSubmittingChange, onDone }: ReceiptFormProps) {
    const { dateString } = useServerDate()
    const idempotencyAttempt = useRef<{ fingerprint: string; key: string } | null>(null)
    const definition = isRefund ? returnLinesEditable : receiptLinesEditable
    const rows = useMemo(() => order.lines.filter((line) => matchesLineType(line, filterType)), [order.lines, filterType])
    const schema = useMemo(() => receiptFormSchema(isRefund, rows), [isRefund, rows])

    const form = useForm<ReceiptFormValues>({
        resolver: zodResolver(schema),
        defaultValues: {
            // `undefined` until chosen: the schema asks for a warehouse.
            warehouseId: order.warehouse || warehouses[0]?.id,
            receiptDate: dateString ?? "",
            deliveryReference: "",
            notes: "",
            lines: initialEditableValues(definition, rows),
        },
    })
    const warehouseId = form.watch("warehouseId")
    const receiptDate = form.watch("receiptDate")
    const lines = form.watch("lines")

    // Sync with server date
    useEffect(() => {
        if (dateString && !form.getValues("receiptDate")) form.setValue("receiptDate", dateString)
    }, [dateString, form])

    const isPartial = !isRefund && hasPartialLines(lines, rows, "quantity")

    const tableRef = useRef<HTMLDivElement>(null)
    useLineScanner({
        busy: form.formState.isSubmitting,
        tableRef,
        input: "quantity",
        lines: rows.map((row) => ({
            key: String(row.id),
            productId: row.product ?? null,
            name: row.product_name ?? row.description ?? "",
            // Recibir no tiene tope (se admite exceso), pero el lector no pasa de lo pendiente.
            max: definition.eligible?.(row).ok === false
                ? 0
                : definition.inputs.quantity.max?.(row) ?? Math.max(0, linePending(row)),
        })),
        read: () => form.getValues("lines"),
        write: (next) => form.setValue("lines", next, { shouldDirty: true, shouldValidate: form.formState.isSubmitted }),
        findProductId: async (code) => (await inventoryApi.getProductByCode(code))?.id ?? null,
    })

    const onSubmit = async (values: ReceiptFormValues) => {
        onSubmittingChange(true)
        try {
            // Always the partial endpoints: they take the per-line quantities and costs.
            const payload = {
                warehouse_id: values.warehouseId,
                receipt_date: values.receiptDate,
                delivery_reference: values.deliveryReference,
                notes: values.notes,
                line_data: toReceiptLineData(values.lines, rows),
            }
            if (isRefund) {
                await purchasingApi.partialReturn(order.id, payload)
            } else {
                const fingerprint = JSON.stringify(payload)
                if (!idempotencyAttempt.current || idempotencyAttempt.current.fingerprint !== fingerprint) {
                    idempotencyAttempt.current = { fingerprint, key: generateUuidV4() }
                }
                await purchasingApi.partialReceive(order.id, payload, idempotencyAttempt.current.key)
                idempotencyAttempt.current = null
            }
            toast.success(isRefund ? "Devolución registrada correctamente" : "Recepción registrada correctamente")
            onDone()
        } catch (error: unknown) {
            // A rejected attempt stays stored under its key: reusing it would replay the same error.
            if (!shouldKeepIdempotencyKey(error)) idempotencyAttempt.current = null
            showApiError(error, isRefund ? "Error al registrar la devolución" : "Error al registrar la recepción")
        } finally {
            onSubmittingChange(false)
        }
    }

    const errors = form.formState.errors
    const rootError = errors.lines?.root?.message ?? errors.lines?.message

    return (
        <form id={FORM_ID} onSubmit={form.handleSubmit(onSubmit, () => focusFirstEditableError())}>
            <FormStack>
                <FormGrid>
                    <FormGrid.Item span={2}>
                        <LabeledSelect
                            label={`Bodega de ${isRefund ? 'Salida' : 'Recepción'}`}
                            required
                            value={warehouseId?.toString() || ''}
                            onChange={(val) => form.setValue("warehouseId", Number(val), { shouldValidate: form.formState.isSubmitted })}
                            options={warehouses.map(warehouse => ({
                                value: warehouse.id.toString(),
                                label: `${warehouse.name} (${warehouse.code})`
                            }))}
                            error={errors.warehouseId?.message}
                        />
                    </FormGrid.Item>
                    <FormGrid.Item span={2}>
                        <PeriodValidationDateInput
                            label={`Fecha de ${isRefund ? 'Devolución' : 'Recepción'}`}
                            required
                            date={receiptDate ? new Date(receiptDate + 'T12:00:00') : undefined}
                            onDateChange={(d) => form.setValue("receiptDate", d ? toDateOnlyISO(d) : "")}
                            validationType="tax"
                        />
                    </FormGrid.Item>
                    <FormGrid.Item span={2}>
                        <LabeledInput
                            label="Referencia (Guía/Comprobante)"
                            placeholder="Ej: GD-12345"
                            {...form.register("deliveryReference")}
                        />
                    </FormGrid.Item>
                    <FormGrid.Item span={2}>
                        <LabeledInput
                            label="Notas / Observaciones"
                            placeholder="Mercadería recibida en buen estado..."
                            {...form.register("notes")}
                        />
                    </FormGrid.Item>
                </FormGrid>

                <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">Estado de {isRefund ? 'Devolución' : 'Recepción'}:</span>
                    <Chip intent={
                        order.receiving_status === 'RECEIVED' ? 'success' :
                            order.receiving_status === 'PARTIAL' ? 'info' :
                                'neutral'
                    }>
                        {order.receiving_status === 'RECEIVED' ? (isRefund ? 'Devuelto' : 'Recibido') :
                            order.receiving_status === 'PARTIAL' ? 'Parcial' :
                                'Pendiente'}
                    </Chip>
                </div>

                <p className="text-xs text-muted-foreground">Para verificar con lector: el primer escaneo deja las cantidades en 0 y cada lectura suma 1.</p>
                <div ref={tableRef}>
                    <Controller
                        control={form.control}
                        name="lines"
                        render={({ field }) => (
                            <EditableCollection
                                definition={definition}
                                rows={rows}
                                value={field.value}
                                onChange={field.onChange}
                                errors={editableErrorsFromForm(errors.lines, field.value)}
                                label={isRefund ? "Cantidades a devolver" : "Cantidades a recibir"}
                            />
                        )}
                    />
                </div>
                {rootError && <Banner tone="destructive" live="alert">{rootError}</Banner>}

                {isPartial && (
                    <Banner tone="warning">
                        Recepción parcial: La orden permanecerá abierta hasta completar las cantidades.
                    </Banner>
                )}
            </FormStack>
        </form>
    )
}
