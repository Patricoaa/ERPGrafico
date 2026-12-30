import { paymentPartsPayload } from "@/features/treasury"
import type { CheckoutDeliveryData, CheckoutDTEData, CheckoutPaymentData, SaleOrder, SaleOrderLine } from "../../types"
import { paidAmount } from "./checkoutValidation"
import { immediateLinesPayload } from "./partialDelivery"

// Design files are File objects only while the cart lives in memory: a draft that
// went through JSON comes back with plain objects, which must not reach the payload.
export const designFilesOf = (l: SaleOrderLine): File[] => {
    const files = l.manufacturing_data?.design_files
    return Array.isArray(files) ? files.filter((f): f is File => f instanceof File) : []
}

/** Manufacturing data as JSON: the files travel apart (`line_<n>_design_<m>`). */
export const cleanManufacturingData = (l: SaleOrderLine): Record<string, unknown> | null => {
    if (!l.manufacturing_data) return null
    const rest: Record<string, unknown> = { ...l.manufacturing_data }
    delete rest.design_files
    return { ...rest, design_filenames: designFilesOf(l).map((f) => f.name) }
}

/** Once the order is confirmed its OTs exist and own the manufacturing configuration. */
export const canEditManufacturing = (order: SaleOrder | null | undefined): boolean =>
    !order || order.status === "DRAFT"

/**
 * Payload of the checkout of an existing order. `line_edits` follows the checkout's line
 * order, the same order that keys the design files.
 */
export const existingOrderPayload = (order: SaleOrder, lines: SaleOrderLine[]) => {
    if (!canEditManufacturing(order)) return { id: order.id }
    return {
        id: order.id,
        line_edits: lines.map((l) => ({ line_id: l.line_id, manufacturing_data: cleanManufacturingData(l) })),
    }
}

/** Venta lista para enviar, sea para cobrarla o para pedir la aprobación de su crédito. */
export interface CheckoutSale {
    order: SaleOrder | null
    lines: SaleOrderLine[]
    customerId: string
    channel: string
    totalDiscountAmount: number
    vatRate: number
    dteData: CheckoutDTEData
    paymentData: CheckoutPaymentData
    deliveryData: CheckoutDeliveryData
    posSessionId: number | null
    draftId?: number | null
}

const orderPayload = ({ order, lines, customerId, channel, totalDiscountAmount, vatRate, dteData, paymentData, deliveryData }: CheckoutSale) => {
    if (order) return existingOrderPayload(order, lines)
    const isExempt = dteData.type === "FACTURA_EXENTA" || dteData.type === "BOLETA_EXENTA"
    return {
        customer: customerId ? parseInt(customerId) : null,
        payment_method: paymentData.method,
        payment_method_id: paymentData.paymentMethodId ?? null,
        channel,
        total_discount_amount: totalDiscountAmount,
        notes: deliveryData.notes ?? "",
        lines: lines.map((l) => ({
            product: l.product || l.id || null,
            description: l.product_name || l.description,
            quantity: l.qty || l.quantity || 0,
            unit_price: l.unit_price_net || l.unit_price,
            unit_price_gross: l.unit_price_gross,
            uom: l.uom || null,
            tax_rate: isExempt ? 0 : vatRate,
            discount_amount: l.discount_amount || 0,
            discount_percentage: parseFloat((l.discount_percentage || 0).toFixed(2)),
            manufacturing_data: cleanManufacturingData(l),
        })),
    }
}

/** Agrega los campos con valor; los vacíos no viajan. */
const appendPresent = (form: FormData, fields: Record<string, string | number | File | null | undefined>) => {
    for (const [name, value] of Object.entries(fields)) {
        if (value) form.append(name, value instanceof File ? value : value.toString())
    }
}

function appendPayment(form: FormData, paymentData: CheckoutPaymentData) {
    const { payments, method, amount, paymentMethodId, treasuryAccountId } = paymentData
    if (payments?.length) {
        form.append("payments", JSON.stringify(paymentPartsPayload(payments)))
        form.append("payment_method", payments[0].method || "NOT_SET")
    } else {
        form.append("payment_method", amount === 0 ? "CREDIT" : method || "NOT_SET")
        if (amount > 0) appendPresent(form, { payment_method_id: paymentMethodId, treasury_account_id: treasuryAccountId })
        if (method === "CHECK") {
            appendPresent(form, {
                check_number: paymentData.checkNumber,
                check_bank_id: paymentData.checkBankId,
                check_due_date: paymentData.checkDueDate,
            })
        }
    }
    form.append("amount", paidAmount(paymentData).toString())
    form.append("payment_is_pending", paymentData.isPending.toString())
    form.append("payment_type", "INBOUND")
}

export function checkoutFormData(sale: CheckoutSale, approval: { status: string; taskId: number | null }): FormData {
    const { order, lines, dteData, deliveryData, posSessionId, draftId } = sale
    const form = new FormData()
    form.append("order_data", JSON.stringify(orderPayload(sale)))
    lines.forEach((line, lineIdx) => {
        designFilesOf(line).forEach((file, fileIdx) => form.append(`line_${lineIdx}_design_${fileIdx}`, file))
    })

    form.append("dte_type", dteData.type)
    // Sin fecha: en una venta nadie la elige, así que la pone el servidor (o el documento del SII).
    form.append("is_pending_registration", dteData.isPending.toString())
    appendPresent(form, {
        document_number: dteData.number,
        document_attachment: dteData.attachment,
        fiscal_match_id: dteData.pickedFiscalMatchId,
    })
    appendPayment(form, sale.paymentData)

    form.append("delivery_type", deliveryData.type)
    appendPresent(form, { delivery_date: deliveryData.date })
    if (deliveryData.type === "PARTIAL") {
        form.append("immediate_lines", JSON.stringify(immediateLinesPayload(deliveryData.partialQuantities, lines, !!order)))
    }

    appendPresent(form, { pos_session_id: posSessionId, credit_approval_task_id: approval.taskId, draft_id: draftId })
    if (approval.status === "approved" && !approval.taskId) form.append("direct_credit_approval", "true")
    return form
}

/** Pide el crédito de la misma venta que después se cobra: el servidor compara ambas. */
export function creditRequestFormData(sale: CheckoutSale): FormData {
    const form = new FormData()
    form.append("order_data", JSON.stringify(orderPayload(sale)))
    form.append("dte_type", sale.dteData.type)
    form.append("payment_method", sale.paymentData.method || "NOT_SET")
    form.append("amount", sale.paymentData.amount.toString())
    appendPresent(form, { pos_session_id: sale.posSessionId, draft_id: sale.draftId })
    return form
}
