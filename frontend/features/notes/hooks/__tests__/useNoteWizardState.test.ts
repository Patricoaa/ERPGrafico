import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import type { NoteLineItem, NoteWizardSourceDocument } from '../../types'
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

        expect(result.current.stepsSequence).toEqual(['items', 'logistics', 'registration', 'payment'])
        expect(result.current.currentStepId).toBe('logistics')
    })

    it('goToStep permite retroceder pero no saltar más de un paso', async () => {
        const { result } = setup()
        await waitFor(() => expect(result.current.initializing).toBe(false))
        act(() => result.current.setLines(result.current.lines.map(l => ({ ...l, noteQuantity: 2 }))))

        act(() => result.current.goToStep(3)) // salto largo: ignorado
        expect(result.current.currentStepId).toBe('items')

        act(() => result.current.goToStep(1)) // un paso adelante con items válidos
        expect(result.current.currentStepId).toBe('logistics')

        act(() => result.current.goToStep(0)) // retroceso libre
        expect(result.current.currentStepId).toBe('items')
    })

    it('sin documento del SII el registro pide elegirlo, no un adjunto que no está en pantalla', async () => {
        const { result } = setup()
        await waitFor(() => expect(result.current.initializing).toBe(false))
        act(() => result.current.setLines(result.current.lines.map(l => ({ ...l, noteQuantity: 2 }))))
        while (result.current.currentStepId !== 'registration') {
            await act(async () => { await result.current.handleNext() })
            if (result.current.currentStepId === 'logistics') act(() => result.current.setLogisticsData({} as never))
        }
        const error = vi.spyOn(toast, 'error')

        await act(async () => { await result.current.handleNext() })
        expect(error).toHaveBeenLastCalledWith('Elija el documento del SII o indique que lo emitirá después.')

        act(() => result.current.setRegistration(prev => ({ ...prev, pickedFiscalMatchId: 9 })))
        act(() => result.current.setIsPeriodValid(false))
        await act(async () => { await result.current.handleNext() })
        expect(result.current.currentStepId).toBe('registration')

        act(() => result.current.setIsPeriodValid(true))
        await act(async () => { await result.current.handleNext() })
        expect(result.current.currentStepId).toBe('payment')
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

        expect(result.current.stepsSequence).toEqual(['items', 'logistics', 'registration', 'payment'])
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
})
