import { describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import { PricingRuleDrawer } from "../PricingRuleDrawer"

vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ multiplier: 1.19, rate: 19 }) }))
vi.mock("../../../hooks/useUoMs", () => ({ useUoMs: () => ({ uoms: [], isUoMsLoading: false }) }))
vi.mock("../../../hooks/usePricingRuleMutations", () => ({ usePricingRuleMutations: () => ({ savePricingRule: vi.fn() }) }))
vi.mock("../../../hooks/useProductSearch", () => ({ useSingleProduct: () => ({ product: null }) }))
vi.mock("@/components/selectors/ProductSelector", () => ({ ProductSelector: () => null }))
vi.mock("@/features/comments", () => ({ EntitySidebar: () => null }))
vi.mock("next/navigation", () => ({
    usePathname: () => "/inventory/pricing-rules",
    useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
    useSearchParams: () => new URLSearchParams(),
}))
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver

describe("PricingRuleDrawer", () => {
    it("el drawer no edita BASE", () => {
        render(
            <PricingRuleDrawer open onOpenChange={vi.fn()}
                initialData={{ id: 9, name: "Precio base", layer: "BASE", product: 4, rule_type: "FIXED" }} />,
        )
        expect(screen.getByText(/El precio base se edita en la ficha del producto/)).toBeTruthy()
        expect(screen.queryByRole("group", { name: /Precio \(Bruto\)/ })).toBeNull()
    })

    it("un ajuste se edita con los campos compartidos", () => {
        render(
            <PricingRuleDrawer open onOpenChange={vi.fn()}
                initialData={{ id: 10, name: "Mayorista", layer: "ADJUSTMENT", product: 4, rule_type: "FIXED", fixed_price_gross: "1200" }} />,
        )
        expect(screen.queryByText(/El precio base se edita en la ficha del producto/)).toBeNull()
        expect(screen.getByRole("group", { name: /Precio \(Bruto\)/ })).toBeTruthy()
    })
})
