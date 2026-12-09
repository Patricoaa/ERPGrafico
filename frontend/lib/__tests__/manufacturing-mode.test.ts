import { describe, expect, it } from "vitest"
import { hasOwnSpecs, lineFulfillmentMode, manufacturableBlockReason, manufacturingModeOf } from "../manufacturing-mode"

describe("manufacturingModeOf (#402)", () => {
    it("Express when mfg_auto_finalize is on", () => {
        expect(manufacturingModeOf({ product_type: "MANUFACTURABLE", mfg_auto_finalize: true })).toBe("EXPRESS")
    })

    it("Advanced otherwise: there is no Simple mode", () => {
        expect(manufacturingModeOf({ product_type: "MANUFACTURABLE" })).toBe("ADVANCED")
        expect(manufacturingModeOf({ product_type: "MANUFACTURABLE", requires_advanced_manufacturing: false, mfg_auto_finalize: false })).toBe("ADVANCED")
    })

    it("mfg_auto_finalize wins when both flags are on", () => {
        expect(manufacturingModeOf({ product_type: "MANUFACTURABLE", requires_advanced_manufacturing: true, mfg_auto_finalize: true })).toBe("EXPRESS")
    })

    it("recognises lines without product_type by their flags", () => {
        expect(manufacturingModeOf({ requires_advanced_manufacturing: true })).toBe("ADVANCED")
        expect(manufacturingModeOf({ mfg_auto_finalize: true })).toBe("EXPRESS")
        expect(manufacturingModeOf({})).toBeNull()
    })

    it("other types are never manufacturable, whatever stale flags they carry", () => {
        expect(manufacturingModeOf({ product_type: "STORABLE", requires_advanced_manufacturing: true })).toBeNull()
        expect(manufacturingModeOf({ product_type: "SERVICE", mfg_auto_finalize: true })).toBeNull()
    })
})

describe("manufacturableBlockReason", () => {
    const express = { product_type: "MANUFACTURABLE", mfg_auto_finalize: true }
    const advanced = { product_type: "MANUFACTURABLE", requires_advanced_manufacturing: true }

    it("Express needs a BOM and components", () => {
        expect(manufacturableBlockReason({ ...express, has_bom: false })).toMatch(/asignada/)
        expect(manufacturableBlockReason({ ...express, has_bom: true, manufacturable_quantity: 0 })).toMatch(/componentes/)
        expect(manufacturableBlockReason({ ...express, has_bom: true, manufacturable_quantity: 3 })).toBeNull()
    })

    it("stocked Advanced is not blocked without stock: the shortfall is manufactured (ADR-0204 phase 3)", () => {
        expect(manufacturableBlockReason({ ...advanced, track_inventory: true, qty_available: 0 })).toBeNull()
    })

    it("on-demand Advanced is never blocked, even without components", () => {
        expect(manufacturableBlockReason({ ...advanced, has_bom: true, manufacturable_quantity: 0 })).toBeNull()
    })

    it("non-manufacturables are not judged here", () => {
        expect(manufacturableBlockReason({ product_type: "STORABLE", qty_available: 0 })).toBeNull()
    })
})

describe("lineFulfillmentMode (ADR-0204)", () => {
    const quickProduct = { product_type: "MANUFACTURABLE", mfg_auto_finalize: true }

    it("a line of a product that allows it, without stages, is QUICK", () => {
        expect(lineFulfillmentMode(quickProduct)).toBe("QUICK")
    })

    it("Advanced products are always WORKSHOP", () => {
        expect(lineFulfillmentMode({ product_type: "MANUFACTURABLE" })).toBe("WORKSHOP")
    })

    it("the line's own stages win over the product defaults", () => {
        const withDefaults = { ...quickProduct, mfg_enable_press: true }
        expect(lineFulfillmentMode(withDefaults)).toBe("WORKSHOP")
        expect(lineFulfillmentMode({ ...withDefaults, manufacturing_data: { phases: { press: false } } })).toBe("QUICK")
        expect(lineFulfillmentMode({ ...quickProduct, manufacturing_data: { phases: { prepress: true } } })).toBe("WORKSHOP")
    })

    it("workshop planning sends the line to the workshop", () => {
        expect(lineFulfillmentMode({ ...quickProduct, manufacturing_data: { outsourced_draft: [{ product_id: 1 }] } })).toBe("WORKSHOP")
        expect(lineFulfillmentMode({ ...quickProduct, manufacturing_data: { materials_draft: [] } })).toBe("QUICK")
    })

    it("the server snapshot wins and non-manufacturables have no mode", () => {
        expect(lineFulfillmentMode({ ...quickProduct, fulfillment_mode: "WORKSHOP" })).toBe("WORKSHOP")
        expect(lineFulfillmentMode({ product_type: "STORABLE" })).toBeNull()
    })
})

describe("STOCK lines (ADR-0204 phase 3)", () => {
    const stocked = { product_type: "MANUFACTURABLE", track_inventory: true }

    it("a stocked workshop product without own specs ships from stock", () => {
        expect(lineFulfillmentMode(stocked)).toBe("STOCK")
        expect(lineFulfillmentMode({ ...stocked, manufacturing_data: { phases: { press: false } } })).toBe("STOCK")
    })

    it("own specs send it to the workshop", () => {
        expect(lineFulfillmentMode({ ...stocked, manufacturing_data: { design_needed: true } })).toBe("WORKSHOP")
        expect(lineFulfillmentMode({ ...stocked, manufacturing_data: { specifications: { press: "Couché" } } })).toBe("WORKSHOP")
    })

    it("hasOwnSpecs ignores empty texts and stages turned off", () => {
        expect(hasOwnSpecs({ phases: { prepress: false }, specifications: { press: "  " }, design_files: [] })).toBe(false)
        expect(hasOwnSpecs({ design_files: [new File(["x"], "logo.pdf")] })).toBe(true)
        expect(hasOwnSpecs(null)).toBe(false)
    })
})
