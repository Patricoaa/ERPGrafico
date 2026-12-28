import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, expect, it, vi } from "vitest"
import { DocumentRowActions } from "../DocumentRowActions"

const state = vi.hoisted(() => ({ permissions: [] as string[] }))

vi.mock("../../hooks/useCommercialDocument", () => ({
    useInvoiceDocument: vi.fn(),
    useOrderDocument: () => ({
        order: { id: 10, number: "10", status: "DRAFT", total: 0, pending_amount: 0, lines: [] },
        permissions: state.permissions, isLoading: false, refetch: vi.fn(),
    }),
}))
vi.mock("../../hooks/useCancelOrderFlow", () => ({
    useCancelOrderFlow: () => ({ requestCancel: vi.fn(), modalProps: { open: false, onOpenChange: vi.fn(), title: "", onConfirm: vi.fn() }, isAnnulBlocked: false }),
}))
vi.mock("../../hooks/useOrderActionEngine", () => ({ useOrderActionEngine: () => ({ run: vi.fn(), host: null }) }))
vi.mock("../../hooks/useOrderRelatedActions", () => ({ useOrderRelatedActions: vi.fn() }))
vi.mock("@/features/documents", () => ({ resolveRegistryActions: () => [], useInvalidateDocuments: () => vi.fn() }))
vi.mock("@/features/sales", () => ({ saleOrderActions: {} }))
vi.mock("@/features/purchasing", () => ({
    purchaseOrderActions: {},
    PurchaseCheckoutWizard: ({ orderId }: { orderId: number }) => <div data-testid="wizard">{orderId}</div>,
}))

beforeEach(() => { state.permissions = [] })
const openMenu = () => {
    render(<DocumentRowActions id={10} kind="purchase-order" onOpen={vi.fn()} />)
    fireEvent.click(screen.getByRole("button", { name: "Más acciones" }))
}

it("confirms a draft purchase through the wizard", async () => {
    state.permissions = ["purchasing.confirm_purchaseorder"]
    openMenu()
    fireEvent.click(await screen.findByText("Confirmar orden"))
    expect(await screen.findByTestId("wizard")).toHaveTextContent("10")
    expect(screen.queryByText("Editar orden")).not.toBeInTheDocument()
})

it("does not offer it without the permission", async () => {
    openMenu()
    expect(await screen.findByText("Ver ficha")).toBeInTheDocument()
    expect(screen.queryByText("Confirmar orden")).not.toBeInTheDocument()
})
