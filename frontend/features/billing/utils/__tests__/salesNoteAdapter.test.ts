import { describe, expect, it } from 'vitest'
import type { NoteWizardPayload } from '@/features/notes'
import { buildSalesNoteFormData, parseSalesNoteSource } from '../salesNoteAdapter'

const rawInvoice = {
    id: 7,
    number: '1234',
    dte_type: 'FACTURA',
    dte_type_display: 'Factura Electrónica',
    total: '5950.00',
    partner_tax_id: '76.123.456-7',
    partner_name: 'Papelera Sur',
    is_sale_document: true,
    lines: [
        {
            id: 1, product: 10, product_name: 'Tarjetas', product_type: 'STORABLE',
            track_inventory: true, quantity: '5', quantity_delivered: '3', unit_price: '1000', tax_rate: null,
        },
        { id: 2, product: 11, product_name: 'Volante Express', product_type: 'MANUFACTURABLE', track_inventory: false, quantity: 1, unit_price: 500, tax_rate: 0 },
        { id: 3, product: 12, product_name: 'Agenda Stock', product_type: 'MANUFACTURABLE', track_inventory: true, quantity: 2, unit_price: 800, tax_rate: 0 },
        { id: 4, product: 13, product_name: 'Diseño', product_type: 'SERVICE', track_inventory: true, quantity: 1, unit_price: 500, tax_rate: 0 },
    ],
}

describe('parseSalesNoteSource', () => {
    it('normaliza decimales string y aplica IVA por defecto cuando tax_rate es null', () => {
        const doc = parseSalesNoteSource(rawInvoice)
        expect(doc.label).toBe('Factura Electrónica 1234')
        expect(doc.originalTotal).toBe(5950)
        expect(doc.invoiceId).toBe(7)
        expect(doc.counterpartyRut).toBe('76.123.456-7')
        expect(doc.lines[0]).toMatchObject({ originalQuantity: 3, noteUnitPrice: 1000, taxAmountPerUnit: 190, createsStockMove: true })
    })

    it('conserva la unidad de la línea (#972)', () => {
        const [line] = rawInvoice.lines
        const doc = parseSalesNoteSource({ ...rawInvoice, lines: [{ ...line, uom: 4, uom_name: 'Caja 10' }] })
        expect(doc.lines[0]).toMatchObject({ uomId: 4, uomName: 'Caja 10' })
    })

    it('respeta tax_rate 0 y solo habilita movimiento de stock para fabricables con control de stock', () => {
        const doc = parseSalesNoteSource(rawInvoice)
        expect(doc.lines[1]).toMatchObject({ taxAmountPerUnit: 0, createsStockMove: false })
        expect(doc.lines[2]).toMatchObject({ taxAmountPerUnit: 0, createsStockMove: true })
        expect(doc.lines[3]).toMatchObject({ createsStockMove: false })
    })

    it('marca exentas por tipo DTE', () => {
        expect(parseSalesNoteSource({ ...rawInvoice, dte_type: 'FACTURA_EXENTA' }).isExempt).toBe(true)
    })

    it('soporta facturas de compra con unit_cost o unit_price_net sin unit_price', () => {
        const purchaseInvoice = {
            id: 9,
            number: '12',
            dte_type: 'FACTURA',
            dte_type_display: 'Factura Electrónica',
            total: '297500.00',
            lines: [
                {
                    id: 1,
                    product: 34,
                    product_name: 'Mantención',
                    quantity: '1',
                    unit_cost: '250000',
                    tax_rate: '19',
                },
            ],
        }
        const doc = parseSalesNoteSource(purchaseInvoice)
        expect(doc.lines[0]).toMatchObject({
            lineId: 1,
            productId: 34,
            noteUnitPrice: 250000,
            taxAmountPerUnit: 47500,
        })
    })

    it('toma el sentido y la contraparte de la factura origen', () => {
        expect(parseSalesNoteSource(rawInvoice)).toMatchObject({ mode: 'sales', counterpartyRut: '76.123.456-7', counterpartyName: 'Papelera Sur' })
        expect(parseSalesNoteSource({ ...rawInvoice, is_sale_document: false }).mode).toBe('purchase')
    })

    it('rechaza respuestas con forma inválida', () => {
        expect(() => parseSalesNoteSource({ id: 'x' })).toThrow()
    })
})

describe('buildSalesNoteFormData', () => {
    it('serializa el payload al contrato del backend', () => {
        const payload: NoteWizardPayload = {
            noteType: 'NOTA_CREDITO', totalNet: 1000, totalTax: 190, total: 1190,
            lines: [{ lineId: 1, productId: 10, productName: 'T', originalQuantity: 3, noteQuantity: 1, noteUnitPrice: 1000, taxAmountPerUnit: 190 }],
            registration: { documentNumber: '55', documentDate: '2026-11-19', isPending: false, attachment: null, pickedFiscalMatchId: 9 },
            payment: { method: null, amount: 1190, treasuryAccountId: null, paymentMethodId: null, isPending: false },
        }
        const fd = buildSalesNoteFormData(7, payload)
        expect(fd.get('original_invoice_id')).toBe('7')
        expect(fd.get('note_type')).toBe('NOTA_CREDITO')
        expect(JSON.parse(String(fd.get('registration_data')))).toMatchObject({ document_number: '55', fiscal_match_id: 9 })
        expect(fd.has('payment_data')).toBe(false)
        const items = JSON.parse(String(fd.get('selected_items'))) as Record<string, unknown>[]
        expect(items[0]).toMatchObject({ line_id: 1, quantity: 1, tax_amount: 190 })
    })

    it('envía los archivos de diseño aparte, con el índice de la línea, y deja solo sus nombres en el JSON', () => {
        const logo = new File(['x'], 'logo.png', { type: 'image/png' })
        const payload: NoteWizardPayload = {
            noteType: 'NOTA_DEBITO', totalNet: 1000, totalTax: 190, total: 1190,
            lines: [
                { lineId: 1, productId: 10, productName: 'T', originalQuantity: 3, noteQuantity: 1, noteUnitPrice: 1000, taxAmountPerUnit: 190 },
                {
                    lineId: 2, productId: 11, productName: 'Calendario', originalQuantity: 1, noteQuantity: 1, noteUnitPrice: 1000, taxAmountPerUnit: 190,
                    manufacturingData: { description: 'Con logo', design_files: [logo] },
                },
            ],
            registration: { documentNumber: '55', documentDate: '2026-11-19', isPending: false, attachment: null, pickedFiscalMatchId: null },
            payment: { method: null, amount: 1190, treasuryAccountId: null, paymentMethodId: null, isPending: false },
        }
        const fd = buildSalesNoteFormData(7, payload)
        expect((fd.get('line_1_design_0') as File).name).toBe('logo.png')
        expect(fd.has('line_0_design_0')).toBe(false)
        const items = JSON.parse(String(fd.get('selected_items'))) as Record<string, unknown>[]
        expect(items[0].manufacturing_data).toBeNull()
        expect(items[1].manufacturing_data).toEqual({ description: 'Con logo', design_filenames: ['logo.png'] })
    })

    it('envía el pago con los nombres que lee el backend', () => {
        const payload: NoteWizardPayload = {
            noteType: 'NOTA_DEBITO', totalNet: 1000, totalTax: 190, total: 1190,
            lines: [{ lineId: 1, productId: 10, productName: 'T', originalQuantity: 3, noteQuantity: 1, noteUnitPrice: 1000, taxAmountPerUnit: 190 }],
            registration: { documentNumber: '', documentDate: '2026-11-19', isPending: true, attachment: null, pickedFiscalMatchId: null },
            payment: { method: 'CASH', amount: 1190, treasuryAccountId: '7', paymentMethodId: 3, isPending: false },
        }
        const pay = JSON.parse(String(buildSalesNoteFormData(7, payload).get('payment_data'))) as Record<string, unknown>
        expect(pay).toEqual({ method: 'CASH', amount: 1190, treasury_account_id: '7', payment_method_id: 3, is_pending: false })
    })

    describe('pago', () => {
        const paymentOf = (payment: NoteWizardPayload['payment']) => {
            const raw = buildSalesNoteFormData(7, {
                noteType: 'NOTA_DEBITO', totalNet: 1000, totalTax: 190, total: 1190, lines: [],
                registration: { documentNumber: '', documentDate: '2026-11-19', isPending: true, attachment: null, pickedFiscalMatchId: null },
                payment,
            }).get('payment_data')
            return raw === null ? null : JSON.parse(String(raw)) as unknown
        }
        const base = { treasuryAccountId: '7', paymentMethodId: 3, isPending: false }

        it('envía los datos del cheque y las cuotas solo con su medio', () => {
            const extras = { checkNumber: '77', checkBankId: 2, checkDueDate: '2027-01-30', installments: 3 }
            expect(paymentOf({ ...base, ...extras, method: 'CHECK', amount: 500 })).toEqual({
                method: 'CHECK', amount: 500, treasury_account_id: '7', payment_method_id: 3, is_pending: false,
                check_number: '77', check_bank_id: 2, check_due_date: '2027-01-30',
            })
            expect(paymentOf({ ...base, ...extras, method: 'CREDIT_CARD', amount: 500 })).toEqual({
                method: 'CREDIT_CARD', amount: 500, treasury_account_id: '7', payment_method_id: 3, is_pending: false, installments: 3,
            })
        })

        it('envía cada parte de un pago con varios medios', () => {
            const payments = [{ ...base, method: 'CASH', amount: 690 }, { ...base, method: 'TRANSFER', amount: 500, paymentMethodId: 4 }]
            expect(paymentOf({ ...base, method: 'TRANSFER', amount: 1190, payments })).toEqual({
                payments: [
                    { method: 'CASH', amount: 690, treasury_account_id: '7', payment_method_id: 3, is_pending: false },
                    { method: 'TRANSFER', amount: 500, treasury_account_id: '7', payment_method_id: 4, is_pending: false },
                ],
            })
        })

        it('sin monto no envía pago', () => {
            expect(paymentOf({ ...base, method: 'CASH', amount: 0 })).toBeNull()
            expect(paymentOf({ ...base, method: null, amount: 0, payments: [] })).toBeNull()
        })
    })
})
