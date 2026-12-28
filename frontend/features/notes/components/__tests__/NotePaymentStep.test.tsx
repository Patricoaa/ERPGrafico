import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { NoteType, NoteWizardMode } from '../../types'
import { NotePaymentStep } from '../steps'

const method = (id: number, method_type: string) => ({
    id, name: method_type, method_type, allow_for_sales: true, allow_for_purchases: true, is_active: true,
    treasury_account: 5, treasury_account_name: 'Cuenta', is_terminal_integration: false, linked_terminal_device: null,
})
const methods = [method(1, 'CASH'), method(2, 'TRANSFER'), method(3, 'CHECK'), method(4, 'CREDIT_CARD')]

vi.mock('@/hooks/useAllowedPaymentMethods', () => ({ useAllowedPaymentMethods: () => ({ methods, loading: false }) }))
vi.mock('@/features/treasury/hooks/useMasterData', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/treasury/hooks/useMasterData')>()),
    useBanks: () => ({ banks: [] }),
}))

const renderStep = (mode: NoteWizardMode, noteType: NoteType) => render(
    <NotePaymentStep
        mode={mode}
        noteType={noteType}
        total={1190}
        paymentData={{ method: null, amount: 1190, treasuryAccountId: null, paymentMethodId: null }}
        setPaymentData={() => {}}
    />,
)

describe('NotePaymentStep', () => {
    it('no ofrece «Saldo a Favor» en una NC de compra: es saldo de clientes', () => {
        renderStep('purchase', 'NOTA_CREDITO')
        expect(screen.getByText('Transferencia')).toBeInTheDocument()
        expect(screen.queryByText('Saldo a Favor')).not.toBeInTheDocument()
    })

    it.each([
        ['purchase', 'NOTA_DEBITO', ['Cheque', 'T. Crédito'], []],
        // Un reembolso no es un cargo de la tarjeta propia.
        ['purchase', 'NOTA_CREDITO', ['Cheque'], ['T. Crédito']],
        ['sales', 'NOTA_DEBITO', ['Cheque'], ['T. Crédito']],
        // El cheque de ventas es el recibido en cartera: con él no se puede devolver dinero.
        ['sales', 'NOTA_CREDITO', ['Efectivo'], ['Cheque', 'T. Crédito']],
    ] as const)('%s / %s ofrece los medios que el servidor puede registrar', (mode, noteType, shown, hidden) => {
        renderStep(mode, noteType)
        shown.forEach(label => expect(screen.getByText(label)).toBeInTheDocument())
        hidden.forEach(label => expect(screen.queryByText(label)).not.toBeInTheDocument())
    })
})
