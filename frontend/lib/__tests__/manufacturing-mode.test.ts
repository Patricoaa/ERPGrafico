import { describe, expect, it } from "vitest"
import { manufacturableBlockReason, manufacturingModeOf } from "../manufacturing-mode"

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

    it("stocked Advanced needs finished stock", () => {
        expect(manufacturableBlockReason({ ...advanced, track_inventory: true, qty_available: 0 })).toBe("Sin stock disponible")
        expect(manufacturableBlockReason({ ...advanced, track_inventory: true, qty_available: 2 })).toBeNull()
    })

    it("on-demand Advanced is never blocked, even without components", () => {
        expect(manufacturableBlockReason({ ...advanced, has_bom: true, manufacturable_quantity: 0 })).toBeNull()
    })

    it("non-manufacturables are not judged here", () => {
        expect(manufacturableBlockReason({ product_type: "STORABLE", qty_available: 0 })).toBeNull()
    })
})
