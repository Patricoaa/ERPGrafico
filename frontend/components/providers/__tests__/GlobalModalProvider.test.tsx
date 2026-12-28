import { render, screen, act, waitFor } from "@testing-library/react"
import { vi, describe, it, expect, beforeEach } from "vitest"
import React, { useEffect } from "react"
import Link from "next/link"

import { EntityNavigationScope, GlobalModalProvider, useGlobalModalActions, useGlobalModals } from "../GlobalModalProvider"
import { EntityPanelTab } from "../EntityPanelTab"
import { useRecentSave } from "../EntityOpenerContext"
import { Button } from "@/components/ui/button"

const nav = vi.hoisted(() => ({ pathname: "/sales/orders", search: "", push: vi.fn(), replace: vi.fn() }))
vi.mock("next/navigation", () => ({
    usePathname: () => nav.pathname,
    useSearchParams: () => new URLSearchParams(nav.search),
    useRouter: () => ({ push: nav.push, replace: nav.replace }),
}))
const toastWarning = vi.hoisted(() => vi.fn())
vi.mock("sonner", () => ({ toast: { warning: toastWarning } }))

// Drawer de prueba: muestra qué documento está abierto y permite cerrarlo (X).
function FakeDrawer({ label, id, view, onOpenChange, onSuccess }: { label: string; id: number; view?: string; onOpenChange?: (open: boolean) => void; onSuccess?: () => void }) {
    return (
        <div>
            <span>open:{label}:{id}</span>
            {view && <span>view:{view}</span>}
            <Button onClick={() => onOpenChange?.(false)}>x</Button>
            <Button onClick={() => onSuccess?.()}>guardado</Button>
        </div>
    )
}

vi.mock("@/lib/entity-drawers", () => {
    const render = (label: string) => function EntityDrawerStub({ id, view, onOpenChange, onSuccess }: { id: number; view?: string; onOpenChange?: (open: boolean) => void; onSuccess?: () => void }) {
        return <FakeDrawer label={label} id={id} view={view} onOpenChange={onOpenChange} onSuccess={onSuccess} />
    }
    const drawers: Record<string, unknown> = {
        "sales.saledelivery": render("sales.saledelivery"),
        "inventory.stockmove": render("inventory.stockmove"),
        "sales.saleorder": render("sales.saleorder"),
        "production.workorder": render("production.workorder"),
    }
    return { ENTITY_DRAWERS: drawers, hasEntityDrawer: (label: string) => label in drawers }
})

vi.mock("@/features/orders", () => ({
    OrderNoteWizard: ({ invoiceId, noteType, onOpenChange }: { invoiceId: number; noteType: string; onOpenChange: (open: boolean) => void }) => (
        <div>
            <span data-testid="note-wizard">{`${invoiceId}:${noteType}`}</span>
            <Button onClick={() => onOpenChange(false)}>cerrar-nota</Button>
        </div>
    ),
}))

function NoteButton() {
    const { openNoteWizard } = useGlobalModalActions()
    return <Button onClick={() => openNoteWizard({ invoiceId: 7, noteType: "NOTA_CREDITO" })}>emitir-nota</Button>
}

/** Botones que disparan las acciones del provider y lista las pestañas con su estado. */
function Controls() {
    const { openEntity, closeEntity, setEntityDisplay, setEntityView, tabs, activateTab, closeTab, closeTabs, showPage } = useGlobalModals()
    return (
        <div>
            <Button onClick={() => openEntity("sales.saledelivery", 1, undefined, undefined, { display: "DES-1" })}>abrir-despacho</Button>
            <Button onClick={() => openEntity("inventory.stockmove", 7, undefined, undefined, { display: "MOV-7" })}>abrir-move</Button>
            <Button onClick={() => openEntity("inventory.stockmove", 7, undefined, undefined, { view: "lines" })}>abrir-move-lineas</Button>
            <Button onClick={() => openEntity("sales.saleorder", 42, undefined, undefined, { display: "OV-42" })}>abrir-ov</Button>
            <Button onClick={() => openEntity("inventory.stockmove", 8, undefined, undefined, { display: "MOV-8" })}>abrir-move-8</Button>
            <Button onClick={() => openEntity("inventory.stockmove", 9, undefined, undefined, { display: "MOV-7" })}>abrir-move-9-mismo-titulo</Button>
            <Button onClick={() => setEntityDisplay("sales.saleorder", 42, "OV-000042")}>nombrar-ov</Button>
            <Button onClick={() => setEntityView("inventory.stockmove", 7, "lines")}>recordar-vista-move</Button>
            <Button onClick={() => openEntity("production.workorder", 6)}>abrir-ot</Button>
            <Button onClick={closeEntity}>cerrar-todo</Button>
            <Button onClick={showPage}>ver-pagina</Button>
            <Button onClick={() => closeTabs(tabs.filter((tab) => !tab.active).map((tab) => tab.key))}>cerrar-las-demas</Button>
            {tabs.map((tab) => (
                <div key={tab.key}>
                    <Button onClick={() => activateTab(tab.key)}>{`tab:${tab.title}${tab.active ? "*" : ""}`}</Button>
                    <Button onClick={() => closeTab(tab.key)}>{`cerrar:${tab.title}`}</Button>
                    <span>{`desc:${tab.description}`}</span>
                </div>
            ))}
        </div>
    )
}

/** Muestra la última señal de guardado que reciben las colecciones de la página. */
function SavedProbe() {
    const { saved } = useRecentSave()
    return <span>{saved ? `saved:${saved.label}:${saved.id}` : "saved:none"}</span>
}

const setup = () => render(
    <GlobalModalProvider>
        <Controls />
    </GlobalModalProvider>
)

const click = (name: string) => act(() => screen.getByText(name).click())
const tabTitles = () => screen.queryAllByText(/^tab:/).map((el) => el.textContent)

beforeEach(() => { nav.pathname = "/sales/orders"; nav.search = ""; nav.push.mockReset(); nav.replace.mockReset(); toastWarning.mockReset() })

/** ADR-0101: pestañas efímeras por página; solo la activa se monta. */
describe("GlobalModalProvider workspace tabs", () => {
    it("opens each document as a tab and activates the newest", () => {
        setup()
        click("abrir-despacho")
        click("abrir-move")
        expect(tabTitles()).toEqual(["tab:DES-1", "tab:MOV-7*"])
        expect(screen.getByText("open:inventory.stockmove:7")).toBeInTheDocument()
        expect(screen.queryByText("open:sales.saledelivery:1")).toBeNull()
    })

    it("opens several records of the same entity as separate tabs (ADR-0152)", () => {
        setup()
        click("abrir-move")
        click("abrir-move-8")
        expect(tabTitles()).toEqual(["tab:MOV-7", "tab:MOV-8*"])
        click("abrir-move")
        expect(tabTitles()).toEqual(["tab:MOV-7*", "tab:MOV-8"])
    })

    it("closes several tabs at once and keeps the active one", () => {
        setup()
        click("abrir-despacho")
        click("abrir-ov")
        click("abrir-move")
        click("cerrar-las-demas")
        expect(tabTitles()).toEqual(["tab:MOV-7*"])
        expect(screen.getByText("open:inventory.stockmove:7")).toBeInTheDocument()
    })

    it("opens the work order as a modal without a tab (ADR-0234)", () => {
        setup()
        click("abrir-ot")
        expect(screen.getByText("open:production.workorder:6")).toBeInTheDocument()
        expect(tabTitles()).toEqual([])
    })

    it("hides the work order while a document opened from it is on screen, and brings it back on close", () => {
        setup()
        click("abrir-ot")
        click("abrir-ov")
        expect(screen.queryByText("open:production.workorder:6")).toBeNull()
        click("cerrar:OV-42")
        expect(screen.getByText("open:production.workorder:6")).toBeInTheDocument()
    })

    it("drops the hidden work order when the user navigates to another tab by hand", () => {
        setup()
        click("abrir-ot")
        click("abrir-ov")
        click("ver-pagina")
        expect(screen.queryByText("open:production.workorder:6")).toBeNull()
    })

    it("tells apart two tabs that share a title with a numeric suffix", () => {
        setup()
        click("abrir-move")
        click("abrir-move-9-mismo-titulo")
        expect(tabTitles()).toEqual(["tab:MOV-7", "tab:MOV-7 (2)*"])
    })

    it("switches tabs without duplicating and re-opening an open document just activates it", () => {
        setup()
        click("abrir-despacho")
        click("abrir-move")
        click("abrir-despacho")
        expect(screen.getAllByText(/^tab:/)).toHaveLength(2)
        expect(screen.getByText("open:sales.saledelivery:1")).toBeInTheDocument()
        click("tab:DES-1*")
        expect(screen.getByText("open:sales.saledelivery:1")).toBeInTheDocument()
    })

    it("re-opening an open document with another view activates it in that view (ADR-0259)", () => {
        setup()
        click("abrir-move")
        expect(screen.queryByText("view:lines")).toBeNull()
        click("abrir-despacho")
        click("abrir-move-lineas")
        expect(tabTitles()).toEqual(["tab:MOV-7*", "tab:DES-1"])
        expect(screen.getByText("view:lines")).toBeInTheDocument()
    })

    it("a tab returns to the view its sheet was left in (ADR-0259)", () => {
        setup()
        click("abrir-move")
        click("recordar-vista-move")
        click("abrir-despacho")
        expect(screen.queryByText("view:lines")).toBeNull()
        click("tab:MOV-7")
        expect(screen.getByText("view:lines")).toBeInTheDocument()
    })

    it("closing the active tab activates its right neighbour, or the left one at the end", () => {
        setup()
        click("abrir-despacho")
        click("abrir-ov")
        click("abrir-move")
        click("tab:DES-1")
        click("cerrar:DES-1")
        expect(screen.getByText("open:sales.saleorder:42")).toBeInTheDocument()
        click("tab:MOV-7")
        click("cerrar:MOV-7")
        expect(screen.getByText("open:sales.saleorder:42")).toBeInTheDocument()
        click("x")
        expect(screen.queryByText(/open:/)).toBeNull()
        expect(screen.queryAllByText(/^tab:/)).toHaveLength(0)
    })

    it("X on the drawer closes only the active tab; saving closes it too", () => {
        setup()
        click("abrir-despacho")
        click("abrir-move")
        click("x")
        expect(screen.getByText("open:sales.saledelivery:1")).toBeInTheDocument()
        click("abrir-move")
        click("guardado")
        expect(screen.getByText("open:sales.saledelivery:1")).toBeInTheDocument()
    })

    it("closing a drill-down returns to the tab that opened it, not to the neighbour", () => {
        setup()
        click("abrir-despacho")
        click("abrir-ov")
        click("tab:DES-1")
        // Desde el despacho se abre el movimiento: queda a la derecha de la OV, pero su origen es el despacho.
        click("abrir-move")
        expect(tabTitles()).toEqual(["tab:DES-1", "tab:OV-42", "tab:MOV-7*"])
        click("x")
        expect(screen.getByText("open:sales.saledelivery:1")).toBeInTheDocument()
    })

    it("a tab opened from the page returns to the page when it closes", () => {
        setup()
        click("abrir-despacho")
        click("ver-pagina")
        click("tab:DES-1")
        click("abrir-ov")
        click("x")
        // La OV vuelve al despacho; el despacho se activó a mano, así que su cierre va a la vecina (ninguna).
        expect(screen.getByText("open:sales.saledelivery:1")).toBeInTheDocument()
        click("x")
        expect(screen.queryByText(/open:/)).toBeNull()
    })

    it("saving an entity tab announces the saved record to the page's collections", () => {
        render(<GlobalModalProvider><SavedProbe /><Controls /></GlobalModalProvider>)
        click("abrir-ov")
        expect(screen.getByText("saved:none")).toBeInTheDocument()
        click("guardado")
        expect(screen.getByText("saved:sales.saleorder:42")).toBeInTheDocument()
    })

    it("goes back to the page (list) without closing the open tabs", () => {
        setup()
        click("abrir-despacho")
        click("abrir-move")
        click("ver-pagina")
        expect(screen.queryByText(/open:/)).toBeNull()
        expect(screen.getAllByText(/^tab:/)).toHaveLength(2)
        expect(screen.queryByText(/\*$/)).toBeNull() // ninguna pestaña activa
        click("tab:DES-1")
        expect(screen.getByText("open:sales.saledelivery:1")).toBeInTheDocument()
    })

    it("names a tab once the sheet knows its number", () => {
        setup()
        click("abrir-ov")
        click("nombrar-ov")
        expect(screen.getByText("tab:OV-000042*")).toBeInTheDocument()
    })

    it("no expone herramientas como pestañas: la calculadora vive en el riel", () => {
        function Probe() { return <span data-testid="keys">{Object.keys(useGlobalModals()).join(",")}</span> }
        render(<GlobalModalProvider><Probe /></GlobalModalProvider>)
        expect(screen.getByTestId("keys").textContent).toContain("openEntity")
        expect(screen.getByTestId("keys").textContent).not.toContain("openTool")
    })

    it("closes every tab when the page changes", () => {
        const { rerender } = setup()
        click("abrir-despacho")
        nav.pathname = "/inventory/products"
        rerender(<GlobalModalProvider><Controls /></GlobalModalProvider>)
        expect(screen.queryAllByText(/^tab:/)).toHaveLength(0)
        expect(screen.queryByText(/open:/)).toBeNull()
    })

    it("closeEntity clears every tab", () => {
        setup()
        click("abrir-despacho")
        click("abrir-move")
        click("cerrar-todo")
        expect(screen.queryByText(/open:/)).toBeNull()
    })

    it("flags the document's module in the tab description only when it differs from the page's", () => {
        setup() // la página está en /sales/...
        click("abrir-despacho")
        click("abrir-move") // inventory.stockmove vive en Inventario
        expect(screen.getByText(/^desc:.*MOV-7.*Inventario/)).toBeInTheDocument()
        click("abrir-ov") // sales.saleorder vive en Ventas = módulo de la página
        expect(screen.getByText(/^desc:.*OV-42$/)).toBeInTheDocument()
    })
})

/** ADR-0168: `?open=label:id` es el único enlace profundo y lo lee el provider. */
/** ADR-0255: el asistente de NC/ND es un modal sobre lo que esté abierto. */
describe("GlobalModalProvider note wizard", () => {
    const tree = () => (
        <GlobalModalProvider>
            <Controls />
            <NoteButton />
        </GlobalModalProvider>
    )

    it("opens over the active sheet without a tab, and closing it leaves the sheet in place", async () => {
        render(tree())
        click("abrir-ov")
        click("emitir-nota")
        expect(await screen.findByTestId("note-wizard")).toHaveTextContent("7:NOTA_CREDITO")
        expect(tabTitles()).toEqual(["tab:OV-42*"])
        expect(screen.getByText("open:sales.saleorder:42")).toBeInTheDocument()

        click("cerrar-nota")
        expect(screen.queryByTestId("note-wizard")).toBeNull()
        expect(tabTitles()).toEqual(["tab:OV-42*"])
    })

    it("closes when the page changes", async () => {
        const { rerender } = render(tree())
        click("emitir-nota")
        await screen.findByTestId("note-wizard")
        nav.pathname = "/purchasing/orders"
        rerender(tree())
        expect(screen.queryByTestId("note-wizard")).toBeNull()
    })

    it("opens the same modal from a navigation scope (POS) instead of stacking it", async () => {
        const open = vi.fn()
        render(
            <GlobalModalProvider>
                <EntityNavigationScope open={open}><NoteButton /></EntityNavigationScope>
            </GlobalModalProvider>,
        )
        click("emitir-nota")
        expect(await screen.findByTestId("note-wizard")).toBeInTheDocument()
        expect(open).not.toHaveBeenCalled()
    })
})

describe("GlobalModalProvider ?open deep link", () => {
    const tree = () => <GlobalModalProvider><Controls /></GlobalModalProvider>

    it("opens the linked record as the active tab and cleans the URL", () => {
        nav.pathname = "/sales/dtes/fulfillment"
        nav.search = "open=sales.saledelivery:9&tab=pending"
        render(tree())
        expect(screen.getByText("open:sales.saledelivery:9")).toBeInTheDocument()
        expect(nav.replace).toHaveBeenCalledWith("/sales/dtes/fulfillment?tab=pending", { scroll: false })
    })

    it("passes the requested view to the sheet", () => {
        nav.search = "open=inventory.stockmove:7&view=lines"
        render(tree())
        expect(screen.getByText("open:inventory.stockmove:7")).toBeInTheDocument()
        expect(screen.getByText("view:lines")).toBeInTheDocument()
        expect(nav.replace).toHaveBeenCalledWith("/sales/orders", { scroll: false })
    })

    it("opens the record after a route change even if the same record was active on the previous page", () => {
        const { rerender } = render(tree())
        click("abrir-despacho")
        nav.pathname = "/sales/dtes/fulfillment"
        nav.search = "open=sales.saledelivery:1"
        rerender(tree())
        expect(screen.getByText("open:sales.saledelivery:1")).toBeInTheDocument()
        expect(tabTitles()).toHaveLength(1)
    })

    it("opens the link only once while the URL is being cleaned", () => {
        nav.search = "open=sales.saledelivery:9"
        const { rerender } = render(tree())
        click("x")
        rerender(tree())
        expect(screen.queryByText(/open:/)).toBeNull()
        expect(nav.replace).toHaveBeenCalledTimes(1)
    })

    it.each(["unknown.thing:3", "sales.saledelivery", "x"])("warns and opens nothing for an unusable value %j", (raw) => {
        nav.search = `open=${raw}`
        render(tree())
        expect(screen.queryByText(/open:/)).toBeNull()
        expect(toastWarning).toHaveBeenCalledTimes(1)
        expect(nav.replace).toHaveBeenCalledWith("/sales/orders", { scroll: false })
    })
})

/** Guarda estricta: un formulario sucio bloquea abrir, cambiar de pestaña, cerrar y salir hasta decidir. */
describe("GlobalModalProvider unsaved-changes guard", () => {
    function DirtyForm({ save = async () => true }: { save?: () => Promise<boolean> }) {
        const { registerDirty } = useGlobalModals()
        const state = React.useRef({ dirty: true, discarded: 0 })
        useEffect(() => registerDirty({
            name: "OV-1",
            isDirty: () => state.current.dirty,
            discard: () => { state.current.dirty = false; state.current.discarded++ },
            save: async () => { const ok = await save(); if (ok) state.current.dirty = false; return ok },
        }), [registerDirty, save])
        return null
    }

    const setupDirty = (save?: () => Promise<boolean>) => render(
        <GlobalModalProvider>
            <Controls />
            <DirtyForm save={save} />
            <Link href="/inventory/products">ir-a-inventario</Link>
        </GlobalModalProvider>
    )

    it("blocks opening another document until the user decides (keep editing cancels)", async () => {
        setupDirty()
        click("abrir-despacho")
        expect(screen.queryByText(/open:/)).toBeNull()
        expect(await screen.findByText("Cambios sin guardar")).toBeInTheDocument()
        expect(screen.getByText("OV-1")).toBeInTheDocument()

        click("Seguir editando")
        await waitFor(() => expect(screen.queryByText("Cambios sin guardar")).toBeNull())
        expect(screen.queryByText(/open:/)).toBeNull()
    })

    it("discard continues with the pending open", async () => {
        setupDirty()
        click("abrir-despacho")
        click("Descartar y continuar")
        expect(await screen.findByText("open:sales.saledelivery:1")).toBeInTheDocument()
    })

    it("save continues only when the form was saved", async () => {
        const save = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true)
        setupDirty(save)

        click("abrir-despacho")
        click("Guardar y continuar")
        await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(screen.queryByText("Cambios sin guardar")).toBeNull())
        expect(screen.queryByText(/open:/)).toBeNull() // validación fallida: no continúa

        click("abrir-despacho")
        click("Guardar y continuar")
        expect(await screen.findByText("open:sales.saledelivery:1")).toBeInTheDocument()
    })

    it("asks before an internal link leaves the page and goes there only after the user decides", async () => {
        setupDirty()
        click("ir-a-inventario")
        expect(await screen.findByText("Cambios sin guardar")).toBeInTheDocument()
        expect(nav.push).not.toHaveBeenCalled()

        click("Descartar y continuar")
        await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/inventory/products"))
    })
})

/** ADR-0101: un drawer que monta la página (`?selected`) también ocupa una pestaña. */
describe("GlobalModalProvider page-mounted panel tabs", () => {
    function PageWithPanel({ onClose }: { onClose: () => void }) {
        const [open, setOpen] = React.useState(false)
        return (
            <>
                <Button onClick={() => setOpen(true)}>abrir-panel</Button>
                <EntityPanelTab label="contacts.contact" id={5} display="Ana" open={open} onClose={() => { onClose(); setOpen(false) }}>
                    {(visible) => <span>panel:{visible ? "visible" : "oculto"}</span>}
                </EntityPanelTab>
            </>
        )
    }

    const setupPanel = (onClose = vi.fn()) => {
        render(<GlobalModalProvider><PageWithPanel onClose={onClose} /><Controls /></GlobalModalProvider>)
        return onClose
    }

    it("registers the panel as the active tab and shows its drawer", () => {
        setupPanel()
        expect(screen.getByText("panel:oculto")).toBeInTheDocument()
        click("abrir-panel")
        expect(tabTitles()).toEqual(["tab:Ana*"])
        expect(screen.getByText("panel:visible")).toBeInTheDocument()
    })

    /** Panel cuyo formulario se cierra desde su propio envío (lo que hace `useDirtyGuard` + `panel.close()`). */
    function PageWithSavingPanel() {
        const [open, setOpen] = React.useState(false)
        const { registerDirty, runGuarded } = useGlobalModals()
        const submitting = React.useRef(false)
        useEffect(() => registerDirty({ isDirty: () => false, save: async () => true, discard: () => {}, isSubmitting: () => submitting.current }), [registerDirty])
        const close = () => runGuarded(() => setOpen(false))
        return (
            <>
                <Button onClick={() => setOpen(true)}>abrir-panel</Button>
                <Button onClick={() => { submitting.current = true; close(); submitting.current = false }}>guardar-panel</Button>
                <Button onClick={close}>cancelar-panel</Button>
                <EntityPanelTab label="contacts.contact" id={null} open={open} onClose={close}>
                    {(visible) => <span>panel:{visible ? "visible" : "oculto"}</span>}
                </EntityPanelTab>
                <SavedProbe />
            </>
        )
    }

    it("a panel closed by its own save announces the record; a cancel does not", () => {
        render(<GlobalModalProvider><PageWithSavingPanel /><Controls /></GlobalModalProvider>)
        click("abrir-panel")
        click("cancelar-panel")
        expect(screen.getByText("saved:none")).toBeInTheDocument()
        click("abrir-panel")
        click("guardar-panel")
        expect(screen.queryAllByText(/^tab:/)).toHaveLength(0)
        expect(screen.getByText("saved:contacts.contact:null")).toBeInTheDocument()
    })

    it("hides the drawer on the page tab but keeps the tab, and closing the tab asks the page to close it", () => {
        const onClose = setupPanel()
        click("abrir-panel")
        click("ver-pagina")
        expect(screen.getByText("panel:oculto")).toBeInTheDocument()
        expect(tabTitles()).toEqual(["tab:Ana"])
        click("cerrar:Ana")
        expect(onClose).toHaveBeenCalledTimes(1)
        expect(screen.queryAllByText(/^tab:/)).toHaveLength(0)
    })
})
