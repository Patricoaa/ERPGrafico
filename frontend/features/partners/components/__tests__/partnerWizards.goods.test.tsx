import React from "react"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { PartnerContributionWizard } from "../PartnerContributionWizard"
import { PartnerWithdrawalWizard } from "../PartnerWithdrawalWizard"

const m = vi.hoisted(() => ({
    none: [] as never[],
    goods: vi.fn(),
    asset: { warehouseId: "4", productId: "7", quantity: "2", uomId: "5", unitCost: "5000", date: "2026-12-29", description: "" },
}))

// Solo se prueba lo que se envía: el asistente real queda reducido a sus pasos y al botón final.
vi.mock("@/components/shared", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/components/shared")>()),
    GenericWizard: ({ steps, onComplete }: { steps: { id: string; component: React.ReactNode }[]; onComplete: () => void }) => (
        <div>
            {steps.filter((s) => s.id === "method").map((s) => <div key={s.id}>{s.component}</div>)}
            <button onClick={onComplete}>Confirmar</button>
        </div>
    ),
}))
vi.mock("@/features/contacts", () => ({ usePartners: () => ({ partners: m.none }), netEquityPercentages: () => new Map() }))
vi.mock("@/features/settings", () => ({ useTreasuryAccounts: () => ({ data: m.none }) }))
vi.mock("@/components/selectors/ProductSelector", () => ({ ProductSelector: () => null }))
vi.mock("../../hooks", () => ({
    useOnOpen: () => undefined,
    usePartnerWarehouses: () => ({ data: m.none }),
    usePartnerMutations: () => ({ createTransaction: {}, recordGoodsMovement: { mutateAsync: m.goods } }),
    usePartnerAssetEntry: () => ({ assetData: m.asset, setAssetData: vi.fn(), setUom: vi.fn(), productDetails: null, productUoMs: m.none, reset: vi.fn() }),
}))

const submitGoods = async () => {
    fireEvent.click(screen.getByText(/Bienes/))
    await act(async () => fireEvent.click(screen.getByText("Confirmar")))
}
const base = { product_id: 7, warehouse_id: 4, quantity: 2, uom_id: 5, description: "" }

beforeEach(() => vi.clearAllMocks())

describe("socios en bienes", () => {
    it("el aporte envía el valor acordado en la unidad elegida", async () => {
        render(<PartnerContributionWizard open onOpenChange={vi.fn()} initialPartnerId="9" />)
        await submitGoods()
        expect(m.goods).toHaveBeenCalledWith({ contactId: 9, data: { ...base, direction: "CONTRIBUTION", unit_cost: 5000 } })
    })

    it("el retiro envía la cantidad en positivo y sin valor", async () => {
        render(<PartnerWithdrawalWizard open onOpenChange={vi.fn()} initialPartnerId="9" />)
        await submitGoods()
        expect(m.goods).toHaveBeenCalledWith({ contactId: 9, data: { ...base, direction: "WITHDRAWAL" } })
    })
})
