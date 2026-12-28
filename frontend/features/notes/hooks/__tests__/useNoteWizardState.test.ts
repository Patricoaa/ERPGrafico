import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import type { NoteLineItem, NoteWizardSourceDocument } from '../../types'
import { notePaymentError } from '../notePayment'
import { useNoteWizardState } from '../useNoteWizardState'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const line = (over: Partial<NoteLineItem> = {}): NoteLineItem => ({
    lineId: 1,
    productId: 10,
    productName: 'Producto',
    originalQuantity: 5,
    noteQuantity: 0,
    noteUnitPrice: 1000,
    taxAmountPerUnit: 190,
    createsStockMove: true,
    ...over,
})

const source = (): NoteWizardSourceDocument => ({
    label: 'FACTURA 1',
    mode: 'sales',
    isExempt: false,
    originalTotal: 5950,
    lines: [line()],
})

const setup = () =>
    renderHook(() =>
        useNoteWizardState({
            open: true,
            initialType: 'NOTA_CREDITO',
            allowTypeChange: false,
            features: { logistics: true, manufacturing: false, reviewStep: false },
            serverDateString: '2026-11-19',
            fetchSource: async () => source(),
        }),
    )

describe('useNoteWizardState navigation', () => {
    it('no avanza desde "items" sin cantidades seleccionadas', async () => {
        const { result } = setup()
        await waitFor(() => expect(result.current.initializing).toBe(false))

        await act(async () => { await result.current.handleNext() })

        expect(result.current.currentStepId).toBe('items')
    })

    it('avanza al siguiente paso con una cantidad válida y agrega logística', async () => {
        const { result } = setup()
        await waitFor(() => expect(result.current.initializing).toBe(false))

        act(() => result.current.setLines(result.current.lines.map(l => ({ ...l, noteQuantity: 2 }))))
        await act(async () => { await result.current.handleNext() })

        expect(result.current.stepsSequence).toEqual(['items', 'registration', 'logistics', 'payment'])
        expect(result.current.currentStepId).toBe('registration')
    })

    it('goToStep permite retroceder pero no saltar más de un paso', async () => {
        const { result } = setup()
        await waitFor(() => expect(result.current.initializing).toBe(false))
        act(() => result.current.setLines(result.current.lines.map(l => ({ ...l, noteQuantity: 2 }))))

        act(() => result.current.goToStep(3)) // salto largo: ignorado
        expect(result.current.currentStepId).toBe('items')

        act(() => result.current.goToStep(1)) // un paso adelante con items válidos
        expect(result.current.currentStepId).toBe('registration')

        act(() => result.current.goToStep(0)) // retroceso libre
        expect(result.current.currentStepId).toBe('items')
    })

    it('sin documento del SII el registro pide elegirlo, no un adjunto que no está en pantalla', async () => {
        const { result } = setup()
        await waitFor(() => expect(result.current.initializing).toBe(false))
        act(() => result.current.setLines(result.current.lines.map(l => ({ ...l, noteQuantity: 2 }))))
        await act(async () => { await result.current.handleNext() })
        expect(result.current.currentStepId).toBe('registration')
        const error = vi.spyOn(toast, 'error')

        await act(async () => { await result.current.handleNext() })
        expect(error).toHaveBeenLastCalledWith('Elija el documento del SII o indique que lo emitirá después.')

        act(() => result.current.setRegistration(prev => ({ ...prev, pickedFiscalMatchId: 9 })))
        act(() => result.current.setIsPeriodValid(false))
        await act(async () => { await result.current.handleNext() })
        expect(result.current.currentStepId).toBe('registration')

        act(() => result.current.setIsPeriodValid(true))
        await act(async () => { await result.current.handleNext() })
        expect(result.current.currentStepId).toBe('logistics')
    })

    it('el documento va justo después de los productos, también con fabricación', async () => {
        const { result } = renderHook(() =>
            useNoteWizardState({
                open: true,
                initialType: 'NOTA_DEBITO',
                allowTypeChange: false,
                features: { logistics: true, manufacturing: true, reviewStep: false },
                serverDateString: '2026-11-19',
                fetchSource: async () => ({
                    ...source(),
                    lines: [line({ productType: 'MANUFACTURABLE', hasBom: false, noteQuantity: 1 })],
                }),
            }),
        )
        await waitFor(() => expect(result.current.initializing).toBe(false))

        expect(result.current.stepsSequence).toEqual(['items', 'registration', 'manufacturing', 'logistics', 'payment'])
    })

    it('goToStep hacia adelante respeta la validación del paso actual', async () => {
        const { result } = setup()
        await waitFor(() => expect(result.current.initializing).toBe(false))

        act(() => result.current.goToStep(1)) // sin cantidades
        expect(result.current.currentStepId).toBe('items')
    })

    it('conserva lo ingresado y no vuelve a pedir el documento al ocultar y mostrar (pestaña)', async () => {
        const fetchSource = vi.fn(async () => source())
        const { result, rerender } = renderHook(
            ({ open }) => useNoteWizardState({
                open,
                initialType: 'NOTA_CREDITO',
                allowTypeChange: false,
                features: { logistics: true, manufacturing: false, reviewStep: false },
                serverDateString: '2026-11-19',
                fetchSource,
            }),
            { initialProps: { open: true } },
        )
        await waitFor(() => expect(result.current.initializing).toBe(false))
        act(() => result.current.setLines(result.current.lines.map(l => ({ ...l, noteQuantity: 3 }))))

        rerender({ open: false })
        rerender({ open: true })

        expect(fetchSource).toHaveBeenCalledTimes(1)
        expect(result.current.lines[0].noteQuantity).toBe(3)
    })

    it('omite el paso de logística en Nota de Crédito para fabricables sin stock', async () => {
        const { result } = renderHook(() =>
            useNoteWizardState({
                open: true,
                initialType: 'NOTA_CREDITO',
                allowTypeChange: false,
                features: { logistics: true, manufacturing: false, reviewStep: false },
                serverDateString: '2026-11-19',
                fetchSource: async () => ({
                    ...source(),
                    lines: [line({
                        productType: 'MANUFACTURABLE',
                        trackInventory: false,
                        hasBom: true,
                        allowsImmediateDelivery: true,
                        createsStockMove: false,
                    })],
                }),
            }),
        )
        await waitFor(() => expect(result.current.initializing).toBe(false))

        act(() => result.current.setLines(result.current.lines.map(l => ({ ...l, noteQuantity: 2 }))))

        expect(result.current.stepsSequence).toEqual(['items', 'registration', 'payment'])
    })

    it('mantiene logística en Nota de Débito para fabricable express sin stock', async () => {
        const { result } = renderHook(() =>
            useNoteWizardState({
                open: true,
                initialType: 'NOTA_DEBITO',
                allowTypeChange: false,
                features: { logistics: true, manufacturing: false, reviewStep: false },
                serverDateString: '2026-11-19',
                fetchSource: async () => ({
                    ...source(),
                    lines: [line({
                        productType: 'MANUFACTURABLE',
                        trackInventory: false,
                        hasBom: true,
                        allowsImmediateDelivery: true,
                        createsStockMove: false,
                    })],
                }),
            }),
        )
        await waitFor(() => expect(result.current.initializing).toBe(false))

        act(() => result.current.setLines(result.current.lines.map(l => ({ ...l, noteQuantity: 1 }))))

        expect(result.current.stepsSequence).toEqual(['items', 'registration', 'logistics', 'payment'])
    })

    it('en compras suma el IVA de cada línea: una línea exenta no lo paga', async () => {
        const { result } = renderHook(() =>
            useNoteWizardState({
                open: true,
                initialType: 'NOTA_DEBITO',
                allowTypeChange: false,
                features: { logistics: true, manufacturing: true, reviewStep: false },
                serverDateString: '2026-11-19',
                fetchSource: async () => ({
                    ...source(),
                    mode: 'purchase',
                    lines: [
                        line({ productType: 'MANUFACTURABLE' }),
                        line({ lineId: 2, noteUnitPrice: 500, taxAmountPerUnit: 0 }),
                    ],
                }),
            }),
        )
        await waitFor(() => expect(result.current.initializing).toBe(false))

        act(() => result.current.setLines(result.current.lines.map(l => ({ ...l, noteQuantity: 1 }))))

        expect(result.current).toMatchObject({ mode: 'purchase', totalNet: 1500, totalTax: 190, total: 1690 })
        expect(result.current.stepsSequence).not.toContain('manufacturing')
    })

    describe('pago', () => {
        const ready = async () => {
            const { result } = setup()
            await waitFor(() => expect(result.current.initializing).toBe(false))
            act(() => result.current.setLines(result.current.lines.map(l => ({ ...l, noteQuantity: 2 }))))
            return result
        }
        const cash = { method: 'CASH' as const, amount: 1000, treasuryAccountId: '7', paymentMethodId: 3 }

        it('parte del total y conserva un pago parcial', async () => {
            const result = await ready()
            expect(result.current.payment).toMatchObject({ method: null, amount: 2380 })

            act(() => result.current.setPayment(cash))
            expect(result.current.buildPayload().payment).toMatchObject({ method: 'CASH', amount: 1000 })
        })

        it('si cambian las líneas, el monto vuelve al nuevo total', async () => {
            const result = await ready()
            act(() => result.current.setPayment({ ...cash, payments: [cash] }))
            act(() => result.current.setLines(result.current.lines.map(l => ({ ...l, noteQuantity: 1 }))))

            expect(result.current.payment.amount).toBe(1190)
            expect(result.current.payment.payments).toBeUndefined()
        })
    })

    it.each([
        [{ method: 'CHECK' as const, amount: 500 }, 'Ingrese el número del cheque.'],
        [{ method: 'CHECK' as const, amount: 500, checkNumber: '77' }, 'Seleccione el banco del cheque.'],
        [{ method: 'CASH' as const, amount: 500, treasuryAccountId: null }, 'Seleccione la cuenta del pago.'],
        [{ method: 'CHECK' as const, amount: 0 }, null],
        [{ method: null, amount: 500 }, null],
        [{ method: 'CHECK' as const, amount: 500, checkNumber: '77', checkBankId: 1 }, null],
    ])('valida los datos del pago %#', (over, expected) => {
        const base = { treasuryAccountId: '7', paymentMethodId: 3 }
        expect(notePaymentError({ ...base, ...over })).toBe(expected)
        if (over.method) {
            const part = { ...base, ...over, method: over.method }
            expect(notePaymentError({ ...base, method: 'CASH', amount: 500, payments: [part] })).toBe(expected)
        }
    })
})
