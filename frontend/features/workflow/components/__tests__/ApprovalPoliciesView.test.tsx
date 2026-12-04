import { beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"

const mocks = vi.hoisted(() => ({ policies: [] as unknown[] | undefined, isError: false, refetch: vi.fn(), save: vi.fn(), remove: vi.fn() }))

vi.mock("../../hooks/useWorkflowQueries", () => ({ useApprovalPolicies: () => ({ data: mocks.policies, isLoading: false, isError: mocks.isError, refetch: mocks.refetch }) }))
vi.mock("../../hooks/useWorkflowMutations", () => ({
    useSaveApprovalPolicy: () => ({ mutate: mocks.save, isPending: false }),
    useDeleteApprovalPolicy: () => ({ mutate: mocks.remove }),
}))
// Radix Select no es operable en jsdom.
vi.mock("@/components/ui/select", () => ({
    Select: ({ value, onValueChange, children }: { value: string; onValueChange: (v: string) => void; children: ReactNode }) => (
        <select aria-label="Tipo de documento" value={value} onChange={(e) => onValueChange(e.target.value)}><option value="" />{children}</select>
    ),
    SelectTrigger: () => null,
    SelectValue: () => null,
    SelectContent: ({ children }: { children: ReactNode }) => <>{children}</>,
    SelectItem: ({ value, children }: { value: string; children: ReactNode }) => <option value={value}>{children}</option>,
}))

import { ApprovalPoliciesView } from "../ApprovalPoliciesView"

const policy = {
    id: 4, document_type: "purchasing.purchaseorder", min_amount: "500000.00", required_permission: "purchasing.approve",
    forbid_self_approval: true, approvals_required: 2, created_at: "", updated_at: "",
}

beforeEach(() => {
    vi.clearAllMocks()
    mocks.policies = [policy]
    mocks.isError = false
})

describe("ApprovalPoliciesView", () => {
    it("muestra nombre humano, código y resumen", () => {
        render(<ApprovalPoliciesView />)
        expect(screen.getByRole("heading", { name: "Políticas de aprobación" })).toBeInTheDocument()
        const row = screen.getByRole("listitem")
        expect(row).toHaveTextContent("Orden de compra")
        expect(row).toHaveTextContent("purchasing.purchaseorder")
        expect(row).toHaveTextContent(/2 aprobaciones · monto mínimo \$\s?500\.000 · permiso purchasing\.approve · sin auto-aprobación/)
    })

    it("un tipo desconocido usa el código como título", () => {
        mocks.policies = [{ ...policy, document_type: "x.y", min_amount: null, required_permission: "", forbid_self_approval: false, approvals_required: 1 }]
        render(<ApprovalPoliciesView />)
        expect(screen.getByRole("button", { name: "Editar política: x.y" })).toBeInTheDocument()
        expect(screen.getByRole("listitem")).toHaveTextContent("1 aprobación")
    })

    it("sin políticas muestra el vacío y permite crear", async () => {
        mocks.policies = []
        render(<ApprovalPoliciesView />)
        expect(screen.getByText("Sin políticas configuradas")).toBeInTheDocument()
        await userEvent.click(screen.getByRole("button", { name: "Nueva política" }))
        expect(await screen.findByRole("heading", { name: "Datos de la política" })).toBeInTheDocument()
    })

    it("editar y guardar conserva los valores", async () => {
        render(<ApprovalPoliciesView />)
        await userEvent.click(screen.getByRole("button", { name: "Editar política: Orden de compra" }))
        await userEvent.click(await screen.findByRole("button", { name: "Guardar" }))
        await waitFor(() => expect(mocks.save).toHaveBeenCalledWith({
            id: 4, document_type: "purchasing.purchaseorder", min_amount: "500000.00", required_permission: "purchasing.approve",
            forbid_self_approval: true, approvals_required: 2,
        }, expect.anything()))
    })

    it("una política legada ofrece su tipo", async () => {
        mocks.policies = [{ ...policy, document_type: "x.y" }]
        render(<ApprovalPoliciesView />)
        await userEvent.click(screen.getByRole("button", { name: "Editar política: x.y" }))
        expect(await screen.findByRole("option", { name: "Legado: x.y" })).toBeInTheDocument()
    })

    it("la confirmación de borrado nombra el documento", async () => {
        render(<ApprovalPoliciesView />)
        await userEvent.click(screen.getByRole("button", { name: "Eliminar política: Orden de compra" }))
        const dialog = await screen.findByRole("alertdialog").catch(() => screen.findByRole("dialog"))
        expect(dialog).toHaveTextContent("Se eliminará la política para Orden de compra")
    })

    it("si falla la carga ofrece reintentar en vez de mostrar vacío", async () => {
        mocks.policies = undefined
        mocks.isError = true
        render(<ApprovalPoliciesView />)
        expect(screen.queryByText("Sin políticas configuradas")).toBeNull()
        await userEvent.click(screen.getByRole("button", { name: "Reintentar" }))
        expect(mocks.refetch).toHaveBeenCalled()
    })

    it("un fallo al refrescar no oculta la lista ya cargada", () => {
        mocks.isError = true
        render(<ApprovalPoliciesView />)
        expect(screen.getByRole("listitem")).toHaveTextContent("Orden de compra")
        expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull()
    })

    it("eliminar pide confirmación", async () => {
        render(<ApprovalPoliciesView />)
        await userEvent.click(screen.getByRole("button", { name: "Eliminar política: Orden de compra" }))
        expect(mocks.remove).not.toHaveBeenCalled()
        const dialog = await screen.findByRole("alertdialog").catch(() => screen.findByRole("dialog"))
        await userEvent.click(within(dialog).getByRole("button", { name: "Eliminar" }))
        expect(mocks.remove).toHaveBeenCalledWith(4)
    })
})
