import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NoteRegistrationStep } from '../steps'

const m = vi.hoisted(() => ({ props: null as Record<string, unknown> | null }))

vi.mock('@/components/shared', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/components/shared')>()),
    DteRegistrationPanel: (props: Record<string, unknown>) => {
        m.props = props
        return null
    },
}))

describe('NoteRegistrationStep', () => {
    beforeEach(() => { m.props = null })

    it.each([
        ['NOTA_CREDITO', 'sale', 61],
        ['NOTA_DEBITO', 'sale', 56],
        ['NOTA_CREDITO', 'purchase', 61],
        ['NOTA_DEBITO', 'purchase', 56],
    ] as const)('%s de %s busca documentos %i, nunca los de la factura origen', (noteType, direction, code) => {
        render(
            <NoteRegistrationStep
                noteType={noteType}
                direction={direction}
                data={{ documentNumber: '', documentDate: '2026-12-27', isPending: false, attachment: null }}
                setData={() => {}}
                counterpartyRut="76.123.456-7"
                total={1190}
            />,
        )

        expect(m.props?.direction).toBe(direction)
        expect(m.props?.fiscalMatchContext).toEqual({ sii_code: code, counterparty_rut: '76.123.456-7', amount: 1190 })
        expect(m.props?.invoiceId).toBeUndefined()
    })
})
