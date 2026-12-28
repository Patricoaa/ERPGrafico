import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({
    useLedger: vi.fn<(...args: unknown[]) => unknown>(),
    serverDate: null as Date | null,
    open: vi.fn(),
}))

vi.mock("next/navigation", () => ({ useParams: () => ({ id: "12" }), useRouter: () => ({ back: vi.fn() }) }))
vi.mock("@/hooks/useNavigator", () => ({ useNavigator: () => ({ open: m.open }) }))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ serverDate: m.serverDate }) }))
vi.mock("@/features/accounting", () => ({
    useLedger: (...args: unknown[]) => m.useLedger(...args),
    ledgerMovementEntity: {},
    ledgerMovementPageViews: { table: {} },
}))
vi.mock("@/components/entity-view", () => ({
    Collection: Object.assign(() => null, { Root: ({ children, onOpen }: { children: React.ReactNode; onOpen: (m: { entry_id: number }) => void }) => <div data-testid="fila" onClick={() => onOpen({ entry_id: 31 })}>{children}</div>, View: () => null }),
    useEntityCollection: () => ({}),
}))
vi.mock("@/components/shared", () => ({ SkeletonShell: ({ isLoading, children }: { isLoading: boolean; children: React.ReactNode }) => (isLoading ? <div>cargando</div> : children) }))

import AccountLedgerPage from "../page"

/** P2-17: la página pasaba la cuenta sin fechas, la consulta quedaba apagada y decía «Cuenta no encontrada». */
describe("Libro mayor de una cuenta", () => {
    beforeEach(() => {
        m.useLedger.mockReset()
        m.useLedger.mockReturnValue({ data: { account: { code: "1.1.01", name: "Caja" }, movements: [] }, isLoading: false })
    })

    it("pide el libro con el año en curso hasta hoy", () => {
        m.serverDate = new Date(2026, 11, 25)
        render(<AccountLedgerPage />)
        expect(m.useLedger).toHaveBeenCalledWith(12, "2026-01-01", "2026-12-25")
        expect(screen.getByText("1.1.01 - Caja")).toBeInTheDocument()
    })

    it("un movimiento abre su asiento como pestaña", () => {
        m.serverDate = new Date(2026, 11, 25)
        render(<AccountLedgerPage />)
        fireEvent.click(screen.getByTestId("fila"))
        expect(m.open).toHaveBeenCalledWith({ label: "accounting.journalentry", id: 31 })
    })

    it("mientras no hay fecha del servidor sigue cargando, no dice «no encontrada»", () => {
        m.serverDate = null
        m.useLedger.mockReturnValue({ data: undefined, isLoading: false })
        render(<AccountLedgerPage />)
        expect(screen.queryByText("Cuenta no encontrada")).toBeNull()
        expect(screen.getByText("cargando")).toBeInTheDocument()
    })
})
