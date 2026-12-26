import { render, screen } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ContactsClientView } from "../ContactsClientView"

const m = vi.hoisted(() => ({
    openEntity: vi.fn(),
    panelOptions: undefined as unknown,
    rootProps: {} as Record<string, unknown>,
    actionsCtx: undefined as unknown,
    collectionSource: undefined as unknown,
    collectionOptions: undefined as unknown,
}))

const ana = { id: 1, name: "Ana", is_active: true }

vi.mock("@/components/providers", () => ({
    EntityPanelTab: ({ label }: { label: string }) => <div data-testid="panel-tab">{label}</div>,
    useGlobalModals: () => ({ openEntity: m.openEntity }),
}))
vi.mock("@/hooks/useCreatePanelRoute", () => ({
    useCreatePanelRoute: (options: unknown) => {
        m.panelOptions = options
        return { tab: { id: null, open: false, onClose: vi.fn() }, close: vi.fn() }
    },
}))
vi.mock("../../hooks/useContacts", () => ({
    useContacts: () => ({ contacts: [ana], total: 1, isLoading: false, isRefetching: false, isError: false, refetch: vi.fn(), archiveContact: vi.fn() }),
}))
vi.mock("../../entity-view/contact.entity", () => ({ contactEntity: { fields: {} }, contactViews: { table: { defaultSort: undefined }, card: {} } }))
vi.mock("../ContactDrawer", () => ({ default: () => null }))
vi.mock("@/components/shared", () => ({
    LoadingFallback: () => null,
}))
vi.mock("@/components/entity-view", () => {
    const Root = ({ children, actions: _actions, ...rest }: { children: ReactNode; actions: unknown } & Record<string, unknown>) => {
        m.rootProps = rest
        return <div>{children}</div>
    }
    return {
        Collection: Object.assign(Root, { Root, Toolbar: () => null, View: () => null }),
        useCollectionQuery: () => ({ params: {}, groupBy: null, sorting: undefined, search: { isFiltered: false, clearAll: vi.fn() } }),
        useCollectionViewMode: () => ({ view: "table", onViewChange: vi.fn() }),
        useEntityCollection: (_entity: unknown, source: unknown, options: unknown) => { m.collectionSource = source; m.collectionOptions = options; return {} },
        useServerPage: (_shape: unknown, initial: unknown) => [initial, vi.fn()],
    }
})
vi.mock("@/features/contacts/contactActions", () => ({ contactActions: {} }))
vi.mock("../../hooks/useContactRecordActions", () => ({
    useContactRecordActions: () => ({ ctx: { tag: "ctx" }, dialogs: <div data-testid="dialogs" /> }),
}))
vi.mock("@/features/_shared", () => ({
    useRecordActions: (_def: unknown, ctx: unknown, label: string) => { m.actionsCtx = { ctx, label }; return { forCollection: vi.fn() } },
}))

describe("ContactsClientView (ADR-0152)", () => {
    beforeEach(() => { m.openEntity.mockReset(); m.panelOptions = undefined; m.rootProps = {}; m.actionsCtx = undefined })

    it("lets the collection open rows through the default opener (one tab per contact)", () => {
        render(<ContactsClientView />)
        expect(m.rootProps.onOpen).toBeUndefined()
    })

    it("las acciones de la fila salen de la definición única y sus diálogos se montan", () => {
        render(<ContactsClientView />)
        expect(m.actionsCtx).toEqual({ ctx: { tag: "ctx" }, label: "contacts.contact" })
        expect(screen.getByTestId("dialogs")).toBeInTheDocument()
    })

    it("keeps the page panel for creation only", () => {
        render(<ContactsClientView isNewModalOpen />)
        expect(m.panelOptions).toEqual({ external: { open: true } })
        expect(screen.getByTestId("panel-tab")).toHaveTextContent("contacts.contact")
    })

    /** P1-17: la lista pagina en el servidor y muestra el total real, no el largo de la página. */
    it("pagina en el servidor con el total de contactos", () => {
        render(<ContactsClientView />)
        expect(m.collectionSource).toMatchObject({ rowCount: 1 })
        expect(m.collectionOptions).toMatchObject({ pagination: { mode: "server" } })
    })
})
