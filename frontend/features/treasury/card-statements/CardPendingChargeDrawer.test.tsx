import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { PendingChargeRow } from "../types"
import { CardPendingChargeDrawer } from "./CardPendingChargeDrawer"

const m = vi.hoisted(() => ({
    can: vi.fn<(p: string) => boolean>(() => true),
    deleteCharge: vi.fn(async () => ({})),
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: m.can }) }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: () => null,
}))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ serverDate: new Date("2026-11-10"), isLoading: false }) }))
vi.mock("../api/treasuryApi", () => ({ treasuryApi: { deleteUnbilledCharge: m.deleteCharge, updateUnbilledCharge: vi.fn(), addUnbilledCharge: vi.fn() } }))

const charge = { id: 4, amount: "1500", charge_type: "FEE", date: "2026-11-02", description: "Mantención" } as unknown as PendingChargeRow
const setup = (props: Partial<React.ComponentProps<typeof CardPendingChargeDrawer>> = {}) =>
    render(<QueryClientProvider client={new QueryClient()}><CardPendingChargeDrawer open onOpenChange={vi.fn()} cardAccountId={1} cardAccountName="Visa" charge={charge} {...props} /></QueryClientProvider>)
const openMenu = () => fireEvent.pointerDown(screen.getByRole("button", { name: "Acciones" }), { button: 0, ctrlKey: false })

describe("CardPendingChargeDrawer sobre EntityDrawer catalog (ADR-0170)", () => {
    beforeEach(() => { m.can.mockReset(); m.can.mockReturnValue(true); m.deleteCharge.mockClear() })

    it("creación: pie «Agregar Cargo» y sin ⋮", async () => {
        setup({ charge: null })
        expect(await screen.findByRole("button", { name: "Agregar Cargo" })).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: "Acciones" })).toBeNull()
    })

    it("con cargo: «Guardar Cambios» y Eliminar en el ⋮ pide confirmación", async () => {
        setup()
        expect(await screen.findByRole("button", { name: "Guardar Cambios" })).toBeInTheDocument()
        openMenu()
        fireEvent.click(screen.getByRole("menuitem", { name: "Eliminar" }))
        expect(m.deleteCharge).not.toHaveBeenCalled()
        fireEvent.click(await screen.findByRole("button", { name: "Eliminar" }))
        await waitFor(() => expect(m.deleteCharge).toHaveBeenCalledWith(4))
    })

    it("sin permiso: aviso y campos bloqueados", async () => {
        m.can.mockReturnValue(false)
        setup()
        expect(await screen.findByText(/No tienes permiso para editar/)).toBeInTheDocument()
        expect(screen.getByDisplayValue("Mantención")).toBeDisabled()
    })
})
