import { describe, expect, it, vi } from "vitest"
import type React from "react"
import { pricingRuleActionItems } from "../pricingRuleActions"
import type { PricingRule } from "../hooks/usePricingRules"

const rule = (active: boolean) => ({ id: 7, name: "Mayorista", active } as PricingRule)

function labelsOf(active: boolean) {
    const ctx = { onEdit: vi.fn(), onToggleActive: vi.fn() }
    const items = pricingRuleActionItems(rule(active), ctx)
    return { ctx, items, keys: items.map((a) => ("action" in a ? a.action : "separator")) }
}

describe("pricingRuleActions — las reglas se desactivan, no se borran", () => {
    it("no ofrece eliminar (el backend responde 405 a DELETE)", () => {
        expect(labelsOf(true).keys).not.toContain("delete")
        expect(labelsOf(false).keys).not.toContain("delete")
    })

    it("una regla activa ofrece Desactivar y la entrega a onToggleActive", () => {
        const { ctx, items } = labelsOf(true)
        const toggle = items[1]
        expect(toggle).toMatchObject({ action: "archive", label: "Desactivar" })
        if ("action" in toggle) toggle.onClick({} as React.MouseEvent)
        expect(ctx.onToggleActive).toHaveBeenCalledWith(expect.objectContaining({ id: 7, active: true }))
    })

    it("una regla inactiva ofrece Reactivar", () => {
        expect(labelsOf(false).items[1]).toMatchObject({ action: "restore", label: "Reactivar" })
    })
})
