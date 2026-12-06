import { render, screen } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { PaymentSheet } from "../PaymentSheet"

const m = vi.hoisted(() => ({
    relations: vi.fn((_label: string, _id: number | null) => ({ data: undefined })),
    setEntityDisplay: vi.fn(),
}))

vi.mock("@/contexts/AuthContext", () => ({
    useAuth: () => ({ user: { permissions: ["treasury.annul_treasurymovement", "treasury.cancel_treasurymovement"] }, can: () => true }),
}))
vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    usePathname: () => "/",
    useSearchParams: () => new URLSearchParams(),
}))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: () => null,
}))
vi.mock("@/components/providers/GlobalModalProvider", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/components/providers/GlobalModalProvider")>(),
    useGlobalModals: () => ({ openEntity: vi.fn(), setEntityDisplay: m.setEntityDisplay }),
}))
vi.mock("@/features/documents", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/documents")>(),
    useDocumentRelations: (label: string, id: number | null) => m.relations(label, id),
    useDocumentOutput: () => ({ preview: vi.fn(), download: vi.fn(), print: vi.fn(), previewState: {} }),
    DocumentPreviewModal: () => null,
    DocumentRelationsTab: ({ label }: { label: string }) => <div>relaciones de {label}</div>,
    useInvalidateDocuments: () => vi.fn(),
}))
vi.mock("@/features/finance", () => ({ financeApi: {} }))
vi.mock("@/hooks/useCancelDocuments", () => ({
    useCancelPayment: () => ({ cancelPayment: vi.fn() }),
    useCancelInvoice: () => ({ cancelInvoice: vi.fn() }),
}))
vi.mock("@/features/orders", () => ({ AnnulPaymentModal: () => null }))
vi.mock("@/features/treasury/hooks/usePayment", () => ({
    usePayment: () => ({
        data: { id: 9, display_id: "PAG-000009", status: "POSTED", amount: "1000", movement_type: "OUTBOUND" },
        isLoading: false, isError: false, refetch: vi.fn(),
    }),
}))

const setup = () => render(
    <QueryClientProvider client={new QueryClient()}>
        <PaymentSheet id={9} open onOpenChange={vi.fn()} embedded />
    </QueryClientProvider>,
)

describe("PaymentSheet (marco de ficha documental, ADR-0170)", () => {
    beforeEach(() => { m.relations.mockClear(); m.setEntityDisplay.mockClear() })

    it("pide las relaciones con el label que registra el backend", () => {
        setup()
        expect(m.relations).toHaveBeenCalledWith("treasury.treasurymovement", 9)
        expect(m.relations).not.toHaveBeenCalledWith("finance.payment", expect.anything())
    })

    it("guarda el texto legible en la pila «Volver a…» con el label del drawer", () => {
        setup()
        expect(m.setEntityDisplay).toHaveBeenCalledWith("finance.payment", 9, "PAG-000009")
    })

    it("lleva el estado como StatusBadge en la cabecera", () => {
        setup()
        expect(screen.getAllByText(/contabilizado|posted/i).length).toBeGreaterThan(0)
    })
})
