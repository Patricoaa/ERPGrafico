import { describe, expect, it } from 'vitest'
import type { Product } from '../../types'
import { findProductByCode } from '../findProductByCode'

const product = (id: number, code: string | null, internal_code: string | null) =>
    ({ id, code, internal_code }) as unknown as Product

describe('findProductByCode', () => {
    it('ignora productos con código nulo en vez de fallar', () => {
        const list = [product(1, null, 'PT-0017'), product(2, 'SRV-119', 'SRV-0004')]
        expect(findProductByCode(list, 'srv-119')?.id).toBe(2)
    })

    it('coincide por código interno', () => {
        expect(findProductByCode([product(1, null, 'PT-0017')], ' PT-0017 ')?.id).toBe(1)
    })

    it('sin coincidencia devuelve undefined', () => {
        expect(findProductByCode([product(1, null, null)], 'X')).toBeUndefined()
        expect(findProductByCode([product(1, 'A', 'B')], '')).toBeUndefined()
    })

    it('coincide por cualquiera de sus códigos de barras, antes que por SKU', () => {
        const scanned = { ...product(2, null, 'P-2'), barcodes: [{ code: '111', description: '' }, { code: 'ABC-9', description: '' }] }
        const list = [product(1, 'abc-9', 'P-1'), scanned]
        expect(findProductByCode(list, 'abc-9')?.id).toBe(2)
    })
})
