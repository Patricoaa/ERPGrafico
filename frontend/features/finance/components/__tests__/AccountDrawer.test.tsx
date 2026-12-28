import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { vi, describe, it, expect, beforeEach } from "vitest"
import { AccountDrawer } from "../AccountDrawer"
import type { Account } from "@/features/accounting"

const m = vi.hoisted(() => ({
    can: vi.fn<(permission: string) => boolean>(() => true),
    updateAccount: vi.fn(async () => ({})),
    createAccount: vi.fn(async () => ({})),
    useLedger: vi.fn<(...args: unknown[]) => { data: unknown; isLoading: boolean }>(() => ({ data: undefined, isLoading: false })),
    open: vi.fn(),
    setEntityView: vi.fn(),
    actionsCtx: null as { onViewEntry: (id: number) => void } | null,
    output: vi.fn<(ref: unknown) => { print: () => void; download: () => void }>(() => ({ print: vi.fn(), download: vi.fn() })),
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: m.can }) }))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: ({ entityType }: { entityType: string }) => <div data-testid="rail">{entityType}</div>,
}))
vi.mock("@/features/accounting", () => ({
    useAccountMutations: () => ({ createAccount: m.createAccount, updateAccount: m.updateAccount, isCreating: false, isUpdating: false }),
    useAccountRecordActions: () => ({ ctx: { onEdit: vi.fn(), onArchive: vi.fn() }, dialogs: null }),
    accountActions: {
        structured: (item: { is_active: boolean }) => [{ action: item.is_active ? "archive" : "restore", onClick: vi.fn() }],
    },
    LedgerSummaryPanel: () => null,
    ledgerMovementActions: { forCollection: (ctx: { onViewEntry: (id: number) => void }) => { m.actionsCtx = ctx; return undefined } },
    ledgerMovementDrawerViews: { table: {} },
    ledgerMovementEntity: { fields: {} },
    useLedger: (...args: unknown[]) => m.useLedger(...args),
}))
vi.mock("@/features/documents", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/documents")>(),
    useDocumentOutput: (ref: unknown) => m.output(ref),
}))
vi.mock("@/components/entity-view", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/components/entity-view")>(),
    Collection: Object.assign(() => null, { Root: () => null, Toolbar: () => null, View: () => null }),
    useCollectionQuery: () => ({ search: { filterFn: (rows: unknown[]) => rows, isFiltered: false } }),
    useEntityCollection: () => ({}),
}))
vi.mock("@/hooks/useNavigator", () => ({ useNavigator: () => ({ open: m.open }) }))
vi.mock("@/components/providers/GlobalModalProvider", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/components/providers/GlobalModalProvider")>(),
    useOptionalGlobalModalActions: () => ({ setEntityView: m.setEntityView }),
}))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ serverDate: new Date("2026-12-01") }) }))
vi.mock("@/components/selectors/AccountSelector", () => ({ AccountSelector: ({ disabled }: { disabled?: boolean }) => <button disabled={disabled}>Cuenta padre</button> }))

const caja = { id: 7, code: "1.1.01", name: "Caja", account_type: "ASSET", parent: null, is_selectable: true, is_active: true } as unknown as Account
const openMenu = () => fireEvent.pointerDown(screen.getByRole("button", { name: "Acciones" }), { button: 0, ctrlKey: false })

describe("AccountDrawer sobre EntityDrawer master (ADR-0170)", () => {
    beforeEach(() => { m.can.mockReset(); m.can.mockReturnValue(true); m.updateAccount.mockClear(); m.createAccount.mockClear() })

    it("creación: «Nueva Cuenta», pie «Crear Cuenta», sin pestaña de libro mayor", () => {
        render(<AccountDrawer open onOpenChange={vi.fn()} />)
        expect(screen.getByText("Nueva Cuenta Contable")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Crear Cuenta Contable" })).toBeInTheDocument()
        expect(screen.queryByRole("tab", { name: /Libro Mayor/ })).toBeNull()
    })

    it("con registro: pestañas Ficha y Libro Mayor, riel de la cuenta y ⋮ con Archivar", () => {
        render(<AccountDrawer open onOpenChange={vi.fn()} account={caja} />)
        expect(screen.getByRole("tab", { name: /Ficha/ })).toBeInTheDocument()
        expect(screen.getByRole("tab", { name: /Libro Mayor/ })).toBeInTheDocument()
        expect(screen.getByTestId("rail")).toHaveTextContent("account")
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Archivar" })).toBeInTheDocument()
    })

    it("con la vista del libro mayor abre esa pestaña, con su período y el PDF en el ⋮ (ADR-0259)", () => {
        m.useLedger.mockReturnValue({ data: { movements: [] }, isLoading: false })
        render(<AccountDrawer open onOpenChange={vi.fn()} account={caja} view="ledger:2026-01-01:2026-11-30" />)
        expect(screen.getByRole("tab", { name: /Libro Mayor/ })).toHaveAttribute("aria-selected", "true")
        expect(m.useLedger).toHaveBeenLastCalledWith(7, "2026-01-01", "2026-11-30")
        expect(m.output).toHaveBeenLastCalledWith({ label: "accounting.account", id: 7, params: { start_date: "2026-01-01", end_date: "2026-11-30" } })
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Imprimir" })).toBeInTheDocument()
        expect(screen.getByRole("menuitem", { name: "Descargar PDF" })).toBeInTheDocument()
    })

    it("un asiento del libro mayor se abre en su pestaña y la cuenta recuerda dónde quedó", () => {
        render(<AccountDrawer open onOpenChange={vi.fn()} account={caja} view="ledger:2026-01-01:2026-11-30" />)
        expect(m.setEntityView).toHaveBeenLastCalledWith("accounting.account", 7, "ledger:2026-01-01:2026-11-30")
        m.actionsCtx?.onViewEntry(31)
        expect(m.open).toHaveBeenCalledWith({ label: "accounting.journalentry", id: 31 })
    })

    it("en la pestaña Ficha el ⋮ no ofrece el PDF del libro mayor", () => {
        m.useLedger.mockReturnValue({ data: { movements: [] }, isLoading: false })
        render(<AccountDrawer open onOpenChange={vi.fn()} account={caja} />)
        openMenu()
        expect(screen.queryByRole("menuitem", { name: "Descargar PDF" })).toBeNull()
    })

    it("sin permiso: aviso, campos deshabilitados y el libro mayor sigue navegable", () => {
        m.can.mockReturnValue(false)
        render(<AccountDrawer open onOpenChange={vi.fn()} account={caja} />)
        expect(screen.getByText("No tienes permiso para editar cuenta contable")).toBeInTheDocument()
        expect(screen.getByDisplayValue("Caja")).toBeDisabled()
        expect(screen.getByRole("tab", { name: /Libro Mayor/ })).toBeEnabled()
    })

    it("con el detalle pendiente el selector de cuenta padre está deshabilitado", () => {
        render(<AccountDrawer open onOpenChange={vi.fn()} account={caja} recordPending />)
        expect(screen.getByRole("button", { name: "Cuenta padre" })).toBeDisabled()
    })

    it("guarda con el id y cierra", async () => {
        const onOpenChange = vi.fn()
        render(<AccountDrawer open onOpenChange={onOpenChange} account={caja} />)
        fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }))
        await waitFor(() => expect(m.updateAccount).toHaveBeenCalledWith(expect.objectContaining({ id: 7 })))
        await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    })
})
