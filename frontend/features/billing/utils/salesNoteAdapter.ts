/**
 * Adaptador factura origen (venta o compra) → wizard de notas (NC/ND).
 *
 * Único lugar que traduce el contrato REST de la factura origen al documento
 * canónico del wizard (`NoteWizardSourceDocument`) y el payload del wizard al
 * `FormData` de `noteWorkflowCheckout`. Parsea con Zod en el borde: sin casts.
 */

import * as z from 'zod'
import { tracksStock } from '@/lib/product-traits'
import { notePaymentParts, type NoteWizardPayload, type NoteWizardSourceDocument } from '@/features/notes'

const DEFAULT_TAX_RATE = 19

/** DRF puede serializar decimales como string. Normaliza a number | undefined. */
const numeric = z
    .union([z.number(), z.string()])
    .nullish()
    .transform((v) => {
        if (v === null || v === undefined || v === '') return undefined
        const n = Number(v)
        return Number.isFinite(n) ? n : undefined
    })

const sourceLineSchema = z.object({
    id: z.number().nullish(),
    invoice_line_id: z.number().nullish(),
    product: z.number().nullish(),
    product_id: z.number().nullish(),
    product_name: z.string().nullish(),
    product_code: z.string().nullish(),
    product_type: z.string().nullish(),
    track_inventory: z.boolean().nullish(),
    has_bom: z.boolean().nullish(),
    allows_immediate_delivery: z.boolean().nullish(),
    uom: z.number().nullish(),
    uom_name: z.string().nullish(),
    quantity: numeric,
    quantity_delivered: numeric,
    unit_price: numeric,
    unit_cost: numeric,
    unit_price_net: numeric,
    unit_price_gross: numeric,
    tax_rate: numeric,
})

const sourceInvoiceSchema = z.object({
    id: z.number(),
    number: z.string().nullish(),
    dte_type: z.string(),
    dte_type_display: z.string().nullish(),
    total: numeric,
    is_sale_document: z.boolean().nullish(),
    partner_name: z.string().nullish(),
    partner_tax_id: z.string().nullish(),
    lines: z.array(sourceLineSchema).default([]),
})

const EXEMPT_DTE_TYPES = new Set(['FACTURA_EXENTA', 'BOLETA_EXENTA'])

/** Parsea la factura origen (respuesta cruda de la API) al documento canónico del wizard. */
export function parseSalesNoteSource(raw: unknown): NoteWizardSourceDocument {
    const inv = sourceInvoiceSchema.parse(raw)

    const lines = inv.lines.map((l) => {
        const unitPrice = l.unit_price ?? l.unit_cost ?? l.unit_price_net ?? l.unit_price_gross ?? 0
        const trackInventory = l.track_inventory ?? undefined
        const taxRate = EXEMPT_DTE_TYPES.has(inv.dte_type) ? 0 : l.tax_rate ?? DEFAULT_TAX_RATE
        const lineId = l.id ?? l.invoice_line_id ?? 0
        const productId = l.product ?? l.product_id ?? 0
        return {
            lineId,
            productId,
            productName: l.product_name ?? '',
            productCode: l.product_code ?? undefined,
            productType: l.product_type ?? undefined,
            trackInventory,
            hasBom: l.has_bom ?? undefined,
            allowsImmediateDelivery: l.allows_immediate_delivery ?? undefined,
            createsStockMove: tracksStock({ product_type: l.product_type, track_inventory: trackInventory }),
            uomId: l.uom ?? undefined,
            uomName: l.uom_name ?? undefined,
            originalQuantity: l.quantity_delivered || l.quantity || 0,
            noteQuantity: 0,
            noteUnitPrice: unitPrice,
            taxRate,
            taxAmountPerUnit: unitPrice * (taxRate / 100),
            reason: '',
        }
    })

    return {
        label: `${inv.dte_type_display ?? inv.dte_type} ${inv.number ?? ''}`.trim(),
        mode: inv.is_sale_document === false ? 'purchase' : 'sales',
        isExempt: EXEMPT_DTE_TYPES.has(inv.dte_type),
        originalTotal: inv.total ?? 0,
        lines,
        counterpartyName: inv.partner_name || undefined,
        counterpartyRut: inv.partner_tax_id || undefined,
        invoiceId: inv.id,
    }
}

/** Design files live in the line's manufacturing data as `File`s; JSON cannot carry them. */
function designFilesOf(data: Record<string, unknown> | undefined): File[] {
    const files = data?.design_files
    return Array.isArray(files) ? files.filter((f): f is File => f instanceof File) : []
}

/** Manufacturing data as JSON: the files travel apart (`line_<n>_design_<m>`), like in the POS. */
function cleanManufacturingData(data: Record<string, unknown> | undefined): Record<string, unknown> | null {
    if (!data) return null
    const { design_files: _files, ...rest } = data
    return { ...rest, design_filenames: designFilesOf(data).map((f) => f.name) }
}

/** Payment as the backend reads it (`process_payment`): snake_case, unlike the wizard's. */
function paymentData(payment: NoteWizardPayload['payment']) {
    const parts = notePaymentParts(payment).map((p) => ({
        method: p.method,
        amount: p.amount,
        treasury_account_id: p.treasuryAccountId,
        payment_method_id: p.paymentMethodId,
        is_pending: p.isPending ?? false,
        ...(p.method === 'CHECK' && {
            check_number: p.checkNumber,
            check_bank_id: p.checkBankId,
            check_due_date: p.checkDueDate || undefined,
        }),
        ...(p.method === 'CREDIT_CARD' && { installments: p.installments ?? 1 }),
    }))
    if (parts.length === 0) return null
    return parts.length === 1 ? parts[0] : { payments: parts }
}

/** Traduce el payload del wizard al multipart que espera `noteWorkflowCheckout`. */
export function buildSalesNoteFormData(invoiceId: number, payload: NoteWizardPayload): FormData {
    const formData = new FormData()
    formData.append('original_invoice_id', String(invoiceId))
    formData.append('note_type', payload.noteType)
    formData.append('selected_items', JSON.stringify(payload.lines.map((l) => ({
        line_id: l.lineId,
        product_id: l.productId,
        quantity: l.noteQuantity,
        unit_price: l.noteUnitPrice,
        tax_amount: l.taxAmountPerUnit ?? 0,
        reason: l.reason ?? '',
        manufacturing_data: cleanManufacturingData(l.manufacturingData),
    }))))
    // The key's index is the line's position in `selected_items`, which the backend reads back.
    payload.lines.forEach((l, lineIdx) => {
        designFilesOf(l.manufacturingData).forEach((file, fileIdx) => {
            formData.append(`line_${lineIdx}_design_${fileIdx}`, file)
        })
    })
    if (payload.logistics) formData.append('logistics_data', JSON.stringify(payload.logistics))

    const reg = payload.registration
    formData.append('registration_data', JSON.stringify({
        document_number: reg.documentNumber,
        document_date: reg.documentDate,
        is_pending: reg.isPending,
        fiscal_match_id: reg.pickedFiscalMatchId ?? null,
    }))
    if (reg.attachment) formData.append('document_attachment', reg.attachment)
    const payment = paymentData(payload.payment)
    if (payment) formData.append('payment_data', JSON.stringify(payment))
    return formData
}
