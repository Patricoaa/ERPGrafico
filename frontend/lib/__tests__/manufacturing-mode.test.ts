import { describe, expect, it } from "vitest"
import { blocksImmediateDispatch, hasOwnSpecs, lineFulfillmentMode, manufacturableBlockReason, manufacturingModeOf } from "../manufacturing-mode"

describe("manufacturingModeOf (#402)", () => {
    it("Express when allows_immediate_delivery is on", () => {
        expect(manufacturingModeOf({ product_type: "MANUFACTURABLE", allows_immediate_delivery: true })).toBe("EXPRESS")
    })

    it("Advanced otherwise: there is no Simple mode", () => {
        expect(manufacturingModeOf({ product_type: "MANUFACTURABLE" })).toBe("ADVANCED")
        expect(manufacturingModeOf({ product_type: "MANUFACTURABLE", allows_immediate_delivery: false })).toBe("ADVANCED")
    })

    it("allows_immediate_delivery makes it EXPRESS", () => {
        expect(manufacturingModeOf({ product_type: "MANUFACTURABLE", allows_immediate_delivery: true })).toBe("EXPRESS")
    })

    it("a line without product_type is not manufacturable", () => {
        expect(manufacturingModeOf({ allows_immediate_delivery: true })).toBeNull()
        expect(manufacturingModeOf({})).toBeNull()
    })

    it("other types are never manufacturable, whatever stale flags they carry", () => {
        expect(manufacturingModeOf({ product_type: "SERVICE", allows_immediate_delivery: true })).toBeNull()
    })
})

describe("manufacturableBlockReason", () => {
    const express = { product_type: "MANUFACTURABLE", allows_immediate_delivery: true }
    const advanced = { product_type: "MANUFACTURABLE" }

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
    const quickProduct = { product_type: "MANUFACTURABLE", allows_immediate_delivery: true }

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

describe("blocksImmediateDispatch (ADR-0204)", () => {
    const stock = { product_type: "MANUFACTURABLE", allows_immediate_delivery: false, track_inventory: true }
    it("blocks workshop lines and stock lines short of stock; quick lines never", () => {
        expect(blocksImmediateDispatch({ product_type: "MANUFACTURABLE", allows_immediate_delivery: false })).toBe(true)
        expect(blocksImmediateDispatch({ ...stock, qty: 10, qty_available: 0 })).toBe(true)
        expect(blocksImmediateDispatch({ ...stock, qty: 15, qty_available: 10 })).toBe(true)
        expect(blocksImmediateDispatch({ ...stock, qty: 10, qty_available: 10 })).toBe(false)
        expect(blocksImmediateDispatch({ ...stock, qty: 10 })).toBe(false)
        expect(blocksImmediateDispatch({ product_type: "MANUFACTURABLE", allows_immediate_delivery: true })).toBe(false)
        expect(blocksImmediateDispatch({ product_type: "STORABLE", qty: 5, qty_available: 0 })).toBe(false)
    })
})
