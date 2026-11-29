import { describe, it, expect } from 'vitest'
import { getAction, getPrice } from '../productCardModel'
import type { BaseProduct } from '../../types'

const base = (over: Partial<BaseProduct>): BaseProduct => ({
    id: 1,
    name: 'Producto',
    ...over,
} as BaseProduct)

describe('getPrice (ADR-0151/0163: muestra el bruto de lista de la API sin convertir)', () => {
    it('fijo lee list_price_gross', () => {
        const price = getPrice(base({ price_mode: 'FIXED', list_price_gross: '1450', list_price_net: '1218' }))
        expect(price).toMatchObject({ kind: 'fixed', gross: 1450 })
    })

    it('plantilla con variantes usa min_variant_price_gross', () => {
        const price = getPrice(base({
            has_variants: true,
            price_mode: 'FIXED',
            list_price_gross: '1000',
            min_variant_price: '1723',
            min_variant_price_gross: '2050',
        }))
        expect(price).toMatchObject({ kind: 'from', gross: 2050 })
    })

    it('sin bruto de lista muestra 0', () => {
        expect(getPrice(base({ list_price_gross: null }))).toMatchObject({ kind: 'fixed', gross: 0 })
    })

    it('OPEN es precio abierto y se configura', () => {
        const product = base({ price_mode: 'OPEN', list_price_gross: null })
        expect(getPrice(product)).toMatchObject({ kind: 'dynamic', gross: null })
        expect(getAction(product, { isDisabled: false })).toBe('configure')
    })
})
