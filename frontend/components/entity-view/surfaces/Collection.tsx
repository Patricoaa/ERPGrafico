"use client"

import * as React from "react"
import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, BarChart3, CalendarRange, ChevronDown, ChevronRight, Download, FileText, Kanban, LayoutGrid, Rows3, type LucideIcon } from "lucide-react"
import { useRegisterAnalytics } from "@/components/providers/HeaderProvider"
import { AnalyticsDrillDownProvider, AppliedFilters, BaseModal, BulkActionButtons, Banner, CardRail, DataTablePagination, EmptyState, EntityCard, ResultCountProvider, SelectionDock, SelectionRing, UnifiedSearchBar, bindUnifiedSearch, formatResultCount, useEmbeddedSurface, useRegisterRecordCount, type AnalyticsDrillDownFilter, type BulkAction, type CardRailTone } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { resolveStatus, type BadgeIntent } from "@/lib/badge-resolvers"
import { getEntityIcon } from "@/lib/entity-registry"
import type { FacetCounts } from "@/lib/facets"
import { loadErrorCopy } from "@/lib/errors"
import { cn } from "@/lib/utils"
import {
    alignOf,
    entityName,
    fieldById,
    readValue,
    resolveField,
    resolveOptions,
    type CardLayout,
    type CardSection,
    type CardTone,
    type Entity,
    type EntityIdentity,
    type EntitySpec,
    type ExportFormat,
    type FieldDef,
    type FieldId,
    type FieldMap,
    type TableLayout,
} from "../core/define-entity"
import { toNumber } from "../core/formatters"
import { getValueKind, type Align, type Surface, type ValueKind } from "../core/value-kinds"
import type { CollectionGroup, CollectionPaging, CollectionRow, CollectionTable, CollectionTableRow, EntityCollection, RowDragSpec, RowDropSpec, RowTone } from "../core/use-entity-collection"
import { useDraggable, useDroppable } from "@dnd-kit/core"
import { CSS } from "@dnd-kit/utilities"
import { useIsMobile } from "@/hooks/useIsMobile"
import { ALIGN_FLEX, ALIGN_TEXT } from "../core/align"
import { useEntityOpener } from "./EntityViewProvider"
import { useSavedRowFlash } from "./useSavedRowFlash"
import type { CollectionQuery } from "./useCollectionQuery"
import type { AnalyticsScope } from "./useCollectionAnalytics"
import { activeCount, FilterMenu, FilterMenuBody, type FilterMenuHandle, type MenuFilter } from "./toolbar/FilterMenu"
import { ColumnsMenu, DisplayMenuBody, GroupMenu, LayoutToggle, GroupMenuBody, SortMenu, SortMenuBody, ViewTabs } from "./toolbar/QueryMenus"
import { SettingsMenu } from "./toolbar/SettingsMenu"

// ─── Context ─────────────────────────────────────────────────────────────────

/**
 * Layouts of the collection. `kanban` / `timeline` are rendered by the page itself: `Collection.View` yields to it.
 * Analytics is not a layout: `Collection.Analytics` opens in a modal (ADR-0158 §11).
 */
export type CollectionViewMode = "table" | "card" | "kanban" | "timeline"
export type SelectionMode = "none" | "bulk" | "panel"

/** What the surfaces read from the entity: label and fields (the literal field-id map `F` is erased). */
type EntityRef<T> = EntityIdentity & Pick<EntitySpec<T, FieldMap<T>>, "fields" | "export" | "tree">

interface CollectionContextValue<T extends CollectionRow> {
    collection: Omit<EntityCollection<T, FieldMap<T>>, "entity"> & { entity: EntityRef<T> }
    actions?: (row: T, surface: "table" | "card") => React.ReactNode
    open: (row: T) => void
    canOpen: boolean
    selection: SelectionMode
    selectedId?: string | null
    view: CollectionViewMode
    setView: (view: CollectionViewMode) => void
    label: string
    /** The Root has a `Collection.Analytics` child. */
    hasAnalytics: boolean
    /** The toolbar draws the analytics button only when there is no tab bar to host it. */
    showsAnalyticsButton: boolean
    analyticsOpen: boolean
    setAnalyticsOpen: (open: boolean) => void
    /** Scope of the analytics modal, when the screen lets the user switch it («Analizar sin filtros»). */
    analyticsScope: { value: AnalyticsScope; onChange: (scope: AnalyticsScope) => void } | null
    /** Query state when the entity declares `query` (ADR-0158 stage 3): the toolbar renders the command bar. */
    query: CollectionQuery<string> | null
    /** Per-option counts of the filters with `counts: true` (`facets/`, ADR-0158 §8). */
    facets: FacetCounts | null
    /** Columns of the mounted table layout (registered by the table surface) and the ones the user hid. */
    tableColumns: { ids: readonly string[]; primary: string } | null
    /** `Collection.View` was given a `card` layout: the toolbar offers the card toggle (ADR-0210). */
    hasCard: boolean
    registerCard: (hasCard: boolean) => void
    registerTableColumns: (columns: { ids: readonly string[]; primary: string } | null) => void
    hiddenColumns: ReadonlySet<string>
    setColumnVisible: (id: string, visible: boolean) => void
    /** Row just saved from a workspace tab (ADR-0101): highlighted briefly so the change is visible. */
    flashId: string | null
}

/**
 * One context serves every row type, so it is stored as `unknown` (providing a typed value needs no
 * cast). Reading it back as `T` is the single bridge (R7): `Collection.*` children only render inside
 * the `Root` that provided that same `T`.
 */
const CollectionContext = React.createContext<unknown>(null)

function useCollectionContext<T extends CollectionRow>(): CollectionContextValue<T> {
    const ctx = React.useContext(CollectionContext)
    if (ctx === null) throw new Error("entity-view: Collection.* debe usarse dentro de <Collection.Root>")
    return ctx as CollectionContextValue<T>
}

// ─── Field rendering ─────────────────────────────────────────────────────────

export function FieldValue<T>({ def, row, surface, align }: { def: FieldDef<T, ValueKind>; row: T; surface: Surface; align?: Align }) {
    const spec = getValueKind(def.kind)
    const Render = spec.render
    return <Render value={readValue(def, row)} options={resolveOptions(def, row)} surface={surface} align={align ?? alignOf(def)} label={def.label} />
}

/** Cell padding from the density tokens (compact/comfortable, track B). */
export const CELL = "px-(--table-cell-px) py-(--table-cell-py)"
/** Canonical header text (track B). */
export const HEADER_TEXT = "text-3xs font-bold uppercase tracking-widest text-muted-foreground"

// ─── Root ────────────────────────────────────────────────────────────────────

export interface CollectionRootProps<T extends CollectionRow, F extends FieldMap<T>> {
    collection: EntityCollection<T, F>
    children: React.ReactNode
    /** Row actions per surface, usually `xActions.forCollection(ctx)`. Rendered outside the clickable area (AX-4). */
    actions?: (row: T, surface: "table" | "card") => React.ReactNode
    /** Overrides the default opener (EntityViewProvider → drawer registry by entity label). */
    onOpen?: (row: T) => void
    selection?: SelectionMode
    /** Highlighted row in `panel` selection mode (document sheet open). */
    selectedId?: string | number | null
    defaultView?: CollectionViewMode
    /** Controlled view, e.g. from `useCollectionViewMode` (`?view=` in the URL). Uncontrolled when omitted. */
    view?: CollectionViewMode
    onViewChange?: (view: CollectionViewMode) => void
    /** Controlled analytics modal: pass `useCollectionAnalytics(...)` (`?analytics=` in the URL). Uncontrolled when omitted. */
    analytics?: { open: boolean; onOpenChange: (open: boolean) => void; scope?: AnalyticsScope; onScopeChange?: (scope: AnalyticsScope) => void }
    /** `useCollectionQuery(entity)`: `Collection.Toolbar` then builds the command bar from it (ADR-0158 §1). */
    query?: CollectionQuery<FieldId<F>>
    /** Accessible name. Defaults to the entity label resolved by the provider. */
    label?: string
}

function Root<T extends CollectionRow, F extends FieldMap<T>>({ collection, children, actions, onOpen, selection = "none", selectedId, defaultView = "table", view: controlledView, onViewChange, analytics: controlledAnalytics, query, label }: CollectionRootProps<T, F>) {
    const opener = useEntityOpener()
    // The enclosing `Section` / `Section.Scope` header shows this collection's total (ADR-0137).
    useRegisterRecordCount(collection.status === "loading" ? null : collection.total)
    const [localView, setLocalView] = React.useState<CollectionViewMode>(defaultView)
    // Known at render time (no registration effect, no first-render flicker).
    const hasAnalytics = React.Children.toArray(children).some((child) => React.isValidElement(child) && child.type === Analytics)
    const view = controlledView ?? localView
    const [localAnalyticsOpen, setLocalAnalyticsOpen] = React.useState(false)
    const analyticsOpen = hasAnalytics && (controlledAnalytics?.open ?? localAnalyticsOpen)
    const onAnalyticsOpenChange = controlledAnalytics?.onOpenChange
    const isAnalyticsControlled = controlledAnalytics !== undefined
    const setAnalyticsOpen = React.useCallback(
        (next: boolean) => {
            if (!isAnalyticsControlled) setLocalAnalyticsOpen(next)
            onAnalyticsOpenChange?.(next)
        },
        [isAnalyticsControlled, onAnalyticsOpenChange],
    )
    // Inside the shell the analytics button lives in the tab bar tools (ADR-0158, Enmienda 1).
    const registerAnalytics = useRegisterAnalytics()
    const analyticsId = React.useId()
    const setAnalyticsOpenRef = React.useRef(setAnalyticsOpen)
    React.useEffect(() => {
        setAnalyticsOpenRef.current = setAnalyticsOpen
    })
    React.useEffect(() => {
        if (!registerAnalytics || !hasAnalytics) return
        return registerAnalytics(analyticsId, { open: analyticsOpen, onOpen: () => setAnalyticsOpenRef.current(true) })
    }, [registerAnalytics, hasAnalytics, analyticsId, analyticsOpen])
    const setView = React.useCallback(
        (next: CollectionViewMode) => {
            if (controlledView === undefined) setLocalView(next)
            onViewChange?.(next)
        },
        [controlledView, onViewChange],
    )
    const entity = collection.entity
    const [hasCard, registerCard] = React.useState(false)
    const [tableColumns, registerTableColumns] = React.useState<{ ids: readonly string[]; primary: string } | null>(null)
    const [hiddenColumns, setColumnVisible] = useHiddenColumns(entity.label ?? entity.title)
    const flashId = useSavedRowFlash(entity.label, collection.table.getCoreRowModel().flatRows.map((row) => row.id))
    const rootRef = React.useRef<HTMLDivElement>(null)
    React.useEffect(() => {
        if (flashId === null) return
        rootRef.current?.querySelector("[data-saved-flash]")?.scrollIntoView({ block: "nearest" })
    }, [flashId])
    const open = React.useCallback(
        (row: T) => {
            if (onOpen) return onOpen(row)
            const id = Number((row as { id?: unknown }).id)
            if (opener && entity.label && Number.isFinite(id)) opener.open(entity.label, id, row)
        },
        [onOpen, opener, entity.label],
    )
    const value: CollectionContextValue<T> = {
        collection,
        actions,
        open,
        // Embedded rows (no registry label) only open through an explicit `onOpen`.
        canOpen: !!onOpen || (!!opener && !!entity.label),
        selection,
        selectedId: selectedId === undefined || selectedId === null ? null : String(selectedId),
        view,
        setView,
        hasAnalytics,
        showsAnalyticsButton: hasAnalytics && !registerAnalytics,
        analyticsOpen,
        setAnalyticsOpen,
        analyticsScope: controlledAnalytics?.scope !== undefined && controlledAnalytics.onScopeChange ? { value: controlledAnalytics.scope, onChange: controlledAnalytics.onScopeChange } : null,
        query: query ? eraseQuery(query) : null,
        facets: query?.facets ?? null,
        tableColumns,
        hasCard,
        registerCard,
        registerTableColumns,
        hiddenColumns,
        setColumnVisible,
        flashId,
        label: label ?? (entity.label !== undefined ? opener?.labelOf(entity.label) : undefined) ?? entityName(entity),
    }
    return (
        <CollectionContext.Provider value={value}>
            {/* h-full keeps the height bound even when the parent is not a flex column. */}
            <div ref={rootRef} className="flex h-full flex-1 flex-col gap-2 min-h-0">{children}</div>
        </CollectionContext.Provider>
    )
}

/** The context stores one query type for every entity; ids were checked where the query was built. */
function eraseQuery<Id extends string>(query: CollectionQuery<Id>): CollectionQuery<string> {
    return query as CollectionQuery<string>
}

const HIDDEN_COLUMNS_KEY = "entity-view:hidden-columns:"
const hiddenColumnListeners = new Set<() => void>()

function readStored(key: string | null): string {
    if (!key) return "[]"
    try {
        return window.localStorage.getItem(key) ?? "[]"
    } catch {
        return "[]"
    }
}

function subscribeHiddenColumns(listener: () => void): () => void {
    hiddenColumnListeners.add(listener)
    window.addEventListener("storage", listener)
    return () => {
        hiddenColumnListeners.delete(listener)
        window.removeEventListener("storage", listener)
    }
}

/**
 * Columns the user hid, per entity, kept in this browser (ADR-0158 §4: not in the URL). The server
 * snapshot is "nothing hidden", so hydration matches and the stored choice applies right after.
 */
function useHiddenColumns(label: string | undefined): [ReadonlySet<string>, (id: string, visible: boolean) => void] {
    const key = label ? HIDDEN_COLUMNS_KEY + label : null
    const raw = React.useSyncExternalStore(subscribeHiddenColumns, () => readStored(key), () => "[]")
    const hidden = React.useMemo<ReadonlySet<string>>(() => {
        try {
            const parsed: unknown = JSON.parse(raw)
            return new Set(Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [])
        } catch {
            return new Set()
        }
    }, [raw])
    const setVisible = React.useCallback(
        (id: string, visible: boolean) => {
            const next = new Set(hidden)
            if (visible) next.delete(id)
            else next.add(id)
            if (!key) return
            try {
                window.localStorage.setItem(key, JSON.stringify([...next]))
            } catch {
                // Storage unavailable: the choice is not kept.
            }
            hiddenColumnListeners.forEach((listener) => listener())
        },
        [hidden, key],
    )
    return [hidden, setVisible]
}

// ─── Toolbar ─────────────────────────────────────────────────────────────────

export interface ToolbarExtraAction {
    /** Stable key. */
    id: string
    /** Ghost icon-only button: the icon is the control. */
    icon: LucideIcon
    /** Tooltip and accessible name. */
    label: string
    onClick?: () => void
    /** Renders an anchor instead of a button. */
    href?: string
    disabled?: boolean
}

export interface CollectionToolbarProps {
    /** Search/filters slot (e.g. UnifiedSearchBar). */
    children?: React.ReactNode
    /**
     * Control that opens the command bar, before the search (e.g. a segmented switch between the views of a
     * work surface). Makes the bar one row: no empty utility row and no result count while nothing is
     * filtered (ADR-0219). Only with `query`.
     */
    leading?: React.ReactNode
    /** Primary action: the only control after the divider. Wraps below search on narrow screens. */
    action?: React.ReactNode
    /** Overrides the modes offered. Default: table, plus cards when `Collection.View` has a `card` layout (ADR-0210). */
    views?: readonly CollectionViewMode[]
    /** Current filters, forwarded to the entity export hook (export-formats.md). */
    exportFilters?: Record<string, unknown>
    /** Secondary actions: ghost icon buttons in the top utility row (ADR-0158 §1). */
    extraActions?: readonly ToolbarExtraAction[]
}

const TABLE_MODES: readonly CollectionViewMode[] = ["table"]
const CARD_MODES: readonly CollectionViewMode[] = ["table", "card"]

const VIEW_BUTTONS = {
    table: { icon: Rows3, label: "Vista tabla", short: "Tabla" },
    card: { icon: LayoutGrid, label: "Vista tarjetas", short: "Tarjetas" },
    kanban: { icon: Kanban, label: "Vista kanban", short: "Kanban" },
    timeline: { icon: CalendarRange, label: "Vista cronograma", short: "Cronograma" },
} as const

function ExtraActionButton({ action }: { action: ToolbarExtraAction }) {
    const Icon = action.icon
    const icon = <Icon className="size-4" aria-hidden />
    const button = action.href && !action.disabled ? (
        <Button asChild variant="ghost" size="icon-sm">
            <a href={action.href} aria-label={action.label} title={action.label}>
                {icon}
            </a>
        </Button>
    ) : (
        <Button variant="ghost" size="icon-sm" aria-label={action.label} title={action.label} disabled={action.disabled} onClick={action.onClick}>
            {icon}
        </Button>
    )
    return (
        <Tooltip>
            <TooltipTrigger asChild>{button}</TooltipTrigger>
            <TooltipContent>{action.label}</TooltipContent>
        </Tooltip>
    )
}

interface UtilityActionsProps {
    showsAnalytics: boolean
    analyticsOpen: boolean
    onAnalyticsOpen: () => void
    exportSpec: Entity<unknown, FieldMap<unknown>>["export"]
    exportFilters: Record<string, unknown>
    count: number | null
    extraActions: readonly ToolbarExtraAction[]
}

/** Icon-only actions that used to sit after the divider, now in the top utility row (ADR-0158 §1). */
function UtilityActions({ showsAnalytics, analyticsOpen, onAnalyticsOpen, exportSpec, exportFilters, count, extraActions }: UtilityActionsProps) {
    return (
        <div className="flex items-center gap-1" role="group" aria-label="Acciones de la colección">
            {showsAnalytics && (
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label="Analítica" title="Analítica" aria-haspopup="dialog" aria-expanded={analyticsOpen} onClick={onAnalyticsOpen}>
                            <BarChart3 className="size-4" aria-hidden />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>Analítica</TooltipContent>
                </Tooltip>
            )}
            {exportSpec && <ExportMenu spec={exportSpec} filters={exportFilters} count={count} />}
            {extraActions.map((action) => <ExtraActionButton key={action.id} action={action} />)}
        </div>
    )
}

function Toolbar({ children, leading, action, views, exportFilters, extraActions = [] }: CollectionToolbarProps) {
    const ctx = useCollectionContext<CollectionRow>()
    const allowed = views ?? (ctx.hasCard ? CARD_MODES : TABLE_MODES)
    const exportSpec = ctx.collection.entity.export
    const resultCount = ctx.collection.status === "loading" ? null : ctx.collection.total
    const hasUtilities = ctx.showsAnalyticsButton || !!exportSpec || extraActions.length > 0
    const utilities = (
        <UtilityActions
            showsAnalytics={ctx.showsAnalyticsButton}
            analyticsOpen={ctx.analyticsOpen}
            onAnalyticsOpen={() => ctx.setAnalyticsOpen(true)}
            exportSpec={exportSpec}
            exportFilters={exportFilters ?? {}}
            count={resultCount}
            extraActions={extraActions}
        />
    )
    // The row exists even with no tabs/actions: its bottom border keeps the two-line rhythm.
    const topRow = (
        <div className="flex min-h-8 items-center justify-end border-b border-border/50 px-1">
            {hasUtilities && utilities}
        </div>
    )
    if (ctx.query) {
        return (
            <ResultCountProvider count={resultCount}>
                <CommandToolbar query={ctx.query} modes={allowed} leading={leading} action={action} resultCount={resultCount} utilities={utilities} hasUtilities={hasUtilities} topRow={topRow}>
                    {children}
                </CommandToolbar>
            </ResultCountProvider>
        )
    }
    return (
        <ResultCountProvider count={resultCount}>
            <div className="flex flex-col gap-2">
                {topRow}
                <div className="flex flex-wrap items-center gap-1.5" role="toolbar" aria-label={`Herramientas de ${ctx.label}`}>
                    {children && <div className="min-w-56 flex-1">{children}</div>}
                    {allowed.length > 1 && (
                        <div className="flex items-center gap-1" role="group" aria-label="Vista">
                            {allowed.map((mode) => {
                                const { icon: Icon, label: viewLabel } = VIEW_BUTTONS[mode]
                                return (
                                    <Button key={mode} variant={ctx.view === mode ? "secondary" : "ghost"} size="icon-sm" aria-label={viewLabel} aria-pressed={ctx.view === mode} onClick={() => ctx.setView(mode)}>
                                        <Icon className="size-4" aria-hidden />
                                    </Button>
                                )
                            })}
                        </div>
                    )}
                    {action && <div className="basis-full md:basis-auto">{action}</div>}
                </div>
            </div>
        </ResultCountProvider>
    )
}

interface CommandToolbarProps {
    query: CollectionQuery<string>
    modes: readonly CollectionViewMode[]
    leading?: React.ReactNode
    action?: React.ReactNode
    resultCount: number | null
    children?: React.ReactNode
    utilities: React.ReactNode
    hasUtilities: boolean
    topRow: React.ReactNode
}

/**
 * Command bar (ADR-0158 §1–2): top utility row (view tabs + icon actions), search, one icon+value
 * button per tool, the primary action after the divider, then the applied-filters row with the total.
 * Below `md` the four tools collapse into one «Ajustes» popover with their active-change count.
 */
function CommandToolbar({ query, modes, leading, action, resultCount, children, utilities, hasUtilities, topRow }: CommandToolbarProps) {
    const ctx = useCollectionContext<CollectionRow>()
    const isMobile = useIsMobile()
    const { compiled, search } = query
    const filters: MenuFilter[] = [
        ...(compiled.search.filters ?? []).filter((f): f is Exclude<typeof f, { type: "custom" }> => f.type !== "custom"),
        ...(compiled.search.dateFilters ?? []),
    ]
    const showTabs = query.views.length > 0
    const columns = ctx.view === "table" && ctx.tableColumns
        ? ctx.tableColumns.ids.map((id) => ({ id, label: fieldById(ctx.collection.entity, id).label, visible: !ctx.hiddenColumns.has(id), locked: id === ctx.tableColumns?.primary }))
        : []
    const filterHandle = React.useRef<FilterMenuHandle>(null)
    const filterProps = {
        filters,
        values: search.paramValues,
        filterOptions: search.filterOptions,
        counts: ctx.facets,
        applyMany: search.applyMany,
        onDraft: query.setDraft,
    }
    const sortProps = { fields: compiled.sortFields, sort: query.sort, defaultSort: compiled.defaultSort, onChange: query.setSort }
    const groupProps = { fields: compiled.groupFields, value: query.groupBy, onChange: query.setGroupBy }
    const displayProps = {
        layouts: modes.map((mode) => ({ value: mode, label: VIEW_BUTTONS[mode].short, icon: VIEW_BUTTONS[mode].icon })),
        layout: ctx.view,
        onLayoutChange: (next: string) => ctx.setView(next as CollectionViewMode),
        columns,
        onColumnToggle: ctx.setColumnVisible,
    }
    const settingsChanges =
        filters.reduce((total, filter) => total + activeCount(filter, search.paramValues), 0) +
        (query.sort.length > 0 && query.sort.join(",") !== [...compiled.defaultSort].join(",") ? 1 : 0) +
        (query.groupBy ? 1 : 0) +
        columns.filter((column) => !column.visible && !column.locked).length +
        (modes.length > 1 && ctx.view !== "table" ? 1 : 0)

    const tabs = showTabs && (
        <ViewTabs views={query.views} activeId={query.activeView?.id ?? null} onSelect={query.setView} dirty={query.isDirty} onReset={query.resetView} viewCounts={ctx.facets?.views}>
            {hasUtilities && utilities}
        </ViewTabs>
    )
    const tools = isMobile ? (
        <SettingsMenu count={settingsChanges} onClose={() => filterHandle.current?.commit()} onEscape={() => filterHandle.current?.discard()}>
            {filters.length > 0 && (
                <section aria-label="Filtros" className="rounded-md border border-border/50">
                    <FilterMenuBody ref={filterHandle} {...filterProps} />
                </section>
            )}
            {compiled.sortFields.length > 0 && <section aria-label="Ordenar" className="rounded-md border border-border/50"><SortMenuBody {...sortProps} /></section>}
            {compiled.groupFields.length > 0 && <section aria-label="Agrupar" className="rounded-md border border-border/50"><GroupMenuBody {...groupProps} onSelect={groupProps.onChange} /></section>}
            {(displayProps.layouts.length > 1 || columns.length > 0) && <section aria-label="Vista" className="rounded-md border border-border/50"><DisplayMenuBody {...displayProps} /></section>}
        </SettingsMenu>
    ) : (
        <>
            <FilterMenu {...filterProps} />
            <SortMenu {...sortProps} />
            <GroupMenu {...groupProps} />
            <ColumnsMenu columns={displayProps.columns} onColumnToggle={displayProps.onColumnToggle} />
            <LayoutToggle layouts={displayProps.layouts} layout={displayProps.layout} onLayoutChange={displayProps.onLayoutChange} />
        </>
    )
    return (
        <div className="flex flex-col gap-2">
            {showTabs ? tabs : leading && !hasUtilities ? null : topRow}
            <div className="flex flex-wrap items-center gap-1.5" role="toolbar" aria-label={`Herramientas de ${ctx.label}`}>
                {leading}
                {compiled.searchBox ? (
                    <div className="min-w-56 flex-1">
                        <UnifiedSearchBar config={compiled.search} {...bindUnifiedSearch(search)} placeholder={compiled.placeholder} />
                    </div>
                ) : (
                    <div className="flex-1" aria-hidden />
                )}
                {tools}
                {children}
                {action && <div className="basis-full md:basis-auto">{action}</div>}
            </div>
            <AppliedFilters chips={search.chips} onClearAll={() => void search.clearAll()} resultCount={resultCount} showCountWhenEmpty={!leading} />
        </div>
    )
}

const EXPORT_LABELS: Record<ExportFormat, string> = { xlsx: "Excel (.xlsx)", csv: "CSV", pdf: "PDF" }

/**
 * Export as one icon menu (ADR-0158, collection-toolbar §5.6). Separate component so the feature
 * export hook is always called unconditionally.
 */
function ExportMenu({ spec, filters, count }: { spec: NonNullable<Entity<unknown, FieldMap<unknown>>["export"]>; filters: Record<string, unknown>; count: number | null }) {
    const { run, isPending } = spec.useExport()
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="Exportar" title="Exportar" disabled={isPending}>
                    <Download className="size-4" aria-hidden />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <DropdownMenuLabel className="text-xs text-muted-foreground">
                    {count === null ? "Exportar" : `Exportar ${formatResultCount(count)}`}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {spec.formats.map((format) => (
                    <DropdownMenuItem key={format} onSelect={() => run(format, filters)}>
                        {EXPORT_LABELS[format]}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}

// ─── View (switch + states) ──────────────────────────────────────────────────

/**
 * Embedded variant (ADR-0137): the look of a collection that lives inside a modal or drawer. It bundles
 * `frame="none"`, `empty="columns"` and the "Mostrar más" pager, each overridable on its own.
 * Default: `embedded` inside `BaseModal` / `Drawer`, `default` elsewhere.
 */
export type CollectionVariant = "default" | "embedded"

export interface CollectionSurfaceOptions {
    variant?: CollectionVariant
    /** `card` = bordered, rounded container; `none` = bare (also applies to the error / empty message). */
    frame?: "card" | "none"
    /** Truly-empty state: `message` = `EmptyState` box; `columns` = the header row alone (table view only). */
    empty?: "message" | "columns"
    /** Footer of a client-paged collection: `pages` = paginator; `more` = "Mostrar más". */
    pager?: "pages" | "more"
    /** Caps the surface height (px or CSS length); rows scroll inside, the header stays sticky. */
    maxHeight?: number | string
    /** Table header stays pinned while rows scroll (default `true`). `false` lets it scroll away with the rows. */
    stickyHeader?: boolean
}

interface ResolvedSurface {
    embedded: boolean
    frame: "card" | "none"
    empty: "message" | "columns"
    pager: "pages" | "more"
    maxHeight?: number | string
    stickyHeader: boolean
}

function useResolvedSurface(options: CollectionSurfaceOptions, paging: CollectionPaging): ResolvedSurface {
    const inOverlay = useEmbeddedSurface()
    const embedded = (options.variant ?? (inOverlay ? "embedded" : "default")) === "embedded"
    const wantsMore = paging === "more" || (embedded && paging === "client")
    return {
        embedded,
        frame: options.frame ?? (embedded ? "none" : "card"),
        empty: options.empty ?? (embedded ? "columns" : "message"),
        pager: options.pager ?? (wantsMore ? "more" : "pages"),
        maxHeight: options.maxHeight,
        stickyHeader: options.stickyHeader ?? true,
    }
}

/** Page footer: paginator, or "Mostrar más (N restantes)" for client-paged collections. */
function Pager<T extends CollectionRow>({ table, paging, moreStep, pager }: { table: CollectionTable<T>; paging: CollectionPaging; moreStep: number; pager: "pages" | "more" }) {
    if (paging === "none") return null
    if (pager === "more" && paging !== "server") return <ShowMore table={table} step={moreStep} />
    return <DataTablePagination table={table} />
}

function ShowMore<T extends CollectionRow>({ table, step }: { table: CollectionTable<T>; step: number }) {
    const pageSize = table.state.pagination.pageSize
    const remaining = Math.max(0, table.getPrePaginatedRowModel().rows.length - pageSize)
    if (remaining === 0) return null
    return (
        <div className="flex justify-center py-1">
            <Button variant="ghost" size="sm" onClick={() => table.setPageSize(pageSize + step)}>
                Mostrar más ({remaining} {remaining === 1 ? "restante" : "restantes"})
            </Button>
        </div>
    )
}

export interface CollectionViewProps<T, Id extends string> extends CollectionSurfaceOptions {
    table?: TableLayout<Id>
    card?: CardLayout<T, Id>
    emptyTitle?: string
    emptyDescription?: string
    /** Action of the truly-empty state (e.g. the create button). */
    emptyAction?: React.ReactNode
    /** Clears search and filters; offered by the filtered-empty state. */
    onResetFilters?: () => void
}

function View<T extends CollectionRow, Id extends string>({ table, card, emptyTitle, emptyDescription, emptyAction, onResetFilters, ...surfaceOptions }: CollectionViewProps<T, Id>) {
    const ctx = useCollectionContext<T>()
    const { status, truncated, total, table: model, paging, isFiltered } = ctx.collection
    const resolved = useResolvedSurface(surfaceOptions, paging)
    // The toggle offers exactly the surfaces this view renders. Layout effect: no frame with a table-only toggle.
    const { registerCard } = ctx
    const declaresCard = !!card
    React.useLayoutEffect(() => {
        registerCard(declaresCard)
        return () => registerCard(false)
    }, [registerCard, declaresCard])
    // The page renders kanban / timeline itself.
    if (ctx.view === "kanban" || ctx.view === "timeline") return null
    const showsCards = ctx.view === "card" && !!card
    if (status === "error" || status === "empty") {
        // Embedded empty state: the bare header row. Errors, filtered-empty and an empty state with an action keep their message.
        if (status === "empty" && !isFiltered && resolved.empty === "columns" && !showsCards && table && !emptyAction) {
            return <TableSurface layout={table} {...surfaceOptions} />
        }
        return <CollectionMessage status={status} frame={resolved.frame} {...{ emptyTitle, emptyDescription, emptyAction, onResetFilters }} />
    }
    const surface = showsCards && card ? <Grid layout={card} {...surfaceOptions} /> : table ? <TableSurface layout={table} {...surfaceOptions} /> : null
    if (!truncated) return surface
    return (
        <div className="flex flex-1 flex-col gap-2 min-h-0">
            {/* Persistent notice, not an interruption: role="status" instead of the Alert default "alert". */}
            <Banner tone="warning" live="status">
                Agrupando los primeros {model.getCoreRowModel().rows.length} de {total} resultados. Refina la búsqueda para ver grupos completos.
            </Banner>
            {surface}
        </div>
    )
}

/**
 * Error and empty states keep the collection frame (no layout jump) and offer a way out:
 * retry on error, operational copy instead of raw server messages, filtered vs truly empty.
 */
type CollectionMessageProps = Pick<CollectionViewProps<unknown, string>, "emptyTitle" | "emptyDescription" | "emptyAction" | "onResetFilters"> & { status: "error" | "empty"; frame: "card" | "none" }

function CollectionMessage({ status, frame, emptyTitle, emptyDescription, emptyAction, onResetFilters }: CollectionMessageProps) {
    const ctx = useCollectionContext<CollectionRow>()
    const { refetch, isFiltered, entity, error } = ctx.collection
    const loadError = loadErrorCopy(error)
    const noun = ctx.label.toLowerCase()
    return (
        // Fills the space a flex-column host gives it (e.g. a wizard step), centring the message.
        <div className={cn("flex flex-1 flex-col justify-center", frame === "card" && "rounded-md border")}>
            {status === "error" ? (
                <EmptyState
                    icon={AlertTriangle}
                    context="generic"
                    title={`No pudimos cargar ${noun}`}
                    description={loadError.description}
                    variant="compact"
                    action={refetch && loadError.retry ? <Button variant="outline" size="sm" onClick={refetch}>Reintentar</Button> : undefined}
                />
            ) : isFiltered ? (
                <EmptyState
                    context="search"
                    title="Ningún resultado para el filtro"
                    description="Prueba con otros términos o limpia los filtros."
                    variant="compact"
                    action={onResetFilters ? <Button variant="outline" size="sm" onClick={onResetFilters}>Limpiar filtros</Button> : undefined}
                />
            ) : (
                <EmptyState entityLabel={entity.label} title={emptyTitle} description={emptyDescription} action={emptyAction} variant="compact" />
            )}
        </div>
    )
}

// ─── Bulk bar ────────────────────────────────────────────────────────────────

export interface CollectionBulkBarProps<T> {
    /** Same `BulkAction` type as the legacy bulk dock (ActionDock), so actions migrate unchanged. */
    actions?: BulkAction<T>[]
    /** A value to apply to every selected row, chosen in the dock (ADR-0159); the selection clears after it. */
    choice?: BulkChoice<T>
}

export interface BulkChoice<T> {
    /** Placeholder of the selector ("Asignar categoría"). */
    label: string
    options: readonly { value: string; label: string }[]
    onChoose: (items: T[], value: string) => void | Promise<void>
}

/** Floating dock with the selected rows' actions (`selection="bulk"`); hidden while nothing is selected. */
function BulkBar<T extends CollectionRow>({ actions = [], choice }: CollectionBulkBarProps<T>) {
    const ctx = useCollectionContext<T>()
    const { table } = ctx.collection
    const rowSelection = table.state.rowSelection
    // `getCoreRowModel()` is memoized by TanStack and changes with the data: after a refetch the
    // actions receive the fresh rows, not the objects that were selected.
    const coreRows = table.getCoreRowModel()
    const selected = React.useMemo(
        // `flatRows`: in a tree, selected children are not in the top-level `rows`.
        () => (Object.keys(rowSelection).length === 0 ? [] : coreRows.flatRows.filter((row) => rowSelection[row.id]).map((row) => row.original)),
        [coreRows, rowSelection],
    )
    return (
        <SelectionDock count={selected.length} onClear={() => table.resetRowSelection()}>
            {choice && (
                <Select
                    // Uncontrolled and remounted per choice: the selector always shows its label.
                    key={selected.length}
                    onValueChange={(value) => {
                        void choice.onChoose(selected, value)
                        table.resetRowSelection()
                    }}
                >
                    <SelectTrigger aria-label={choice.label} className="h-control-md w-56 rounded-full text-xs font-semibold">
                        <SelectValue placeholder={choice.label} />
                    </SelectTrigger>
                    <SelectContent>
                        {choice.options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                    </SelectContent>
                </Select>
            )}
            <BulkActionButtons actions={actions} items={selected} />
        </SelectionDock>
    )
}

// ─── Analytics ───────────────────────────────────────────────────────────────

/**
 * Analytics of the collection (ADR-0158 §11). As a direct child of `Root` it adds an analytics button to the
 * tab bar tools (or to its toolbar outside the shell); its children open in a large modal over the table, which keeps its scroll and selection. The content
 * (tabs, Metrics, feature hooks) belongs to the feature, e.g. `<AnalyticsPanelContent … />`. Fetch the
 * analytics only while the modal is open (`useCollectionAnalytics().open`).
 */
function Analytics({ children, filtered = true }: {
    children: React.ReactNode
    /** `false`: the figures always cover the whole collection, so no filter is announced (ADR-0249). */
    filtered?: boolean
}) {
    const ctx = useCollectionContext<CollectionRow>()
    const { query, setAnalyticsOpen } = ctx
    // Drill-down (ADR-0158 §11): the clicked category becomes a collection filter and the modal closes.
    // Both writes go through nuqs, so they land as one URL update.
    const onDrillDown = React.useCallback(
        (filter: AnalyticsDrillDownFilter) => {
            if (!query) return
            void query.search.applyMany({ [filter.param]: filter.value })
            setAnalyticsOpen(false)
        },
        [query, setAnalyticsOpen],
    )
    return (
        <BaseModal
            open={ctx.analyticsOpen}
            onOpenChange={ctx.setAnalyticsOpen}
            icon={BarChart3}
            title={`Analítica · ${ctx.label}`}
            size="workspace"
            hideScrollArea
            contentClassName="overflow-hidden p-5"
        >
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
                {query ? <AnalyticsDrillDownProvider onDrillDown={onDrillDown}>{children}</AnalyticsDrillDownProvider> : children}
                {query && filtered && <AnalyticsScope query={query} />}
            </div>
        </BaseModal>
    )
}

/**
 * Discreet footer line with what the figures cover: «Vista: X» or «Filtrado por:» + the applied filters,
 * read-only (ADR-0249). Nothing without filters: the figures already are the whole collection.
 * No result count: the toolbar already owns it. «Analizar sin filtros» widens the scope inside the modal only.
 */
function AnalyticsScope({ query }: { query: CollectionQuery<string> }) {
    const scope = useCollectionContext<CollectionRow>().analyticsScope
    const chips = query.search.chips.filter((chip) => chip.variant !== "group")
    if (chips.length === 0) return null
    const all = scope?.value === "all"
    // The view is named only while the state matches it; once filters drift, the chips tell the scope.
    const view = query.views.length > 1 && !query.isDirty ? query.activeView : null
    return (
        <div role="group" aria-label="Alcance de la analítica" className="mt-auto flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 text-2xs text-muted-foreground">
            <p aria-live="polite">{all ? "Sin filtros" : view ? `Vista: ${view.label}` : "Filtrado por:"}</p>
            {!all && <AppliedFilters chips={chips} />}
            {scope && (
                <Button
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-2xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                    onClick={() => scope.onChange(all ? "query" : "all")}
                >
                    {all ? "Usar los filtros de la lista" : "Analizar sin filtros"}
                </Button>
            )}
        </div>
    )
}

// ─── Table ───────────────────────────────────────────────────────────────────

function SortIcon({ dir }: { dir: false | "asc" | "desc" }) {
    if (dir === "asc") return <ArrowUp className="size-3 text-primary" aria-hidden />
    if (dir === "desc") return <ArrowDown className="size-3 text-primary" aria-hidden />
    return <ArrowUpDown className="size-3 opacity-30" aria-hidden />
}

const ARIA_SORT = { asc: "ascending", desc: "descending" } as const

/** Indent + fold toggle of a tree row (first column). Leaves keep the toggle's width so siblings align. */
function TreeCell<T extends CollectionRow>({ row, label, children }: { row: CollectionTableRow<T>; label: string; children: React.ReactNode }) {
    const canExpand = row.getCanExpand()
    const isExpanded = row.getIsExpanded()
    return (
        <div className="flex min-w-0 items-center gap-1" style={{ paddingLeft: `${row.depth * 1.25}rem` }}>
            {canExpand ? (
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 shrink-0 p-0 text-muted-foreground"
                    aria-expanded={isExpanded}
                    aria-label={`${isExpanded ? "Contraer" : "Expandir"} ${label}`}
                    // The row itself opens on click: folding must not.
                    onClick={(e) => {
                        e.stopPropagation()
                        row.toggleExpanded()
                    }}
                >
                    {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                </Button>
            ) : (
                <span className="h-6 w-6 shrink-0" aria-hidden />
            )}
            <div className="min-w-0 flex-1">{children}</div>
        </div>
    )
}


type DataAttributes = { [key: `data-${string}`]: string | boolean | undefined }

/** Row tints (ADR-0159): semantic tones, never classes from the screen. */
const ROW_TONE: Record<RowTone, string> = {
    attention: "bg-warning/10 [&>td]:border-y [&>td]:border-warning/40",
    muted: "opacity-50",
    section: "font-semibold [&>td]:bg-muted/30",
    total: "font-bold text-primary [&>td]:border-t-2 [&>td]:border-border [&>td]:bg-muted/40",
}

type RowShellProps = React.ComponentPropsWithoutRef<"tr"> & DataAttributes & { drag: RowDragSpec | null; drop: RowDropSpec | null }

function PlainRow({ drag: _drag, drop: _drop, ...props }: RowShellProps) {
    return <tr {...props} />
}

/** A row that can be dragged and/or dropped on (ADR-0159); the screen renders the `DndContext`. */
function DndRow({ drag, drop, className, style, ...props }: RowShellProps) {
    const draggable = useDraggable({ id: drag?.id ?? "", data: drag?.data, disabled: !drag || !!drag.disabled })
    const droppable = useDroppable({ id: drop?.id ?? "", data: drop?.data, disabled: !drop })
    const setRef = React.useCallback(
        (node: HTMLTableRowElement | null) => {
            draggable.setNodeRef(node)
            droppable.setNodeRef(node)
        },
        [draggable, droppable],
    )
    const transform = draggable.transform ? CSS.Translate.toString(draggable.transform) : undefined
    return (
        <tr
            ref={setRef}
            {...props}
            {...(drag && !drag.disabled ? { ...draggable.attributes, ...draggable.listeners } : {})}
            style={{ ...style, transform, zIndex: draggable.isDragging ? 50 : undefined }}
            className={cn(className, drag && "touch-none", draggable.isDragging && "opacity-50", droppable.isOver && "relative z-10 bg-primary/15 ring-2 ring-inset ring-primary")}
        />
    )
}

/**
 * Header control of a tree table: expands or collapses every branch. "All open" is computed over the
 * expandable rows: TanStack's own check also wants every leaf in the per-row map, which hand-expanding
 * parents never adds, so its label would stick on "Expandir todo".
 */
function TreeToggleAll<T extends CollectionRow>({ table }: { table: EntityCollection<T, FieldMap<T>>["table"] }) {
    const all = table.getIsAllRowsExpanded() || table.getCoreRowModel().flatRows.filter((r) => r.getCanExpand()).every((r) => r.getIsExpanded())
    return (
        <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-1 h-6 w-6 shrink-0 p-0 text-muted-foreground"
            aria-label={all ? "Contraer todo" : "Expandir todo"}
            title={all ? "Contraer todo" : "Expandir todo"}
            onClick={() => table.toggleAllRowsExpanded(!all)}
        >
            {all ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </Button>
    )
}

function TableSurface<T extends CollectionRow, Id extends string>({ layout, ...surfaceOptions }: { layout: TableLayout<Id> } & CollectionSurfaceOptions) {
    const ctx = useCollectionContext<T>()
    const { table, status, isRefetching, total, groups, paging, moreStep } = ctx.collection
    const { embedded, frame, pager, maxHeight, stickyHeader } = useResolvedSurface(surfaceOptions, paging)
    const entity = ctx.collection.entity
    const primary = layout.primary ?? layout.columns[0]
    const { registerTableColumns, hiddenColumns } = ctx
    React.useEffect(() => {
        registerTableColumns({ ids: layout.columns, primary })
        return () => registerTableColumns(null)
    }, [registerTableColumns, layout.columns, primary])
    const visibleColumns = React.useMemo(() => layout.columns.filter((id) => id === primary || !hiddenColumns.has(id)), [layout.columns, primary, hiddenColumns])
    const rows = table.getRowModel().rows
    const isBulk = ctx.selection === "bulk"
    const hasActions = !!ctx.actions
    const sums = layout.footer?.sum ?? []
    // Columns resolved once and shared by header, skeleton, body and footer.
    const cols = React.useMemo(
        () => visibleColumns.map((id) => {
            const def = fieldById(entity, id)
            return { id, def, align: alignOf(def), shrink: !!getValueKind(def.kind).shrink }
        }),
        [visibleColumns, entity],
    )
    const isTree = !!entity.tree
    // A tree sums its roots only: parents already carry their children's totals, and the footer must not
    // change when a branch is folded.
    const originals = (isTree ? rows.filter((r) => r.depth === 0) : rows).map((r) => r.original)
    const treeColumn = cols[0]?.id
    const colSpan = cols.length + (isBulk ? 1 : 0) + (hasActions ? 1 : 0)
    const { rowTone, openable, dnd, picker } = ctx.collection
    // A highlight only means something when it marks exceptions: if every row of a table asks for
    // attention, none stands out and the whole table turns yellow (P2-8), so the tone is dropped.
    const allAttention = !!rowTone && rows.length > 1 && rows.every((r) => rowTone(r.original) === "attention")
    const renderRow = (row: CollectionTableRow<T>, index: number) => {
        const isSelected = ctx.selectedId === row.id || row.getIsSelected()
        const isFlashing = ctx.flashId === row.id
        const rawTone = rowTone?.(row.original) ?? null
        const tone = allAttention && rawTone === "attention" ? null : rawTone
        const picks = isBulk && !!picker
        const canPick = picks && row.getCanSelect()
        const opens = !picks && ctx.canOpen && (openable?.(row.original) ?? true)
        const trProps: React.ComponentPropsWithoutRef<"tr"> & DataAttributes = {
            // Grouped and tree rows are not a flat sequence of the total: no row index.
            "aria-rowindex": groups || isTree ? undefined : table.state.pagination.pageIndex * table.state.pagination.pageSize + index + 2,
            "aria-selected": ctx.selection !== "none" ? isSelected : undefined,
            "data-saved-flash": isFlashing || undefined,
            "data-tone": tone ?? undefined,
            // The highlight fades out through `transition-colors` when the flash ends.
            className: cn(
                "group border-b border-border/40 table-row-hover transition-colors duration-700",
                (opens || canPick) && "cursor-pointer",
                picks && !canPick && "cursor-not-allowed",
                isSelected && "bg-primary/5",
                isFlashing && "bg-primary/10",
                tone && ROW_TONE[tone],
            ),
            // Mouse enhancement only: the keyboard path is the primary cell button (AX-3).
            onClick: () => {
                if (canPick) row.toggleSelected(!row.getIsSelected())
                else if (opens) ctx.open(row.original)
            },
        }
        const drag = dnd?.drag?.(row.original) ?? null
        const drop = dnd?.drop?.(row.original) ?? null
        const Tr = drag || drop ? DndRow : PlainRow
        return (
            <Tr key={row.id} drag={drag} drop={drop} {...trProps}>
                {isBulk && (
                    <td className={CELL} onClick={(e) => e.stopPropagation()}>
                        <SelectionRing
                            ariaLabel={picker?.label(row.original) ?? "Seleccionar fila"}
                            role={picker?.single ? "radio" : "checkbox"}
                            disabled={!row.getCanSelect()}
                            checked={row.getIsSelected()}
                            onCheckedChange={(v: boolean) => row.toggleSelected(v)}
                            size="sm"
                        />
                    </td>
                )}
                {cols.map(({ id, def, align, shrink }) => {
                    const value = id === primary && opens ? (
                        <PrimaryCell def={def} row={row.original} onOpen={ctx.open} align={align} />
                    ) : (
                        <FieldValue def={def} row={row.original} surface="table" align={align} />
                    )
                    return (
                        // Shrinkable columns (text, names) may go below their content width (`max-w-0` lets the
                        // auto layout shrink them, their renderer ellipsizes); the rest keep their width: no
                        // horizontal scroll while the fixed columns fit.
                        // The primary column identifies the row: it keeps a minimum width so the others shrink first.
                        <td key={id} className={cn(CELL, "align-middle whitespace-nowrap", shrink && "max-w-0", shrink && id === primary && "min-w-28", ALIGN_TEXT[align])}>
                            {isTree && id === treeColumn ? <TreeCell row={row} label={resolveField(def, row.original).text}>{value}</TreeCell> : value}
                        </td>
                    )
                })}
                {hasActions && (
                    <td className={cn(CELL, "text-right")} onClick={(e) => e.stopPropagation()}>
                        {ctx.actions?.(row.original, "table")}
                    </td>
                )}
            </Tr>
        )
    }

    return (
        // Fills the available height (Root is flex-1); rows scroll inside, header sticky, pagination fixed below.
        // With `maxHeight` the surface hugs its rows up to the cap instead of filling the host.
        <div
            className={cn("flex flex-col min-h-0 overflow-hidden", maxHeight === undefined && "flex-1", frame === "card" && "rounded-md border")}
            style={maxHeight === undefined ? undefined : { maxHeight }}
        >
            <div className={cn("relative flex-1 min-h-0 pb-2", status === "loading" ? "overflow-hidden" : "overflow-auto")}>
                <table
                    // The last row's rule would double the container border (the tfoot has its own border-t).
                    className="w-full text-sm [&>tbody:last-of-type>tr:last-child]:border-b-0"
                    data-density="compact"
                    aria-label={ctx.label}
                    aria-busy={status === "loading" || isRefetching}
                    aria-rowcount={isTree ? undefined : total + 1}
                >
                    {status === "empty" && <caption className="sr-only">Sin registros</caption>}
                    <thead className={cn(stickyHeader && "sticky top-0 z-10", !embedded && "bg-muted")}>
                        <tr className="border-b">
                            {isBulk && (
                                <th scope="col" className="w-8 px-(--table-header-px) py-(--table-header-py)">
                                    {picker ? <span className="sr-only">Elegir</span> : (
                                        <SelectionRing
                                            ariaLabel="Seleccionar todas las filas visibles"
                                            checked={table.getIsAllPageRowsSelected() ? true : table.getIsSomePageRowsSelected() ? "indeterminate" : false}
                                            onCheckedChange={(v: boolean) => table.toggleAllPageRowsSelected(v)}
                                            size="sm"
                                        />
                                    )}
                                </th>
                            )}
                            {cols.map(({ id, def, align, shrink }) => {
                                const column = table.getColumn(id)
                                // Only the first key marks its header (secondary keys are in `SortMenu`): one `aria-sort` per table.
                                const dir = column && column.getSortIndex() === 0 ? column.getIsSorted() : false
                                return (
                                    <th
                                        key={id}
                                        scope="col"
                                        aria-sort={dir ? ARIA_SORT[dir] : undefined}
                                        // Fixed columns hug their content (`w-px` + nowrap); the free width goes to the shrinkable ones.
                                        className={cn("h-(--table-header-h) px-(--table-header-px) py-(--table-header-py) whitespace-nowrap", !shrink && "w-px", HEADER_TEXT, ALIGN_TEXT[align])}
                                    >
                                        <span className={cn(isTree && id === treeColumn && "inline-flex items-center gap-2")}>
                                            {isTree && id === treeColumn && <TreeToggleAll table={table} />}
                                            {column?.getCanSort() ? (
                                                // Compact header height; the Fitts guard is lifted by `data-density="compact"` (R3).
                                                <Button variant="ghost" size="sm" className={cn("-mx-2 h-control-xs gap-1", align === "end" && "flex-row-reverse")} onClick={column.getToggleSortingHandler()}>
                                                    {/* Canonical header text treatment (track B). */}
                                                    <span className={HEADER_TEXT}>{def.header ?? def.label}</span>
                                                    <SortIcon dir={dir} />
                                                </Button>
                                            ) : (
                                                def.header ?? def.label
                                            )}
                                        </span>
                                    </th>
                                )
                            })}
                            {hasActions && <th scope="col" className="w-px"><span className="sr-only">Acciones</span></th>}
                        </tr>
                    </thead>
                    <tbody>
                        {status === "loading"
                            ? Array.from({ length: 8 }, (_, i) => (
                                // Same row height and column alignment as real rows (component-skeleton, no CLS).
                                <tr key={i} className="border-b border-border/40">
                                    {isBulk && <td className={cn("w-8", CELL)} />}
                                    {cols.map(({ id, align }) => (
                                        <td key={id} className={CELL}>
                                            <div className={cn("flex h-7 items-center", ALIGN_FLEX[align])}>
                                                <Skeleton className={cn("h-3", align === "end" ? "w-16" : "w-24")} />
                                            </div>
                                        </td>
                                    ))}
                                    {hasActions && <td />}
                                </tr>
                            ))
                            : groups
                                ? null
                                : rows.map(renderRow)}
                    </tbody>
                    {status !== "loading" && groups?.map((group) => (
                        <tbody key={group.key}>
                            <tr className="border-b bg-muted/30">
                                <th scope="rowgroup" colSpan={colSpan} className={cn("px-(--table-cell-px) py-1.5 text-left", HEADER_TEXT)}>
                                    <GroupHeading group={group} />
                                </th>
                            </tr>
                            {group.open !== false && group.rows.map(renderRow)}
                            {group.open !== false && <GroupFooter group={group} as="row" colSpan={colSpan} />}
                        </tbody>
                    ))}
                    {sums.length > 0 && status === "ready" && (
                        <tfoot className="border-t bg-muted/30">
                            <tr>
                                {isBulk && <td />}
                                {cols.map(({ id, def, align }, i) =>
                                    sums.includes(id) ? (
                                        <td key={id} className={cn(CELL, "text-xs font-semibold tabular-nums", ALIGN_TEXT[align])}>
                                            {formatSum(def, originals)}
                                        </td>
                                    ) : (
                                        <td key={id} className={cn(CELL, HEADER_TEXT)}>{i === 0 ? "Total" : null}</td>
                                    ),
                                )}
                                {hasActions && <td />}
                            </tr>
                        </tfoot>
                    )}
                </table>
            </div>
            {ctx.collection.paginated && status !== "loading" && (
                <div className="px-1.5 py-1">
                    <Pager table={table} paging={paging} moreStep={moreStep} pager={pager} />
                </div>
            )}
        </div>
    )
}

/**
 * Group header: label, count and subtotal. A server group (ADR-0158 §7) folds and shows the count
 * of the whole result, not only the loaded rows.
 */
function GroupHeading<T extends CollectionRow>({ group }: { group: CollectionGroup<T> }) {
    const count = group.count ?? group.rows.length
    const text = (
        <>
            {group.label} <span className="font-normal tabular-nums">({count})</span>
            {group.summary && <span className="ml-2 font-semibold tabular-nums normal-case tracking-normal text-foreground">{group.summary}</span>}
        </>
    )
    if (!group.onToggle) return text
    const Icon = group.open ? ChevronDown : ChevronRight
    return (
        <Button
            variant="ghost"
            size="sm"
            className={cn("h-control-xs gap-1 px-1 -ml-1", HEADER_TEXT)}
            aria-expanded={group.open}
            onClick={group.onToggle}
        >
            <Icon className="size-3.5 shrink-0" aria-hidden />
            {text}
        </Button>
    )
}

/** Under an open server group: its loading / error state and «Mostrar más». */
function GroupFooter<T extends CollectionRow>({ group, as, colSpan }: { group: CollectionGroup<T>; as: "row" | "block"; colSpan?: number }) {
    let content: React.ReactNode = null
    if (group.isLoading) content = <Skeleton className="h-3 w-32" aria-label={`Cargando ${group.label}`} />
    else if (group.isError) content = <span className="text-xs text-destructive">No se pudieron cargar las filas de este grupo</span>
    else if (group.hasMore && group.onMore) {
        content = (
            <Button variant="ghost" size="sm" className="h-control-xs text-xs" onClick={group.onMore}>
                Mostrar más ({group.rows.length} de {group.count ?? group.rows.length})
            </Button>
        )
    }
    if (!content) return null
    if (as === "block") return <div className="px-1">{content}</div>
    return (
        <tr>
            <td colSpan={colSpan} className={cn(CELL, "py-1")}>{content}</td>
        </tr>
    )
}

/**
 * The row's default action (AX-3). Kinds with an inline renderer keep their own look inside the
 * button (R1: DataCell renders a `span`); other kinds fall back to their formatted text.
 */
function PrimaryCell<T>({ def, row, onOpen, align }: { def: FieldDef<T, ValueKind>; row: T; onOpen: (row: T) => void; align: Align }) {
    const { value, options, text } = resolveField(def, row)
    const Inline = getValueKind(def.kind).inline
    return (
        // Natural height: the table's `data-density="compact"` lifts the Fitts guard on fine pointers (R3).
        <Button
            variant="link"
            className="h-auto max-w-full min-w-0 p-0 text-xs font-medium text-foreground underline-offset-2 hover:underline focus-visible:underline"
            onClick={(e) => {
                e.stopPropagation()
                onOpen(row)
            }}
        >
            {Inline ? (
                <Inline value={value} options={options} surface="table" align={align} label={def.label} />
            ) : (
                text
            )}
        </Button>
    )
}

/**
 * Footer total formatted with the kind's own formatter (same output as the cells).
 * Rows are grouped by their resolved options (unit, currency): adding 600 sheets and
 * 5 thousand-packs is meaningless, so mixed units render as "600 Hoja · 5 Millar".
 */
export function formatSum<T>(def: FieldDef<T, ValueKind>, rows: readonly T[]): string {
    if (rows.length === 0) return "—"
    const spec = getValueKind(def.kind)
    const groups = new Map<string, { total: number; options: ReturnType<typeof resolveOptions<T, ValueKind>> }>()
    for (const row of rows) {
        const options = resolveOptions(def, row)
        const key = JSON.stringify(options)
        const group = groups.get(key) ?? { total: 0, options }
        group.total += toNumber(readValue(def, row) as number | string | null | undefined) ?? 0
        groups.set(key, group)
    }
    return [...groups.values()].map((g) => spec.format(g.total, g.options)).join(" · ")
}

// ─── Card grid ───────────────────────────────────────────────────────────────

const TONE_CLASS: Record<CardTone, string> = {
    default: "text-muted-foreground bg-muted/40",
    primary: "text-primary bg-primary/10",
    info: "text-info bg-info/10",
    success: "text-success-text bg-success/10",
    warning: "text-warning-text bg-warning/10",
    destructive: "text-destructive bg-destructive/10",
    muted: "text-muted-foreground/60 bg-muted/30",
}

const RAIL_TONE: Partial<Record<BadgeIntent, CardRailTone>> = {
    success: "success",
    warning: "warning",
    destructive: "destructive",
    info: "info",
    cyan: "info",
    primary: "primary",
}

function pick<T, V>(value: V | ((row: T) => V) | undefined, row: T): V | undefined {
    return typeof value === "function" ? (value as (r: T) => V)(row) : value
}

const GRID_CLASS = "grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-[repeat(2,minmax(0,1fr))] xl:grid-cols-[repeat(3,minmax(0,1fr))]"
/** Catalog grids (media on top) are denser: 4 or 5 columns by the width of the grid itself (container queries). */
const CATALOG_GRID_CLASS = "grid grid-cols-[minmax(0,1fr)] gap-3 @md:grid-cols-[repeat(2,minmax(0,1fr))] @2xl:grid-cols-[repeat(3,minmax(0,1fr))] @4xl:grid-cols-[repeat(4,minmax(0,1fr))] @7xl:grid-cols-[repeat(5,minmax(0,1fr))]"

function Grid<T extends CollectionRow, Id extends string>({ layout, ...surfaceOptions }: { layout: CardLayout<T, Id> } & CollectionSurfaceOptions) {
    const ctx = useCollectionContext<T>()
    const { table, status, groups, paging, moreStep } = ctx.collection
    const { pager, maxHeight } = useResolvedSurface(surfaceOptions, paging)
    const entity = ctx.collection.entity
    const isBulk = ctx.selection === "bulk"
    const isCatalog = layout.media?.placement === "top"
    const gridClass = isCatalog ? CATALOG_GRID_CLASS : GRID_CLASS
    // Meta field definitions are resolved once per layout, not per card.
    const metaDefs = React.useMemo(() => (layout.meta ?? []).map((id) => ({ id, def: fieldById(entity, id) })), [layout.meta, entity])
    const highlightDefs = React.useMemo(() => (layout.highlights ?? []).map((id) => ({ id, def: fieldById(entity, id) })), [layout.highlights, entity])
    const footerDef = React.useMemo(() => (layout.footer ? fieldById(entity, layout.footer.value) : null), [layout.footer, entity])
    const trailingDefs = React.useMemo(() => (layout.trailing ?? []).map((id) => ({ id, def: fieldById(entity, id) })), [layout.trailing, entity])

    const renderCard = (row: CollectionTableRow<T>) => {
        const data = row.original
        const opens = ctx.canOpen && (ctx.collection.openable?.(data) ?? true)
        const media = layout.media
        const Avatar = media?.avatar
        const mediaOnTop = media?.placement === "top"
        const icon = media?.iconFor?.(data) ?? media?.icon ?? (entity.label !== undefined ? getEntityIcon(entity.label) : undefined)
        const tone = pick(media?.tone, data) ?? "default"
        const subtitle = (layout.subtitle ?? [])
            .map((id) => resolveField(fieldById(entity, id), data).text)
            .filter((t) => t && t !== "—")
            .join(" · ")
        const title = resolveField(fieldById(entity, layout.title), data).text
        const code = layout.code ? resolveField(fieldById(entity, layout.code), data).text : ""
        const railTone = layout.rail ? (RAIL_TONE[resolveStatus(layout.rail.status(data)).intent] ?? "neutral") : "neutral"
        const RailIcon = layout.rail?.icon ?? icon ?? FileText
        // The rail carries the entity icon (its tint is the state); the title row then has no icon tile of its own.
        // Highlights speak for themselves: skip the ones with nothing to say.
        const highlights = highlightDefs.filter(({ def }) => {
            const text = resolveField(def, data).text
            return text !== "" && text !== "—"
        })
        const rail = layout.rail ? (
            <CardRail tone={railTone} side={layout.rail.side ?? "left"}>
                <RailIcon className="size-5" aria-hidden />
            </CardRail>
        ) : undefined
        const trailing = layout.trailing && layout.trailing.length > 0
            ? layout.trailing.map((id) => <FieldValue key={id} def={fieldById(entity, id)} row={data} surface="card" align="start" />)
            : null
        // A row can say it has no amount worth showing (e.g. a product that is not for sale); the
        // footer then states the alternative (the channel) instead of leaving an empty hole.
        const showFooter = footerDef ? (layout.footer?.visible?.(data) ?? true) : false
        const footerFallback = !showFooter ? layout.footer?.fallback?.value(data) : null
        const hasFooter = showFooter || Boolean(footerFallback) || Boolean(layout.footer?.lines)
        const footerCaption = showFooter ? footerDef?.label : footerFallback ? layout.footer?.fallback?.caption : undefined

        const footerLinesNode = (() => {
            if (!layout.footer?.lines) return null
            const rawLines = (data as Record<string, unknown>)["lines"]
            if (!Array.isArray(rawLines) || rawLines.length === 0) return null
            const MAX = 2
            const visible = rawLines.slice(0, MAX) as Array<{ quantity?: number | string | null; product_name?: string | null }>
            const overflow = rawLines.length - MAX
            return (
                <div className="flex flex-col gap-0.5 min-w-0">
                    {visible.map((line, i) => {
                        const qty = Math.round(parseFloat(String(line.quantity ?? 0)) * 100) / 100
                        const name = line.product_name ?? "—"
                        return (
                            <p key={i} className="text-2xs text-muted-foreground leading-tight truncate">
                                <span className="font-medium text-foreground/70">{qty}×</span> {name}
                            </p>
                        )
                    })}
                    {overflow > 0 && (
                        <p className="text-2xs text-muted-foreground/60 leading-tight">
                            +{overflow} más
                        </p>
                    )}
                </div>
            )
        })()
        // Narrow cards (container < 28rem) fold the trailing values into the label/value pairs instead of an orphan row.
        const metaItems = [
            ...metaDefs.map(({ id, def }) => ({ key: id, label: def.label, value: <FieldValue def={def} row={data} surface="card" align="start" /> })),
            ...trailingDefs.map(({ id, def }) => ({ key: `trailing-${id}`, label: def.label, value: <FieldValue def={def} row={data} surface="card" align="start" />, className: "@md:hidden" })),
        ]
        return (
            <li key={row.id} data-saved-flash={ctx.flashId === row.id || undefined} className={cn("@container min-w-0 rounded-sm ring-2 ring-transparent transition-shadow duration-700", ctx.flashId === row.id && "ring-primary/40")}>
                <EntityCard
                    variant="compact"
                    isSelected={ctx.selectedId === row.id}
                    openable={opens}
                    muted={layout.muted?.(data) ?? false}
                    rail={rail}
                    // Hub focus (Gate D 2b): while a sheet is open, the other cards step back (dimmed, no blur).
                    className={cn("h-full transition-opacity", ctx.selection === "panel" && !!ctx.selectedId && ctx.selectedId !== row.id && "opacity-40")}
                    selectable={isBulk}
                    checked={row.getIsSelected()}
                    onCheckedChange={(v) => row.toggleSelected(v)}
                    // Always visible in bulk mode: EntityCard reveals it on hover otherwise, and touch has no hover.
                    isAnySelected
                    selectionLabel={`Seleccionar ${title}`}
                >
                    {mediaOnTop && (
                        <EntityCard.Media
                            icon={icon}
                            iconClassName={TONE_CLASS[tone]}
                            imageSrc={media?.image?.(data) ?? undefined}
                            avatar={Avatar ? <Avatar row={data} /> : undefined}
                            badge={media?.badge?.(data) ?? undefined}
                            footnote={media?.footnote?.(data) ?? undefined}
                            footnoteIcon={media?.footnoteIcon}
                        />
                    )}
                    <EntityCard.Header
                        selection={mediaOnTop ? "corner" : "inline"}
                        wrapTitle={mediaOnTop}
                        code={code && code !== "—" ? code : undefined}
                        icon={mediaOnTop || rail ? undefined : icon}
                        iconClassName={TONE_CLASS[tone]}
                        imageSrc={mediaOnTop ? undefined : media?.image?.(data) ?? undefined}
                        avatar={!mediaOnTop && !rail && Avatar ? <Avatar row={data} /> : undefined}
                        title={
                            opens ? (
                                <Button data-card-open variant="link" className={cn("min-w-0 max-w-full justify-start p-0 text-left text-sm font-semibold text-foreground after:absolute after:inset-0 after:content-[''] hover:no-underline focus-visible:no-underline focus-visible:ring-0", mediaOnTop ? "h-auto min-h-0 whitespace-normal leading-tight" : "h-control-xs")} onClick={() => ctx.open(data)}>
                                    {/* A flex button cannot ellipsize its own text: the span does. */}
                                    <span className={mediaOnTop ? "line-clamp-2" : "truncate"}>{title}</span>
                                </Button>
                            ) : (
                                title
                            )
                        }
                        subtitle={subtitle || undefined}
                        // Wide trailing values (hub with label) only fit in the header on wide cards;
                        // narrow cards (container < 28rem) show them below the title instead.
                        trailing={trailing ? <div className="hidden @md:flex items-center gap-3">{trailing}</div> : undefined}
                        // Catalog cards keep the kebab in the footer (bottom-right), documents/people in the header.
                        actions={mediaOnTop ? undefined : ctx.actions?.(data, "card")}
                    />
                    {highlights.length > 0 && (
                        <EntityCard.Highlights>
                            {highlights.map(({ id, def }) => <FieldValue key={id} def={def} row={data} surface="card" align="start" />)}
                        </EntityCard.Highlights>
                    )}
                    {/* Meta lives below the header: in the header center it squeezed the title (EntityCard 1fr column). */}
                    <EntityCard.Meta items={metaItems} />
                    {layout.body && <CardBody section={layout.body} entity={entity} row={data} />}
                    {(hasFooter || mediaOnTop) && (
                        <EntityCard.Foot
                            caption={footerCaption}
                            compact={mediaOnTop && !hasFooter}
                            align={layout.footer?.align ?? "start"}
                            glyph={layout.footer?.glyph ?? true}
                            leading={footerLinesNode}
                            actions={mediaOnTop ? ctx.actions?.(data, "card") : undefined}
                        >
                            {showFooter && footerDef
                                ? <FieldValue def={footerDef} row={data} surface="cardFooter" align={layout.footer?.align ?? "start"} />
                                : footerFallback
                                    ? <span className="text-sm font-medium text-muted-foreground">{footerFallback}</span>
                                    : null}
                        </EntityCard.Foot>
                    )}
                </EntityCard>
            </li>
        )
    }

    if (status === "loading") {
        const mediaOnTop = layout.media?.placement === "top"
        const hasRail = Boolean(layout.rail)
        const hasFooter = Boolean(footerDef || layout.footer)
        const hasHighlights = highlightDefs.length > 0
        const hasMeta = metaDefs.length > 0 || trailingDefs.length > 0
        const hasSubtitle = Boolean(layout.subtitle?.length)
        const hasTrailing = trailingDefs.length > 0
        const hasCode = Boolean(layout.code)

        const metricsCount = (() => {
            if (!layout.body) return undefined
            if (layout.body.kind === "metrics") return layout.body.fields.length
            if (layout.body.kind === "workflow") {
                const ids = [layout.body.lines, layout.body.total, layout.body.pending, layout.body.date].filter(Boolean)
                return ids.length
            }
            return undefined
        })()
        const isProgressBody = layout.body?.kind === "progress"

        // Lead icon is present if not mediaOnTop and not rail and there is media or entity has an icon
        const hasLead = !mediaOnTop && !hasRail && Boolean(layout.media?.avatar || layout.media?.icon || layout.media?.iconFor || entity.label !== undefined)

        // Count of cards matching page size or filling the grid neatly
        const skeletonCount = (() => {
            const pageSize = table.state.pagination?.pageSize
            if (pageSize && pageSize > 0) {
                return Math.min(pageSize, isCatalog ? 15 : 12)
            }
            return isCatalog ? 8 : 6
        })()

        return (
            <div className="@container flex flex-1 min-h-0 flex-col overflow-auto">
                <ul className={cn(gridClass, "content-start")} aria-busy>
                    {Array.from({ length: skeletonCount }, (_, i) => (
                        <li key={i} className="@container min-w-0">
                            <EntityCard.Skeleton
                                variant="compact"
                                className="h-full"
                                rail={hasRail ? { side: layout.rail?.side } : false}
                                media={mediaOnTop && (layout.media?.image || layout.media?.avatar ? true : "row")}
                                code={hasCode}
                                lead={hasLead}
                                subtitle={hasSubtitle}
                                trailing={hasTrailing}
                                highlights={hasHighlights}
                                highlightsCount={highlightDefs.length}
                                meta={hasMeta}
                                metaCount={metaDefs.length}
                                metrics={metricsCount}
                                showBody={isProgressBody}
                                fields={isProgressBody ? 1 : 0}
                                foot={hasFooter || mediaOnTop}
                                footAmount={hasFooter}
                                footAlign={layout.footer?.align}
                                footLines={Boolean(layout.footer?.lines)}
                            />
                        </li>
                    ))}
                </ul>
            </div>
        )
    }

    return (
        // Same frame as the table: the cards scroll inside the available height, pagination stays below.
        <div className={cn("flex flex-col gap-2 min-h-0", maxHeight === undefined && "flex-1")} style={maxHeight === undefined ? undefined : { maxHeight }}>
            {/* p-0.5 keeps focus rings and the selected-card accent visible at the scroll edges. */}
            <div className="@container flex flex-1 min-h-0 flex-col gap-4 overflow-auto p-0.5">
                {groups ? (
                    groups.map((group) => (
                        <section key={group.key} aria-label={group.label} className="flex flex-col gap-2">
                            <h3 className={cn("px-1", HEADER_TEXT)}>
                                <GroupHeading group={group} />
                            </h3>
                            {group.open !== false && group.rows.length > 0 && <ul className={gridClass}>{group.rows.map(renderCard)}</ul>}
                            {group.open !== false && <GroupFooter group={group} as="block" />}
                        </section>
                    ))
                ) : (
                    <ul className={gridClass} aria-label={ctx.label}>{table.getRowModel().rows.map(renderCard)}</ul>
                )}
            </div>
            {ctx.collection.paginated && <Pager table={table} paging={paging} moreStep={moreStep} pager={pager} />}
        </div>
    )
}

function CardBody<T, Id extends string>({ section, entity, row }: { section: CardSection<T, Id>; entity: EntityRef<T>; row: T }) {
    const metric = (id: Id) => {
        const def = fieldById(entity, id)
        return { label: def.label, value: <FieldValue def={def} row={row} surface="card" align="start" /> }
    }
    switch (section.kind) {
        case "workflow": {
            const ids = [section.lines, section.total, section.pending, section.date].filter((id): id is Id => !!id)
            return <EntityCard.Metrics metrics={ids.map(metric)} className="flex-wrap" />
        }
        case "lines": {
            // Render card-level line summary: "qty× product_name" rows (max 3 + overflow count).
            // `row` is typed as T; lines live on the raw data under `lines` if present.
            const rawLines = (row as Record<string, unknown>)["lines"]
            if (!Array.isArray(rawLines) || rawLines.length === 0) return null
            const MAX = 3
            const visible = rawLines.slice(0, MAX) as Array<{ quantity?: number | string | null; product_name?: string | null }>
            const overflow = rawLines.length - MAX
            return (
                <div className="border-t border-border/50 pt-1.5 mt-1 flex flex-col gap-0.5">
                    {visible.map((line, i) => {
                        const qty = Math.round(parseFloat(String(line.quantity ?? 0)) * 100) / 100
                        const name = line.product_name ?? "—"
                        return (
                            <p key={i} className="text-2xs text-muted-foreground leading-tight truncate">
                                <span className="font-medium text-foreground/70">{qty}×</span> {name}
                            </p>
                        )
                    })}
                    {overflow > 0 && (
                        <p className="text-2xs text-muted-foreground/60 leading-tight">
                            +{overflow} más
                        </p>
                    )}
                </div>
            )
        }
        case "metrics":
            return <EntityCard.Metrics metrics={section.fields.map(metric)} className="flex-wrap" />
        case "progress":
            return (
                <EntityCard.Body>
                    <FieldValue def={fieldById(entity, section.field)} row={row} surface="card" align="start" />
                </EntityCard.Body>
            )
        case "custom": {
            const Section = section.component
            return <Section row={row} />
        }
    }
}

// ─── Public compound ─────────────────────────────────────────────────────────

export const Collection = Object.assign(Root, { Root, Toolbar, View, Table: TableSurface, Grid, BulkBar, Analytics })

