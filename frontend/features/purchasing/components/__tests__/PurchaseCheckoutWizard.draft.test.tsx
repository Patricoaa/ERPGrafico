import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { PurchaseCheckoutWizard } from "../PurchaseCheckoutWizard"
import { purchasingApi } from "../../api/purchasingApi"
import type { PaymentData } from "@/features/treasury"
import type { CheckoutLine, DTEData, PurchaseOrderAPI, ReceiptData } from "../../types"

const supplierStep = vi.hoisted(() => vi.fn())

vi.mock("@/lib/api", () => ({
    default: { get: vi.fn().mockResolvedValue({ data: { results: [] } }), post: vi.fn() },
}))
vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ rate: 19, multiplier: 1.19 }) }))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ dateString: "2026-10-30" }) }))
vi.mock("@/features/documents", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/documents")>(),
    DocumentRelationsTab: () => null,
    useDocumentRelations: () => ({ data: null }),
}))
vi.mock("../checkout/Step0_Supplier", () => ({
    Step0_Supplier: ({ selectedSupplierId }: { selectedSupplierId: string | null }) => {
        supplierStep(selectedSupplierId)
        return <div data-testid="supplier">{selectedSupplierId ?? "none"}</div>
    },
}))
vi.mock("../checkout/Step1_ProductSelection", () => ({
    Step1_ProductSelection: ({ setOrderLines }: { setOrderLines: (change: (lines: CheckoutLine[]) => CheckoutLine[]) => void }) => (
        <div data-testid="products">
            <button type="button" onClick={() => setOrderLines((lines) => lines.map((l) => ({ ...l, unit_cost: 2000 })))}>Subir costo</button>
        </div>
    ),
}))
vi.mock("../checkout/Step2_PurchaseDTE", () => ({
    Step2_PurchaseDTE: ({ dteData, setDteData }: { dteData: DTEData; setDteData: (data: DTEData) => void }) => (
        <button type="button" onClick={() => setDteData({ ...dteData, isPending: true })}>Documento {dteData.type}</button>
    ),
}))
vi.mock("../checkout/Step3_PurchasePayment", () => ({
    Step3_PurchasePayment: ({ paymentData, setPaymentData }: { paymentData: PaymentData; setPaymentData: (data: PaymentData) => void }) => (
        <div data-testid="payment">
            <span>Paga {paymentData.amount} con {paymentData.method ?? "nada"}</span>
            <button type="button" onClick={() => setPaymentData({ ...paymentData, method: "CASH", amount: 500, treasuryAccountId: "3" })}>Abonar 500</button>
        </div>
    ),
}))
vi.mock("../checkout/Step4_Receipt", () => ({
    Step4_Receipt: ({ receiptData }: { receiptData: ReceiptData }) => (
        <div data-testid="receipt">{receiptData.type} en bodega {receiptData.warehouseId ?? "sin elegir"}</div>
    ),
}))

const draft = (overrides: Partial<PurchaseOrderAPI> = {}, unitCost = "1000") => ({
    id: 10, number: "10", display_id: "OC-10", status: "DRAFT", total: "1190",
    supplier: 42, supplier_name: "Arrendador", warehouse: null,
    subscription: 7, subscription_period: "2026-10-01", subscription_invoice_type: "BOLETA",
    lines: [{ id: 1, product: 5, product_name: "Arriendo", quantity: "1", unit_cost: unitCost, uom: null, tax_rate: "19" }],
    ...overrides,
}) as unknown as PurchaseOrderAPI

const onOpenChange = vi.fn()
const renderDraft = () => render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <PurchaseCheckoutWizard open onOpenChange={onOpenChange} orderId={10} orderLines={[]} onComplete={vi.fn()} />
    </QueryClientProvider>,
)
const frame = () => act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))
const next = () => fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))

describe("PurchaseCheckoutWizard with a draft order", () => {
    beforeEach(() => { onOpenChange.mockClear(); supplierStep.mockClear() })

    it("waits for the order before showing the supplier step, then shows its supplier", async () => {
        let resolve: (order: PurchaseOrderAPI) => void = () => {}
        vi.spyOn(purchasingApi, "getOrder").mockReturnValue(new Promise((r) => { resolve = r }))
        renderDraft()
        expect(screen.queryByTestId("supplier")).not.toBeInTheDocument()

        await act(async () => resolve(draft()))
        expect(await screen.findByTestId("supplier")).toHaveTextContent("42")
        // Mounted without a supplier, the step would pick the default one over the order's.
        expect(supplierStep).not.toHaveBeenCalledWith(null)
    })

    it("closes when the order cannot be loaded, so it never creates a second one", async () => {
        vi.spyOn(purchasingApi, "getOrder").mockRejectedValue(new Error("boom"))
        renderDraft()
        await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    })

    it("does not advance with a subscription at zero", async () => {
        vi.spyOn(purchasingApi, "getOrder").mockResolvedValue(draft({}, "0"))
        renderDraft()
        await screen.findByTestId("supplier")
        await frame()
        next()
        await screen.findByTestId("products")
        next()
        await frame()
        expect(screen.getByTestId("products")).toBeInTheDocument()
    })

    it.each([
        ["2026-10-01", "IMMEDIATE"],
        ["2026-11-02", "DEFERRED"],
    ])("sends the contract document and, for period %s, a %s receipt", async (period, receiptType) => {
        vi.spyOn(purchasingApi, "getOrder").mockResolvedValue(draft({ subscription_period: period }))
        const createOrder = vi.spyOn(purchasingApi, "createOrder").mockResolvedValue({} as never)
        createOrder.mockClear()
        renderDraft()
        await screen.findByTestId("supplier")
        await frame()
        next()
        await screen.findByTestId("products")
        next()
        fireEvent.click(await screen.findByRole("button", { name: "Documento BOLETA" }))
        next()
        expect(await screen.findByTestId("receipt")).toHaveTextContent(receiptType)
        next()
        await screen.findByTestId("payment")
        fireEvent.click(screen.getByRole("button", { name: "Finalizar Compra" }))
        expect(createOrder).not.toHaveBeenCalled() // falta el medio de pago
        fireEvent.click(screen.getByRole("button", { name: "Abonar 500" }))
        fireEvent.click(screen.getByRole("button", { name: "Finalizar Compra" }))

        await waitFor(() => expect(createOrder).toHaveBeenCalledTimes(1))
        const form = createOrder.mock.calls[0][0] as FormData
        expect(form.get("dte_type")).toBe("BOLETA")
        expect(form.get("receipt_type")).toBe(receiptType)
        expect(form.get("payment_method")).toBe("CASH")
        expect(form.get("amount")).toBe("500")
        expect(JSON.parse(String(form.get("order_data")))).toMatchObject({ id: 10, supplier: 42, lines: [{ unit_cost: 1000 }] })
    })

    it("receives in the order's own warehouse", async () => {
        vi.spyOn(purchasingApi, "getOrder").mockResolvedValue(draft({ warehouse: 3 }))
        renderDraft()
        await screen.findByTestId("supplier")
        next()
        await screen.findByTestId("products")
        next()
        fireEvent.click(await screen.findByRole("button", { name: "Documento BOLETA" }))
        next()
        expect(await screen.findByTestId("receipt")).toHaveTextContent("bodega 3")
    })

    it("proposes the full total again when the purchase changes after entering a payment", async () => {
        vi.spyOn(purchasingApi, "getOrder").mockResolvedValue(draft())
        renderDraft()
        await screen.findByTestId("supplier")
        const back = () => fireEvent.click(screen.getByRole("button", { name: /atrás/i }))
        next()
        next()
        fireEvent.click(await screen.findByRole("button", { name: "Documento BOLETA" }))
        next()
        next()
        expect(screen.getByTestId("payment")).toHaveTextContent("Paga 1190 con nada")
        fireEvent.click(screen.getByRole("button", { name: "Abonar 500" }))
        back()
        next()
        expect(screen.getByTestId("payment")).toHaveTextContent("Paga 500 con CASH")
        back()
        back()
        back()
        fireEvent.click(screen.getByRole("button", { name: "Subir costo" }))
        next()
        next()
        next()
        expect(screen.getByTestId("payment")).toHaveTextContent("Paga 2380 con CASH")
    })
})
