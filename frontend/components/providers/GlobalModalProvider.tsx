"use client"

import React, { createContext, useContext, useState, type ReactNode, useCallback, useMemo, useEffect, Suspense, lazy } from "react"
import { FilePlus2, type LucideIcon } from "lucide-react"
import dynamic from "next/dynamic"
import { ENTITY_DRAWERS, hasEntityDrawer } from "@/lib/entity-drawers"
import { formatEntityDisplay, getEntityName, getEntityMetadata, type EntityLabel } from "@/lib/entity-registry"
import { usePathname, useRouter } from "next/navigation"
import { getModuleIdFromPath, getEntityModule } from "@/lib/module-registry"
import { ErrorBoundary } from "@/components/ui/error-boundary"
import { PersistentPanelContext } from "@/components/ui/persistent-panel-context"

// El diálogo se monta solo al salir con cambios sin guardar; cargarlo bajo demanda evita el ciclo con `shared`.
const UnsavedChangesDialog = lazy(() =>
    import("@/components/shared/UnsavedChangesDialog").then((m) => ({ default: m.UnsavedChangesDialog })),
)
import { EntityViewBridge } from "./EntityViewBridge"
import { EntityViewProvider, type RecentSave, type SavedRecord } from "./EntityOpenerContext"
import { DirtyRegistry, type DirtyEntry } from "./dirtyGuardRegistry"
import { DocumentLinkReader } from "./DocumentLinkReader"
import { toast } from "sonner"
import type { OpenTarget } from "@/lib/document-navigation"

interface OpenEntityState {
    label: string
    id: number
    data?: unknown
    segmenter?: React.ReactNode
    /** Texto de la pestaña (p. ej. display_id). */
    display?: string
    /** Vista inicial de la ficha (`?view=`, ADR-0168). */
    view?: string
}

/**
 * Drawer que monta la propia página (edición por `?selected`, creación): ocupa una pestaña pero lo
 * renderiza la página, no el provider (`useEntityPanelTab`). `id` null = creación.
 */
export interface PanelTabState {
    label: string
    id: number | null
    /** Distingue dos paneles del mismo registro (p. ej. ficha y asignación de crédito de un contacto). */
    variant?: string
    /** Texto de la pestaña; por defecto "{Entidad} #{id}" o "Nuevo {entidad}". */
    display?: string
}

/** Nota de crédito/débito en emisión sobre una factura (pestaña propia, ver `openNoteWizard`). */
export interface NoteTabState {
    invoiceId: number
    noteType: "NOTA_CREDITO" | "NOTA_DEBITO"
    /** Texto de la pestaña (p. ej. el folio de la factura origen). */
    display?: string
}

/** Pestaña efímera del espacio de trabajo: un documento (`entity`), un drawer de la página (`panel`) o una nota en emisión (`note`). */
type WorkspaceTab =
    | ({ type: "entity" } & OpenEntityState)
    | ({ type: "panel" } & PanelTabState)
    | ({ type: "note" } & NoteTabState)

/** Ficha que se muestra como modal en vez de pestaña (ADR-0234). */
type ModalEntity = OpenEntityState & { anchor: string | null }

const entityKey = (label: string, id: number) => `${label}:${id}`
const noteKey = ({ invoiceId, noteType }: Pick<NoteTabState, "invoiceId" | "noteType">) => `note:${noteType}:${invoiceId}`
/** Clave de la pestaña de un drawer de la página (la usa `useEntityPanelTab` para saber si está activa). */
export const panelTabKey = ({ label, id, variant }: Pick<PanelTabState, "label" | "id" | "variant">) => `panel:${label}${variant ? `:${variant}` : ""}:${id ?? "new"}`
const panelKey = panelTabKey
const tabKey = (tab: WorkspaceTab) => {
    if (tab.type === "entity") return entityKey(tab.label, tab.id)
    if (tab.type === "note") return noteKey(tab)
    return panelKey(tab)
}

/** Vista de una pestaña para la barra (ADR-0101). */
export interface WorkspaceTabView {
    key: string
    kind: "entity" | "tool" | "panel"
    title: string
    /** Nombre del documento (contraparte o nombre propio), si la fila que lo abrió lo trae. */
    name?: string
    /** Ayuda al pasar el cursor: tipo y módulo del documento. */
    description: string
    icon: LucideIcon | null
    active: boolean
}

export interface OpenEntityOptions {
    display?: string
    /** Vista inicial de la ficha (p. ej. `execution`); la ficha que no la conoce la ignora (ADR-0168). */
    view?: string
}

interface PendingLeave {
    names: string[]
    action: () => void
    onCancel?: () => void
}

/** Último estado renderizado, legible desde handlers sin depender del cierre. Se escribe solo en efectos. */
class LiveMirror {
    modal: ModalEntity | null = null
    tabs: WorkspaceTab[] = []
    activeKey: string | null = null
    pending: PendingLeave | null = null
    /** Momento en que un formulario pidió cerrar durante su envío (el cierre del guardado). */
    private saveCloseAt = 0
    markSaveClose() { this.saveCloseAt = Date.now() }
    /** Consume la marca si el cierre es el de un guardado reciente. */
    takeSaveClose(): boolean {
        const recent = Date.now() - this.saveCloseAt < SAVE_CLOSE_WINDOW_MS
        this.saveCloseAt = 0
        return recent
    }
    sync(next: { tabs?: WorkspaceTab[]; activeKey?: string | null; pending?: PendingLeave | null; modal?: ModalEntity | null }) {
        if (next.modal !== undefined) this.modal = next.modal
        if (next.tabs !== undefined) this.tabs = next.tabs
        if (next.activeKey !== undefined) this.activeKey = next.activeKey
        if (next.pending !== undefined) this.pending = next.pending
    }
}

/** Wizard de NC/ND (pestaña propia, ver `openNoteWizard`). */
const NoteWizardTab = dynamic(
    () => import("@/features/orders").then(m => ({ default: m.NoteWizardTab })),
    { ssr: false },
)

/** Mesa de conciliación de una cartola (modal sobre el espacio de trabajo, ver `openWorkbench`; ADR-0219). */
const ReconciliationWorkbenchModal = dynamic(
    () => import("@/features/finance").then(m => ({ default: m.ReconciliationWorkbenchModal })),
    { ssr: false },
)

function entityTabLabel(entity: OpenEntityState): string {
    if (entity.display) return entity.display
    const data = (entity.data && typeof entity.data === 'object' ? entity.data : {}) as Record<string, unknown>
    const display = formatEntityDisplay(entity.label, { id: entity.id, ...data })
    return display || `${getEntityMetadata(entity.label)?.title ?? 'documento'} #${entity.id}`
}

function tabView(tab: WorkspaceTab, active: boolean, pageModuleId: string | undefined): WorkspaceTabView {
    if (tab.type === "note") {
        const isCredit = tab.noteType === "NOTA_CREDITO"
        const title = `${isCredit ? "NC" : "ND"}${tab.display ? ` · ${tab.display}` : ""}`
        const kind = isCredit ? "Nota de crédito" : "Nota de débito"
        return { key: noteKey(tab), kind: "tool", title, description: `Emitir ${kind.toLowerCase()}${tab.display ? ` sobre ${tab.display}` : ""}`, icon: FilePlus2, active }
    }
    const metadata = getEntityMetadata(tab.label)
    const documentModule = getEntityModule(tab.label)
    const title = tab.type === "panel"
        ? (tab.display ?? (tab.id === null ? `Nuevo ${metadata?.title?.toLowerCase() ?? "registro"}` : `${metadata?.title ?? "Registro"} #${tab.id}`))
        : entityTabLabel(tab)
    // Si el documento vive en otro módulo que la página, la pestaña lo dice (el riel no sigue al drill-down).
    const moduleNote = documentModule && documentModule.id !== pageModuleId ? ` · ${documentModule.label}` : ""
    const found = tab.type === "entity" ? getEntityName(tab.label, tab.data) : undefined
    const name = found && found !== title ? found : undefined
    return {
        key: tabKey(tab),
        kind: tab.type,
        title,
        name,
        description: `${metadata?.title ?? "Documento"} ${name ? `${name} · ` : ""}${title}${moduleNote}`,
        icon: metadata?.icon ?? null,
        active,
    }
}

/**
 * Dos pestañas con el mismo título (dos registros que comparten número o nombre) se distinguen con
 * ` (2)`, ` (3)` por orden de apertura (ADR-0152). La primera conserva el título original.
 */
export function disambiguateTitles(views: WorkspaceTabView[]): WorkspaceTabView[] {
    const seen = new Map<string, number>()
    return views.map(view => {
        const shown = `${view.name ?? ""}|${view.title}`
        const n = (seen.get(shown) ?? 0) + 1
        seen.set(shown, n)
        return n === 1 ? view : { ...view, title: `${view.title} (${n})` }
    })
}

interface GlobalModalActionsContextType {
    /**
     * Abre el documento registrado en lib/entity-drawers.tsx como pestaña (o activa la pestaña si ya
     * está abierta). Avisa en consola si no hay drawer registrado.
     */
    openEntity: (label: string, id: number, data?: unknown, segmenter?: React.ReactNode, options?: OpenEntityOptions) => void
    /** Cierra todas las pestañas (documentos y herramientas). */
    closeEntity: () => void
    /** Abre una herramienta (p. ej. la calculadora) como pestaña. */
    /**
     * Abre la mesa de conciliación de una cartola como pestaña propia del espacio de trabajo (o activa
     * la existente). Es la vía canónica: nunca un drawer ni una página nueva.
     */
    openWorkbench: (statementId: number) => void
    /**
     * Abre el wizard de nota de crédito/débito sobre una factura como pestaña propia del espacio de
     * trabajo (o activa la existente). La pestaña conserva lo ingresado al cambiar de pestaña.
     */
    openNoteWizard: (note: NoteTabState) => void
    /**
     * Registra un drawer montado por la página como pestaña activa (`useEntityPanelTab`). `onClose` se
     * invoca cuando el usuario cierra la pestaña (×, Delete): la página debe cerrar su drawer. Devuelve
     * la función que la retira.
     */
    registerPanelTab: (panel: PanelTabState, onClose: () => void) => () => void
    /** Activa una pestaña (con guarda de cambios sin guardar). */
    activateTab: (key: string) => void
    /** Vuelve a la pestaña de la página (lista) sin cerrar las demás (con guarda de cambios sin guardar). */
    showPage: () => void
    /** Cierra una pestaña (con guarda de cambios sin guardar). */
    closeTab: (key: string) => void
    /** Cierra varias pestañas con una sola decisión de la guarda de cambios sin guardar. */
    closeTabs: (keys: string[]) => void
    /**
     * Fija el texto con que se nombra un documento en su pestaña ("OV-000183").
     * Lo llama la ficha cuando carga su número (ADR-0083). No-op si no está abierta.
     */
    setEntityDisplay: (label: string, id: number, display: string) => void
    /** Registra un formulario en la guarda de cambios sin guardar. Devuelve la función que lo retira. */
    registerDirty: (entry: DirtyEntry) => () => void
    /**
     * Ejecuta `action` ya, o tras la decisión del usuario si hay formularios sucios
     * (Guardar y continuar / Descartar y continuar; "Seguir editando" la cancela).
     */
    runGuarded: (action: () => void, onCancel?: () => void) => void
    /** Versión con promesa de `runGuarded`: resuelve `true` si se puede continuar. */
    requestLeave: () => Promise<boolean>
    registerSheet: (id: string, fullWidth: number, priority: number, forceCollapse?: boolean) => void
    unregisterSheet: (id: string) => void
}

interface GlobalModalStateContextType {
    /** Hay al menos un documento abierto en pestañas. */
    isSubModalActive: boolean
    /** Pestañas efímeras de la página, en orden de apertura (ADR-0101). */
    tabs: WorkspaceTabView[]
    isEntityOpen: (label: string, id: number) => boolean
    /** Registro de la pestaña activa (null si la activa es la página, una herramienta o un panel). */
    activeEntity: { label: string; id: number } | null
    getSheetOffset: (id: string) => number
    getSheetIndex: (id: string) => number
    isSheetCollapsed: (id: string) => boolean
    expandedSheetWidth: number
    totalSheetsWidth: number
}

const GlobalModalActionsContext = createContext<GlobalModalActionsContextType | undefined>(undefined)
const GlobalModalStateContext = createContext<GlobalModalStateContextType | undefined>(undefined)

type CombinedContextType = GlobalModalActionsContextType & GlobalModalStateContextType

/** Pestaña que queda activa al cerrar la `index`: la vecina de la derecha o, si no hay, la de la izquierda. */
function neighbourKey(tabs: WorkspaceTab[], index: number): string | null {
    const next = tabs[index + 1] ?? tabs[index - 1]
    return next ? tabKey(next) : null
}

/**
 * Pestaña que queda activa al cerrar la `index`: la que la abrió (`origin`; null = la página) si sigue
 * abierta; si no se conoce o ya se cerró, la vecina.
 */
function returnKey(tabs: WorkspaceTab[], index: number, origin: string | null | undefined): string | null {
    if (origin === null) return null
    if (origin !== undefined && tabs.some(tab => tabKey(tab) === origin)) return origin
    return neighbourKey(tabs, index)
}

/** Un formulario sucio que bloquea una acción a menos de esto de terminar su envío: cierre fuera del envío. */
const LATE_CLOSE_MS = 1000

/**
 * Aviso de desarrollo: la guarda bloqueó justo después de un envío del mismo formulario. Casi siempre es
 * un drawer que cierra tras guardar fuera del callback de `handleSubmit` (ver `useDirtyGuard`).
 */
function warnLateClose(dirty: DirtyEntry[]) {
    if (process.env.NODE_ENV === "production") return
    const now = Date.now()
    for (const entry of dirty) {
        const at = entry.submittedAt?.() ?? 0
        if (at > 0 && now - at < LATE_CLOSE_MS) {
            console.warn(
                `[useDirtyGuard] "${entry.name ?? "formulario"}" pidió cerrarse ${now - at} ms después de terminar su envío y la guarda lo bloqueó. ` +
                "Cierra el drawer dentro del callback de handleSubmit (await de la mutación, sin setTimeout ni guardar desde otro modal).",
            )
        }
    }
}

/** Ventana en la que el cierre de un panel cuenta como el de su guardado (la URL se actualiza en diferido). */
const SAVE_CLOSE_WINDOW_MS = 3000

export function GlobalModalProvider({ children }: { children: ReactNode }) {
    // ADR-0101: pestañas efímeras por página (documentos y herramientas); solo la activa se monta.
    const [tabs, setTabs] = useState<WorkspaceTab[]>([])
    const [activeKey, setActiveKey] = useState<string | null>(null)
    const activeTab = tabs.find(tab => tabKey(tab) === activeKey) ?? null
    const pathname = usePathname()
    const router = useRouter()
    const pageModuleId = getModuleIdFromPath(pathname)
    // ADR-0234: ficha modal (la OT). `anchor` es la pestaña sobre la que se abrió: si desde ella se abre
    // otro documento queda oculta, y reaparece al cerrarlo y volver ahí.
    const [modal, setModal] = useState<ModalEntity | null>(null)
    const visibleModal = modal && modal.anchor === activeKey ? modal : null
    const [sheetStack, setSheetStack] = useState<{id: string, width: number, priority: number, forced: boolean}[]>([])
    const [windowWidth, setWindowWidth] = useState(typeof window !== 'undefined' ? window.innerWidth : 1600)

    // Las pestañas son efímeras por página: al cambiar de ruta se cierran todas.
    const [trackedPath, setTrackedPath] = useState(pathname)
    // Pestaña desde la que se abrió cada pestaña (null = la página): al cerrarla se vuelve allí.
    const [origins] = useState(() => new Map<string, string | null>())
    // Último registro guardado desde una pestaña: la colección de la página resalta su fila.
    const [savedRecord, setSavedRecord] = useState<SavedRecord | null>(null)
    if (trackedPath !== pathname) {
        setTrackedPath(pathname)
        setTabs([])
        setActiveKey(null)
        setSavedRecord(null)
        setModal(null)
    }

    useEffect(() => {
        if (typeof window === 'undefined') return
        const handleResize = () => setWindowWidth(window.innerWidth)
        window.addEventListener('resize', handleResize)
        return () => window.removeEventListener('resize', handleResize)
    }, [])

    // Espejo mutable del último estado para los handlers (no son refs de render: se escriben solo en efectos).
    const [live] = useState(() => new LiveMirror())
    useEffect(() => { live.sync({ tabs, activeKey, modal }) }, [live, tabs, activeKey, modal])

    // Guarda de cambios sin guardar: un formulario sucio bloquea abrir, cambiar de pestaña y cerrar hasta decidir.
    const [registry] = useState(() => new DirtyRegistry())
    const [pendingLeave, setPendingLeave] = useState<PendingLeave | null>(null)
    const [savingLeave, setSavingLeave] = useState(false)

    useEffect(() => { live.sync({ pending: pendingLeave }) }, [live, pendingLeave])

    const runGuarded = useCallback((action: () => void, onCancel?: () => void) => {
        if (registry.isSubmitting()) live.markSaveClose()
        const dirty = registry.dirtyEntries()
        if (dirty.length === 0) { action(); return }
        warnLateClose(dirty)
        // Ya hay una decisión en curso: la nueva petición se cancela, no se encola.
        if (live.pending) { onCancel?.(); return }
        const current = live.tabs.find(tab => tabKey(tab) === live.activeKey)
        const shownModal = live.modal && live.modal.anchor === live.activeKey ? live.modal : null
        const document = shownModal ?? (current?.type === "entity" ? current : null)
        const fallback = document ? entityTabLabel(document) : "Este formulario"
        setPendingLeave({ names: dirty.map(e => e.name ?? fallback), action, onCancel })
    }, [registry, live])

    const requestLeave = useCallback(
        () => new Promise<boolean>(resolve => runGuarded(() => resolve(true), () => resolve(false))),
        [runGuarded],
    )

    const keepEditing = useCallback(() => {
        live.pending?.onCancel?.()
        setPendingLeave(null)
    }, [live])

    const closeEntity = useCallback(() => { origins.clear(); setTabs([]); setActiveKey(null); setModal(null) }, [origins])

    /** Quita una pestaña y, si era la activa, vuelve a la que la abrió (o a la vecina). */
    const removeTab = useCallback((key: string) => {
        const current = live.tabs
        const index = current.findIndex(tab => tabKey(tab) === key)
        if (index === -1) return
        const origin = origins.get(key)
        if (live.activeKey === key) setActiveKey(returnKey(current, index, origin))
        // Las pestañas abiertas desde esta vuelven ahora a su origen.
        origins.delete(key)
        for (const [child, parent] of origins) if (parent === key) origins.set(child, origin ?? null)
        setTabs(prev => prev.filter(tab => tabKey(tab) !== key))
    }, [live, origins])

    const markSaved = useCallback((label: string, id: number | null) => setSavedRecord({ label, id, at: Date.now() }), [])

    // Los drawers de la página (panel) los cierra su página: la pestaña se retira cuando se desmonta el registro.
    const [panelClosers] = useState(() => new Map<string, () => void>())

    const closeTab = useCallback((key: string) => runGuarded(() => {
        const closePanel = panelClosers.get(key)
        if (closePanel) closePanel()
        else removeTab(key)
    }), [runGuarded, removeTab, panelClosers])

    const closeTabs = useCallback((keys: string[]) => runGuarded(() => {
        const closing = new Set(keys)
        for (const key of closing) panelClosers.get(key)?.()
        for (const key of closing) origins.delete(key)
        for (const [child, parent] of origins) if (parent !== null && closing.has(parent)) origins.set(child, null)
        setTabs(prev => prev.filter(tab => tab.type === "panel" || !closing.has(tabKey(tab))))
        setActiveKey(prev => (prev !== null && closing.has(prev) ? null : prev))
    }), [runGuarded, panelClosers, origins])

    // Como en un navegador: si el usuario cambia de pestaña a mano, las dos involucradas olvidan su origen
    // y al cerrarlas se activa la vecina. Volver al origen solo aplica al flujo abrir → trabajar → cerrar.
    const forgetOrigins = useCallback((...keys: (string | null)[]) => {
        for (const key of keys) if (key !== null) origins.delete(key)
    }, [origins])

    const activateTab = useCallback((key: string) => {
        if (key === live.activeKey) return
        runGuarded(() => { forgetOrigins(live.activeKey, key); setActiveKey(key); setModal(null) })
    }, [runGuarded, live, forgetOrigins])

    const showPage = useCallback(() => {
        if (live.activeKey === null) return
        runGuarded(() => { forgetOrigins(live.activeKey); setActiveKey(null); setModal(null) })
    }, [runGuarded, live, forgetOrigins])

    const resolveLeave = useCallback(async (mode: "save" | "discard") => {
        const pending = pendingLeave
        if (!pending) return
        const dirty = registry.dirtyEntries()
        if (mode === "save") {
            setSavingLeave(true)
            let ok = true
            for (const entry of dirty) {
                if (!(await entry.save())) { ok = false; break }
            }
            setSavingLeave(false)
            setPendingLeave(null)
            if (ok) pending.action()
            else pending.onCancel?.()
            return
        }
        dirty.forEach(entry => entry.discard())
        setPendingLeave(null)
        pending.action()
    }, [pendingLeave, registry])

    useEffect(() => {
        if (typeof window === "undefined") return
        const onBeforeUnload = (event: BeforeUnloadEvent) => {
            if (!registry.hasDirty()) return
            event.preventDefault()
            event.returnValue = ""
        }
        window.addEventListener("beforeunload", onBeforeUnload)
        return () => window.removeEventListener("beforeunload", onBeforeUnload)
    }, [registry])

    // Salir de la página cierra las pestañas: un enlace interno con cambios sin guardar pasa por la guarda.
    useEffect(() => {
        const onClick = (event: MouseEvent) => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
            if (!registry.hasDirty()) return
            const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null
            if (!anchor || (anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) return
            // Enlace de documento (ADR-0168): su clic abre la pestaña en sitio y pasa por la guarda allí.
            if (anchor.hasAttribute("data-document-link")) return
            const url = new URL(anchor.href, window.location.href)
            if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return
            event.preventDefault()
            event.stopPropagation()
            runGuarded(() => router.push(url.pathname + url.search + url.hash))
        }
        document.addEventListener("click", onClick, true)
        return () => document.removeEventListener("click", onClick, true)
    }, [registry, runGuarded, router])

    const setEntityDisplay = useCallback((label: string, id: number, display: string) => {
        setTabs(prev => prev.some(t => t.type === "entity" && t.label === label && t.id === id && t.display !== display)
            ? prev.map(t => (t.type === "entity" && t.label === label && t.id === id ? { ...t, display } : t))
            : prev)
    }, [])

    /** Añade la pestaña (o solo la activa si ya existe). Sin tope: la barra comprime y desplaza las pestañas. */
    const addTab = useCallback((tab: WorkspaceTab) => {
        const key = tabKey(tab)
        // Abierta desde una ficha modal: al cerrarla se vuelve a la pestaña de abajo, donde esta reaparece.
        const fromModal = live.modal !== null && live.modal.anchor === live.activeKey
        if (fromModal || !live.tabs.some(t => tabKey(t) === key)) origins.set(key, live.activeKey === key ? null : live.activeKey)
        if (fromModal && live.activeKey === key) setModal(null)
        setTabs(prev => (prev.some(t => tabKey(t) === key) ? prev : [...prev, tab]))
        setActiveKey(key)
    }, [live, origins])

    const openEntity = useCallback((label: string, id: number, data?: unknown, segmenter?: React.ReactNode, options?: OpenEntityOptions) => {
        if (!hasEntityDrawer(label)) {
            console.warn(`[GlobalModalProvider] No drawer registered for entity "${label}". Register it in lib/entity-drawers.tsx.`)
            return
        }
        const entity: OpenEntityState = { label, id, data, segmenter, display: options?.display, view: options?.view }
        if (getEntityMetadata(label)?.presentation === "modal") {
            if (live.modal?.anchor === live.activeKey && live.modal?.label === label && live.modal.id === id) return
            runGuarded(() => setModal({ ...entity, anchor: live.activeKey }))
            return
        }
        const key = entityKey(label, id)
        const overModal = live.modal !== null && live.modal.anchor === live.activeKey
        if (live.activeKey === key && !overModal) return
        runGuarded(() => addTab({ type: "entity", ...entity }))
    }, [runGuarded, live, addTab])

    // Enlace profundo `?open=` (ADR-0168): llega tras el reinicio por cambio de ruta, cuando el espejo
    // `live` aún refleja la página anterior; por eso no consulta `live.activeKey` como `openEntity`.
    const openFromLink = useCallback((target: OpenTarget | null, raw: string) => {
        if (!target || !hasEntityDrawer(target.label)) {
            toast.warning("No se pudo abrir el documento del enlace", { description: `Referencia no reconocida: ${raw}` })
            return
        }
        const entity: OpenEntityState = { label: target.label, id: target.id, view: target.view }
        // Sin `live`: aún refleja la página anterior. Tras cambiar de ruta no hay pestaña activa (`anchor` null).
        if (getEntityMetadata(target.label)?.presentation === "modal") runGuarded(() => setModal({ ...entity, anchor: null }))
        else runGuarded(() => addTab({ type: "entity", ...entity }))
    }, [runGuarded, addTab])

    const registerPanelTab = useCallback((panel: PanelTabState, onClose: () => void) => {
        const tab: WorkspaceTab = { type: "panel", ...panel }
        const key = tabKey(tab)
        panelClosers.set(key, onClose)
        addTab(tab)
        return () => {
            panelClosers.delete(key)
            // El panel se cerró justo tras pedirlo su envío: fue un guardado (la lista resalta la fila).
            if (live.takeSaveClose()) markSaved(panel.label, panel.id)
            removeTab(key)
        }
    }, [addTab, removeTab, panelClosers, live, markSaved])

    const [workbenchStatementId, setWorkbenchStatementId] = useState<number | null>(null)
    const openWorkbench = useCallback((statementId: number) => setWorkbenchStatementId(statementId), [])

    const openNoteWizard = useCallback((note: NoteTabState) => {
        if (live.activeKey === noteKey(note)) return
        runGuarded(() => addTab({ type: "note", ...note }))
    }, [runGuarded, live, addTab])

    const registerSheet = useCallback((id: string, fullWidth: number, priority: number, forced: boolean = false) => {
        setSheetStack(prev => {
            const existingIndex = prev.findIndex(s => s.id === id)
            const newStack = [...prev]
            if (existingIndex !== -1) {
                if (prev[existingIndex].width === fullWidth && prev[existingIndex].forced === forced && prev[existingIndex].priority === priority) return prev
                newStack[existingIndex] = { id, width: fullWidth, priority, forced }
            } else {
                newStack.push({ id, width: fullWidth, priority, forced })
            }
            newStack.sort((a, b) => a.priority - b.priority)
            return newStack
        })
    }, [])

    const unregisterSheet = useCallback((id: string) => {
        setSheetStack(prev => {
            if (!prev.find(s => s.id === id)) return prev
            return prev.filter(s => s.id !== id)
        })
    }, [])

    const getSheetOffset = useCallback((id: string) => {
        const index = sheetStack.findIndex(s => s.id === id)
        if (index === -1 || index === 0) return 0

        let totalOffset = 0
        for (let i = 0; i < index; i++) {
            const sheet = sheetStack[i]
            if (!sheet.forced) {
                totalOffset += sheet.width
            }
        }

        const currentSheet = sheetStack[index]
        const maxOffset = Math.max(0, windowWidth - currentSheet.width - 96)
        return Math.min(totalOffset, maxOffset)
    }, [sheetStack, windowWidth])

    const getSheetIndex = useCallback((id: string) => {
        return sheetStack.findIndex(s => s.id === id)
    }, [sheetStack])

    const isSheetCollapsed = useCallback((id: string) => {
        const index = sheetStack.findIndex(s => s.id === id)
        if (index === -1) return false
        return !!sheetStack[index].forced
    }, [sheetStack])

    const totalSheetsWidth = useMemo(() => {
        let total = 0
        sheetStack.forEach((sheet) => {
            if (!sheet.forced) {
                total += sheet.width
            }
        })

        const minCanvasWidth = Math.max(400, windowWidth * 0.3)
        const maxTotalWidth = Math.max(0, windowWidth - minCanvasWidth - 96)
        return Math.min(total, maxTotalWidth)
    }, [sheetStack, windowWidth])

    const expandedSheetWidth = totalSheetsWidth

    useEffect(() => {
        if (typeof window === 'undefined') return
        if (expandedSheetWidth > 0) {
            document.body.setAttribute('data-side-panel-width', String(expandedSheetWidth))
        } else {
            document.body.removeAttribute('data-side-panel-width')
        }
    }, [expandedSheetWidth])

    const actionsValue = useMemo(() => ({
        openEntity,
        closeEntity,
        openWorkbench,
        openNoteWizard,
        registerPanelTab,
        activateTab,
        showPage,
        closeTab,
        closeTabs,
        setEntityDisplay,
        registerDirty: (entry: DirtyEntry) => registry.register(entry),
        runGuarded,
        requestLeave,
        registerSheet,
        unregisterSheet,
    }), [openEntity, closeEntity, openWorkbench, openNoteWizard, registerPanelTab, activateTab, showPage, closeTab, closeTabs, setEntityDisplay, registry, runGuarded, requestLeave, registerSheet, unregisterSheet])

    const tabViews = useMemo(
        () => disambiguateTitles(tabs.map(tab => tabView(tab, tabKey(tab) === activeKey, pageModuleId))),
        [tabs, activeKey, pageModuleId],
    )

    const isEntityOpen = useCallback(
        (label: string, id: number) =>
            (modal?.label === label && modal.id === id)
            || tabs.some(tab => tab.type === "entity" && tab.label === label && tab.id === id),
        [tabs, modal],
    )

    const hasEntityTab = tabs.length > 0 || modal !== null

    const stateValue = useMemo(() => ({
        isSubModalActive: hasEntityTab,
        tabs: tabViews,
        isEntityOpen,
        activeEntity: ((): { label: string; id: number } | null => {
            if (visibleModal) return { label: visibleModal.label, id: visibleModal.id }
            const current = tabs.find(tab => tabKey(tab) === activeKey)
            return current?.type === "entity" ? { label: current.label, id: current.id } : null
        })(),
        getSheetOffset,
        getSheetIndex,
        isSheetCollapsed,
        expandedSheetWidth,
        totalSheetsWidth
    }), [hasEntityTab, tabViews, isEntityOpen, tabs, activeKey, visibleModal, getSheetOffset, getSheetIndex, isSheetCollapsed, expandedSheetWidth, totalSheetsWidth])

    // X / Escape / clic fuera cierran la pestaña activa (con guarda).
    const handleDrawerOpenChange = useCallback((open: boolean) => {
        if (!open && live.activeKey) closeTab(live.activeKey)
    }, [closeTab, live])

    // Tras guardar, la pestaña ya cumplió su función: se cierra sin guarda.
    const closeActiveTab = useCallback(() => {
        const key = live.activeKey
        if (!key) return
        const tab = live.tabs.find(t => tabKey(t) === key)
        if (tab?.type === "entity") markSaved(tab.label, tab.id)
        removeTab(key)
    }, [removeTab, live, markSaved])

    // Etiquetas con un panel de creación abierto: su colección toma la foto de filas para hallar la nueva.
    const creatingKey = tabs.filter(tab => tab.type === "panel" && tab.id === null).map(tab => (tab.type === "panel" ? tab.label : "")).join("|")
    const recentSave = useMemo<RecentSave>(
        () => ({ saved: savedRecord, creating: creatingKey ? creatingKey.split("|") : [] }),
        [savedRecord, creatingKey],
    )

    const renderActiveTab = () => {
        if (!activeTab) return null
        if (activeTab.type === "entity") {
            const render = ENTITY_DRAWERS[activeTab.label]
            if (!render) return null
            return (
                // key: cada documento monta su drawer desde cero al activarse
                <React.Fragment key={entityKey(activeTab.label, activeTab.id)}>
                    {render({
                        id: activeTab.id,
                        data: activeTab.data,
                        open: true,
                        onOpenChange: handleDrawerOpenChange,
                        onSuccess: closeActiveTab,
                        segmenter: activeTab.segmenter,
                        view: activeTab.view,
                    })}
                </React.Fragment>
            )
        }
        return null
    }

    const closeModal = (open: boolean) => { if (!open) runGuarded(() => setModal(null)) }

    const renderModal = () => {
        if (!visibleModal) return null
        const render = ENTITY_DRAWERS[visibleModal.label]
        if (!render) return null
        return (
            <React.Fragment key={entityKey(visibleModal.label, visibleModal.id)}>
                {render({
                    id: visibleModal.id,
                    data: visibleModal.data,
                    open: true,
                    onOpenChange: closeModal,
                    onSuccess: () => { markSaved(visibleModal.label, visibleModal.id); setModal(null) },
                    segmenter: visibleModal.segmenter,
                    view: visibleModal.view,
                })}
            </React.Fragment>
        )
    }

    // La nota en emisión vive mientras su pestaña exista (conserva lo ingresado).
    const noteTabs = tabs.filter((tab): tab is Extract<WorkspaceTab, { type: "note" }> => tab.type === "note")

    return (
        <GlobalModalActionsContext.Provider value={actionsValue}>
        <GlobalModalStateContext.Provider value={stateValue}>
        <EntityViewBridge openEntity={openEntity} recentSave={recentSave}>
            {children}
            <Suspense fallback={null}>
                <DocumentLinkReader onOpen={openFromLink} />
            </Suspense>
            {workbenchStatementId !== null && (
                <ErrorBoundary variant="inline">
                    <ReconciliationWorkbenchModal
                        key={workbenchStatementId}
                        statementId={workbenchStatementId}
                        onClose={() => setWorkbenchStatementId(null)}
                    />
                </ErrorBoundary>
            )}
            {/* Fuera del contexto de panel: aquí los modales son modales. */}
            <ErrorBoundary variant="inline">{renderModal()}</ErrorBoundary>
            <ErrorBoundary variant="inline">
                <PersistentPanelContext.Provider value={true}>
                    {renderActiveTab()}
                    {noteTabs.map(note => {
                        const key = noteKey(note)
                        return (
                            <NoteWizardTab
                                key={key}
                                invoiceId={note.invoiceId}
                                noteType={note.noteType}
                                open={activeKey === key}
                                onOpenChange={handleDrawerOpenChange}
                            />
                        )
                    })}
                </PersistentPanelContext.Provider>
            </ErrorBoundary>
            {pendingLeave !== null && (
                <Suspense fallback={null}>
                    <UnsavedChangesDialog
                        open
                        names={pendingLeave.names}
                        saving={savingLeave}
                        onSave={() => { void resolveLeave("save") }}
                        onDiscard={() => { void resolveLeave("discard") }}
                        onKeepEditing={keepEditing}
                    />
                </Suspense>
            )}
        </EntityViewBridge>
        </GlobalModalStateContext.Provider>
        </GlobalModalActionsContext.Provider>
    )
}

export function useGlobalModalActions() {
    const context = useContext(GlobalModalActionsContext)
    if (context === undefined) {
        throw new Error("useGlobalModalActions must be used within a GlobalModalProvider")
    }
    return context
}

/** Como `useGlobalModalActions` pero devuelve `undefined` fuera del provider (hooks compartidos, stories). */
/**
 * Ámbito de navegación: dentro de `children`, `openEntity` (y el opener de las colecciones) usan
 * `open` en lugar de la pila global de pestañas. El resto de acciones se heredan tal cual. Lo usa el
 * POS para apilar documentos en su propio panel (los documentos abiertos desde él no salen a la app).
 */
export function EntityNavigationScope({
    open,
    openNote,
    children,
}: {
    open: (label: string, id: number, data?: unknown, options?: OpenEntityOptions) => void
    /** Si se indica, el asistente de NC/ND se abre aquí (apilado) en lugar de como pestaña global. */
    openNote?: (note: NoteTabState) => void
    children: ReactNode
}) {
    const actions = useOptionalGlobalModalActions()
    const scopedActions = useMemo(
        () => (actions
            ? {
                ...actions,
                openEntity: (label: string, id: number, data?: unknown, _segmenter?: ReactNode, options?: OpenEntityOptions) => open(label, id, data, options),
                ...(openNote ? { openNoteWizard: openNote } : {}),
            }
            : undefined),
        [actions, open, openNote],
    )
    const opener = useMemo(
        () => ({
            open: (label: EntityLabel, id: number, row: unknown) => open(label, id, row, undefined),
            labelOf: (label: EntityLabel) => getEntityMetadata(label)?.titlePlural,
        }),
        [open],
    )
    return (
        <GlobalModalActionsContext.Provider value={scopedActions}>
            <EntityViewProvider opener={opener}>{children}</EntityViewProvider>
        </GlobalModalActionsContext.Provider>
    )
}

export function useOptionalGlobalModalActions() {
    return useContext(GlobalModalActionsContext)
}

/** Como `useGlobalModals` pero devuelve `undefined` fuera del provider (vistas montadas en tests o stories). */
export function useOptionalGlobalModals(): CombinedContextType | undefined {
    const actions = useContext(GlobalModalActionsContext)
    const state = useContext(GlobalModalStateContext)
    return actions && state ? { ...actions, ...state } : undefined
}

export function useGlobalModals(): CombinedContextType {
    const actions = useContext(GlobalModalActionsContext)
    const state = useContext(GlobalModalStateContext)
    if (actions === undefined || state === undefined) {
        throw new Error("useGlobalModals must be used within a GlobalModalProvider")
    }
    return { ...actions, ...state }
}

/**
 * Id del registro de `label` cuya pestaña está activa, o null (ADR-0168). Lo usan las listas para resaltar
 * su fila; abrir una fila es `openEntity`. `label = null` lo desactiva (listas con selección propia, p. ej. POS).
 */
export function useActiveEntityId(label: string | null): number | null {
    const state = useContext(GlobalModalStateContext)
    const active = state?.activeEntity
    return label && active?.label === label ? active.id : null
}
