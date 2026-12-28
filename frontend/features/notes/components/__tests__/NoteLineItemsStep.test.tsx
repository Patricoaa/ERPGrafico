import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { NoteLineItem } from '../../types'
import { NoteLineItemsStep } from '../steps'

const line = (over: Partial<NoteLineItem> = {}): NoteLineItem => ({
    lineId: 1, productId: 10, productName: 'Diseño', originalQuantity: 1, noteQuantity: 0,
    noteUnitPrice: 1000, taxRate: 19, taxAmountPerUnit: 190, reason: '', ...over,
})

function Host({ source, onChange }: { source: NoteLineItem; onChange: (l: NoteLineItem[]) => void }) {
    const [selected, setSelected] = useState<NoteLineItem[]>([{ ...source, noteQuantity: 1 }])
    return (
        <NoteLineItemsStep
            selectionMode="select"
            noteType="NOTA_DEBITO"
            lines={[source]}
            selectedLines={selected}
            onLinesChange={(l) => { setSelected(l); onChange(l) }}
        />
    )
}

const editPrice = (source: NoteLineItem, value: string) => {
    const onChange = vi.fn()
    render(<Host source={source} onChange={onChange} />)
    const input = screen.getAllByLabelText('Precio de nota — Diseño')[0]
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value } })
    fireEvent.blur(input)
    const [changed] = onChange.mock.lastCall?.[0] as NoteLineItem[]
    return changed
}

describe('NoteLineItemsStep', () => {
    it('recalcula el IVA por unidad al editar el precio', () => {
        expect(editPrice(line(), '2000')).toMatchObject({ noteUnitPrice: 2000, taxAmountPerUnit: 380 })
    })

    it('una línea sin IVA sigue sin IVA al editar el precio', () => {
        expect(editPrice(line({ taxRate: 0, taxAmountPerUnit: 0 }), '2000'))
            .toMatchObject({ noteUnitPrice: 2000, taxAmountPerUnit: 0 })
    })
})
