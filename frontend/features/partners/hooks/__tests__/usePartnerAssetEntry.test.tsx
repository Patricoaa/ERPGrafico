import { act, renderHook } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { usePartnerAssetEntry } from "../usePartnerAssetEntry"

const m = vi.hoisted(() => ({
    product: { id: 7, cost_price: "10", uom: 1, uom_category: "3" },
    uoms: [{ id: 1, name: "Hoja", ratio: 1 }, { id: 2, name: "Resma", ratio: 500 }],
}))
vi.mock("../usePartnerAssets", () => ({
    usePartnerAssetProduct: () => ({ data: m.product, isError: false }),
    usePartnerAssetUoms: () => ({ data: m.uoms }),
}))

describe("usePartnerAssetEntry", () => {
    it("lleva el valor unitario a la unidad elegida y de vuelta", () => {
        const { result } = renderHook(() => usePartnerAssetEntry())
        act(() => result.current.setAssetData((prev) => ({ ...prev, productId: "7" })))
        expect(result.current.assetData).toMatchObject({ uomId: "1", unitCost: "10" })

        act(() => result.current.setUom("2"))
        expect(result.current.assetData).toMatchObject({ uomId: "2", unitCost: "5000" })

        act(() => result.current.setUom("1"))
        expect(result.current.assetData).toMatchObject({ uomId: "1", unitCost: "10" })
    })
})
