import { describe, it, expect } from 'vitest'
import { isPOSProductDisabled, variantBlockReason } from '../product-availability'
import type { Product } from '../../types'

function makeProduct(overrides: Partial<Product>): Product {
    return {
        id: 1,
        code: 'P1',
        name: 'Producto',
        list_price_gross: 119,
        price_mode: 'FIXED',
        product_type: 'STORABLE',
        qty_available: 0,
        ...overrides,
    } as Product
}

describe('isPOSProductDisabled', () => {
    it('una plantilla sin variantes vendibles se bloquea: nunca entra al carrito (#851)', () => {
        expect(isPOSProductDisabled(makeProduct({ product_type: 'SERVICE', has_variants: true, variants_count: 0 }))).toBe(true)
    })

    // ── STORABLE ──────────────────────────────────────────────────────────────
    it('STORABLE con stock disponible queda habilitado', () => {
        expect(isPOSProductDisabled(makeProduct({ product_type: 'STORABLE', qty_available: 5 }))).toBe(false)
    })

    it('STORABLE sin stock queda deshabilitado', () => {
        expect(isPOSProductDisabled(makeProduct({ product_type: 'STORABLE', qty_available: 0 }))).toBe(true)
    })

    // ── MANUFACTURABLE EXPRESS ────────────────────────────────────────────────
    it('MANUFACTURABLE EXPRESS con BOM y componentes disponibles queda habilitado', () => {
        expect(isPOSProductDisabled(makeProduct({
            product_type: 'MANUFACTURABLE',
            allows_immediate_delivery: true,
            has_bom: true,
            manufacturable_quantity: 12535,
            qty_available: 0,
        }))).toBe(false)
    })

    it('MANUFACTURABLE EXPRESS sin BOM queda deshabilitado', () => {
        expect(isPOSProductDisabled(makeProduct({
            product_type: 'MANUFACTURABLE',
            allows_immediate_delivery: true,
            has_bom: false,
        }))).toBe(true)
    })

    it('MANUFACTURABLE EXPRESS con BOM pero sin componentes queda deshabilitado', () => {
        expect(isPOSProductDisabled(makeProduct({
            product_type: 'MANUFACTURABLE',
            allows_immediate_delivery: true,
            has_bom: true,
            manufacturable_quantity: 0,
        }))).toBe(true)
    })

    // ── MANUFACTURABLE ADVANCED + STOCKED ────────────────────────────────────
    it('MANUFACTURABLE ADVANCED STOCKED con stock terminado queda habilitado', () => {
        expect(isPOSProductDisabled(makeProduct({
            product_type: 'MANUFACTURABLE',
            track_inventory: true,
            qty_available: 10,
        }))).toBe(false)
    })

    it('MANUFACTURABLE ADVANCED STOCKED sin stock terminado sigue disponible: el faltante se fabrica (ADR-0204 fase 3)', () => {
        expect(isPOSProductDisabled(makeProduct({
            product_type: 'MANUFACTURABLE',
            track_inventory: true,
            qty_available: 0,
        }))).toBe(false)
    })

    // ── MANUFACTURABLE ADVANCED + ON-DEMAND ──────────────────────────────────
    it('MANUFACTURABLE ADVANCED ON-DEMAND nunca se deshabilita (fabrica contra pedido)', () => {
        expect(isPOSProductDisabled(makeProduct({
            product_type: 'MANUFACTURABLE',
            track_inventory: false,
            qty_available: 0,
        }))).toBe(false)
    })

    it('MANUFACTURABLE ADVANCED ON-DEMAND sin BOM tampoco se deshabilita', () => {
        expect(isPOSProductDisabled(makeProduct({
            product_type: 'MANUFACTURABLE',
            track_inventory: false,
            has_bom: false,
            qty_available: 0,
        }))).toBe(false)
    })

    // ── Plantillas ────────────────────────────────────────────────────────────
    it('plantilla con variantes nunca se deshabilita en la grilla', () => {
        expect(isPOSProductDisabled(makeProduct({
            product_type: 'MANUFACTURABLE',
            has_variants: true,
            track_inventory: true,
            qty_available: 0,
        }))).toBe(false)

        expect(isPOSProductDisabled(makeProduct({
            product_type: 'MANUFACTURABLE',
            has_variants: true,
            allows_immediate_delivery: true,
            has_bom: true,
            manufacturable_quantity: 0,
            qty_available: 0,
        }))).toBe(false)
    })

    // ── Otros tipos ───────────────────────────────────────────────────────────
    it('SERVICE nunca se deshabilita', () => {
        expect(isPOSProductDisabled(makeProduct({ product_type: 'SERVICE' }))).toBe(false)
    })

    it('flags de manufactura ausentes: fail open en vez de deshabilitar el catálogo', () => {
        expect(isPOSProductDisabled(makeProduct({
            product_type: 'MANUFACTURABLE',
            qty_available: 0,
        }))).toBe(false)
    })
})

describe('variantBlockReason', () => {
    const variant = (extra: Partial<Product>) => ({ id: 1, code: 'V', name: 'Variante', ...extra }) as Product
    const workshop = { product_type: 'MANUFACTURABLE', allows_immediate_delivery: false, track_inventory: true, qty_available: 0 }

    it.each([
        ['almacenable con stock', { product_type: 'STORABLE', track_inventory: true, qty_available: 3 }, null],
        ['almacenable sin stock', { product_type: 'STORABLE', track_inventory: true, qty_available: 0 }, 'Sin stock'],
        ['almacenable sin seguimiento', { product_type: 'STORABLE', track_inventory: false, qty_available: 0 }, null],
        ['de taller con insumos', { ...workshop, has_active_bom: true, manufacturable_quantity: 5 }, null],
        ['de taller sin insumos (PRD-60)', { ...workshop, has_active_bom: true, manufacturable_quantity: 0 }, 'Sin insumos'],
        ['de taller sin insumos pero con producto terminado', { ...workshop, has_active_bom: true, manufacturable_quantity: 0, qty_available: 2 }, null],
        ['de taller sin LdM', { ...workshop, has_active_bom: false }, 'Sin LdM'],
        ['LdM solo de servicios', { ...workshop, has_active_bom: true, manufacturable_quantity: null }, null],
        ['servicio', { product_type: 'SERVICE' }, null],
    ])('%s', (_name, extra, expected) => {
        expect(variantBlockReason(variant(extra))).toBe(expected)
    })

    it('se bloquea si el resto del carrito ya consume lo que queda', () => {
        const makeable = variant({ ...workshop, has_active_bom: true, manufacturable_quantity: 5 })
        expect(variantBlockReason(makeable, 0)).toBe('Sin insumos')
        expect(variantBlockReason(makeable, 2)).toBeNull()
        expect(variantBlockReason(variant({ product_type: 'STORABLE', track_inventory: true, qty_available: 3 }), 0)).toBe('Sin stock')
    })
})
