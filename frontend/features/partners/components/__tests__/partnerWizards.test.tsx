import React from "react"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { PartnerContributionWizard } from "../PartnerContributionWizard"
import { PartnerWithdrawalWizard } from "../PartnerWithdrawalWizard"

const m = vi.hoisted(() => ({
    none: [] as never[],
    goods: vi.fn(),
    cash: vi.fn(),
    asset: { warehouseId: "4", productId: "7", quantity: "2", uomId: "5", unitCost: "5000", date: "2026-12-29", description: "" },
}))

// Solo se prueba lo que se envía: el asistente real queda reducido a sus pasos y al botón final.
vi.mock("@/components/shared", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/components/shared")>()),
    GenericWizard: ({ steps, onComplete }: { steps: { id: string; component: React.ReactNode }[]; onComplete: () => void }) => (
        <div>
            {steps.map((s) => <div key={s.id}>{s.component}</div>)}
            <button onClick={onComplete}>Confirmar</button>
        </div>
    ),
    PeriodValidationDateInput: () => null,
}))
vi.mock("@/features/contacts", () => ({ usePartners: () => ({ partners: m.none }), netEquityPercentages: () => new Map() }))
vi.mock("@/features/settings", () => ({ useTreasuryAccounts: () => ({ data: m.none }) }))
vi.mock("@/components/selectors/ProductSelector", () => ({ ProductSelector: () => null }))
vi.mock("../../hooks/usePartnerAssets", () => ({ usePartnerWarehouses: () => ({ data: m.none }) }))
vi.mock("../../hooks/usePartnerMutations", () => ({
    usePartnerMutations: () => ({ createTransaction: { mutateAsync: m.cash }, recordGoodsMovement: { mutateAsync: m.goods } }),
}))
vi.mock("../../hooks/usePartnerAssetEntry", () => ({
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

describe("socios en efectivo", () => {
    const confirm = () => act(async () => fireEvent.click(screen.getByText("Confirmar")))
    const type = (placeholder: string | RegExp, value: string) => fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } })

    it("el aporte envía el importe y la referencia", async () => {
        render(<PartnerContributionWizard open onOpenChange={vi.fn()} initialPartnerId="9" />)
        type("0", "2500")
        type(/^Ej:/, "Aporte inicial")
        await confirm()
        expect(m.cash).toHaveBeenCalledWith({
            contactId: 9, data: expect.objectContaining({ transaction_type: "CAPITAL_CASH", amount: 2500, description: "Aporte inicial" }) as unknown,
        })
    })

    it("el pago del capital pendiente trae el importe fijo", async () => {
        render(<PartnerContributionWizard open onOpenChange={vi.fn()} initialPartnerId="9" initialAmount="1500" lockAmount />)
        expect(screen.getByPlaceholderText("0")).toBeDisabled()
        await confirm()
        expect(m.cash).toHaveBeenCalledWith({
            contactId: 9, data: expect.objectContaining({ amount: 1500, description: "Pago de capital pendiente" }) as unknown,
        })
    })

    it("un aporte sin importe no se envía", async () => {
        render(<PartnerContributionWizard open onOpenChange={vi.fn()} initialPartnerId="9" />)
        await confirm()
        expect(m.cash).not.toHaveBeenCalled()
    })

    it("el retiro sin referencia lleva la glosa por defecto", async () => {
        const onOpenChange = vi.fn()
        render(<PartnerWithdrawalWizard open onOpenChange={onOpenChange} initialPartnerId="9" />)
        type("0", "800")
        await confirm()
        expect(m.cash).toHaveBeenCalledWith({
            contactId: 9, data: expect.objectContaining({ transaction_type: "PROV_WITHDRAWAL", amount: 800, description: "Retiro Provisorio de Utilidades" }) as unknown,
        })
        expect(onOpenChange).toHaveBeenCalledWith(false)
    })
})
