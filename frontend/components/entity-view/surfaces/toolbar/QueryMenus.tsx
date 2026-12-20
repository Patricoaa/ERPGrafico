"use client"

import * as React from "react"
import { ArrowDown, ArrowUp, ArrowUpDown, Check, Columns3, Layers, Plus, X, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
import { MAX_SORT_KEYS, type CompiledSortField } from "../../core/define-query"
import { CommandButton, CMYK_ACCENT } from "@/components/shared"

const SECTION = "px-3 pb-1 pt-2 text-3xs font-semibold uppercase tracking-widest text-muted-foreground"

function parseKey(spec: string): { id: string; desc: boolean } {
    return spec.startsWith("-") ? { id: spec.slice(1), desc: true } : { id: spec, desc: false }
}

// ─── Sort ────────────────────────────────────────────────────────────────────

interface SortMenuProps {
    fields: readonly CompiledSortField[]
    sort: readonly string[]
    defaultSort: readonly string[]
    onChange: (next: string[]) => void
}

/** Sort body, shared by its own popover and the narrow-screen «Ajustes» popover. */
export function SortMenuBody({ fields, sort, defaultSort, onChange }: SortMenuProps) {
    if (fields.length === 0) return null
    const labelOf = (id: string) => fields.find((f) => f.id === id)?.label ?? id
    const keys = sort.map(parseKey)
    const unused = fields.filter((f) => !keys.some((k) => k.id === f.id))
    const write = (next: { id: string; desc: boolean }[]) => onChange(next.map((k) => `${k.desc ? "-" : ""}${k.id}`))
    return (
        <>
            <p className={SECTION}>Ordenar por</p>
            <ol aria-label="Claves de orden" className="flex flex-col gap-1 px-2 pb-2">
                {keys.map((key, index) => (
                    <li key={key.id} className="flex items-center gap-1.5">
                        <span className="w-4 text-center font-mono text-3xs text-muted-foreground">{index + 1}</span>
                        <select
                            aria-label={`Campo ${index + 1}`}
                            value={key.id}
                            onChange={(e) => write(keys.map((k, i) => (i === index ? { ...k, id: e.target.value } : k)))}
                            className="h-control-xs min-w-0 flex-1 rounded-sm border border-border/40 bg-background px-1.5 text-xs"
                        >
                            {[fields.find((f) => f.id === key.id), ...unused].filter((f): f is CompiledSortField => !!f).map((f) => (
                                <option key={f.id} value={f.id}>{f.label}</option>
                            ))}
                        </select>
                        <Button
                            variant="outline"
                            size="icon-sm"
                            className="size-control-xs"
                            aria-label={`${labelOf(key.id)}: ${key.desc ? "descendente, cambiar a ascendente" : "ascendente, cambiar a descendente"}`}
                            onClick={() => write(keys.map((k, i) => (i === index ? { ...k, desc: !k.desc } : k)))}
                        >
                            {key.desc ? <ArrowDown className="size-3.5" aria-hidden /> : <ArrowUp className="size-3.5" aria-hidden />}
                        </Button>
                        {index > 0 && (
                            <Button variant="ghost" size="icon-sm" className="size-control-xs" aria-label={`Subir ${labelOf(key.id)}`} onClick={() => write([...keys.slice(0, index - 1), key, keys[index - 1], ...keys.slice(index + 1)])}>
                                <ArrowUp className="size-3 opacity-60" aria-hidden />
                            </Button>
                        )}
                        <Button variant="ghost" size="icon-sm" className="size-control-xs" aria-label={`Quitar ${labelOf(key.id)}`} onClick={() => write(keys.filter((_, i) => i !== index))}>
                            <X className="size-3.5" aria-hidden />
                        </Button>
                    </li>
                ))}
                {keys.length === 0 && <li className="px-1 py-1 text-xs text-muted-foreground">Orden del servidor</li>}
            </ol>
            <div className="flex items-center justify-between border-t border-border/50 px-2 py-1.5">
                <Button variant="ghost" size="sm" className="h-control-xs gap-1 text-xs" disabled={keys.length >= MAX_SORT_KEYS || unused.length === 0} onClick={() => write([...keys, { id: unused[0].id, desc: false }])}>
                    <Plus className="size-3.5" aria-hidden />
                    {keys.length === 0 ? "Agregar orden" : "Agregar orden secundario"}
                </Button>
                <Button variant="ghost" size="sm" className="h-control-xs text-xs text-muted-foreground" onClick={() => onChange([...defaultSort])}>
                    Restablecer
                </Button>
            </div>
        </>
    )
}

/** Up to three sort keys with an explicit direction (ADR-0158 §6). The first key is the one the header shows. */
export function SortMenu({ fields, sort, defaultSort, onChange }: SortMenuProps) {
    const [open, setOpen] = React.useState(false)
    if (fields.length === 0) return null
    const labelOf = (id: string) => fields.find((f) => f.id === id)?.label ?? id
    const keys = sort.map(parseKey)
    const first = keys[0]
    const value = first ? `${labelOf(first.id)} ${first.desc ? "↓" : "↑"}${keys.length > 1 ? ` +${keys.length - 1}` : ""}` : undefined
    const spoken = first ? `${labelOf(first.id)} ${first.desc ? "descendente" : "ascendente"}${keys.length > 1 ? ` y ${keys.length - 1} más` : ""}` : undefined

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <CommandButton icon={ArrowUpDown} name="Ordenar" value={value} valueLabel={spoken} aria-expanded={open} />
            </PopoverTrigger>
            <PopoverContent align="start" className="w-72 p-0">
                <SortMenuBody fields={fields} sort={sort} defaultSort={defaultSort} onChange={onChange} />
            </PopoverContent>
        </Popover>
    )
}

// ─── Group ───────────────────────────────────────────────────────────────────

interface GroupMenuProps {
    fields: readonly { id: string; label: string }[]
    value: string | null
    onChange: (next: string | null) => void
}

/** Group body, shared by its own popover and the narrow-screen «Ajustes» popover. */
export function GroupMenuBody({ fields, value, onSelect }: Omit<GroupMenuProps, "onChange"> & { onSelect: (next: string | null) => void }) {
    if (fields.length === 0) return null
    const current = fields.find((f) => f.id === value)
    const options = [{ id: null, label: "Sin agrupar" }, ...fields]
    return (
        <>
            <p className={SECTION}>Agrupar por</p>
            <div role="radiogroup" aria-label="Agrupar por" className="pb-1">
                {options.map((option) => (
                    <RadioRow
                        key={option.id ?? "none"}
                        label={option.label}
                        checked={(option.id ?? null) === (current?.id ?? null)}
                        onSelect={() => onSelect(option.id)}
                    />
                ))}
            </div>
        </>
    )
}

/** One grouping level (ADR-0158 §7). */
export function GroupMenu({ fields, value, onChange }: GroupMenuProps) {
    const [open, setOpen] = React.useState(false)
    if (fields.length === 0) return null
    const current = fields.find((f) => f.id === value)
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <CommandButton icon={Layers} name="Agrupar" value={current?.label} aria-expanded={open} />
            </PopoverTrigger>
            <PopoverContent align="start" className="w-56 p-0">
                <GroupMenuBody fields={fields} value={value} onSelect={(next) => { onChange(next); setOpen(false) }} />
            </PopoverContent>
        </Popover>
    )
}

function RadioRow({ label, checked, onSelect }: { label: string; checked: boolean; onSelect: () => void }) {
    return (
        <Button variant="ghost" size="sm" role="radio" aria-checked={checked} onClick={onSelect} className={cn("h-control-sm w-full justify-start gap-2 rounded-none px-3 text-xs font-normal", checked && "font-semibold")}>
            <span className={cn("size-3.5 shrink-0 rounded-full border border-border", checked && "border-4 border-primary")} aria-hidden />
            {label}
        </Button>
    )
}

// ─── Display ─────────────────────────────────────────────────────────────────

export interface LayoutOption {
    value: string
    label: string
    icon: LucideIcon
}

export interface ColumnOption {
    id: string
    label: string
    visible: boolean
    /** The identifier column cannot be hidden. */
    locked?: boolean
}

interface DisplayMenuProps {
    layouts: readonly LayoutOption[]
    layout: string
    onLayoutChange: (next: string) => void
    columns: readonly ColumnOption[]
    onColumnToggle: (id: string, visible: boolean) => void
}

interface LayoutToggleProps {
    layouts: readonly LayoutOption[]
    layout: string
    onLayoutChange: (next: string) => void
}

interface ColumnsMenuProps {
    columns: readonly ColumnOption[]
    onColumnToggle: (id: string, visible: boolean) => void
}

/** Visible columns: checkboxes; the identifier column is disabled and marked «fija». */
export function ColumnsMenuBody({ columns, onColumnToggle }: ColumnsMenuProps) {
    return (
        <ul aria-label="Columnas" className="max-h-64 overflow-y-auto pb-1">
            {columns.map((column) => (
                <li key={column.id}>
                    <label className={cn("flex items-center gap-2 px-3 py-1.5 text-xs", column.locked ? "text-muted-foreground" : "cursor-pointer hover:bg-muted")}>
                        <Checkbox aria-label={column.label} checked={column.visible} disabled={column.locked} onCheckedChange={(checked) => onColumnToggle(column.id, checked === true)} />
                        <span className="truncate">{column.label}</span>
                        {column.locked && <span className="ml-auto text-3xs">fija</span>}
                    </label>
                </li>
            ))}
        </ul>
    )
}

/** Display body for the narrow-screen «Ajustes» popover: layout radios + visible columns. */
export function DisplayMenuBody({ layouts, layout, onLayoutChange, columns, onColumnToggle }: DisplayMenuProps) {
    const showLayouts = layouts.length > 1
    const showColumns = columns.length > 0
    if (!showLayouts && !showColumns) return null
    const current = layouts.find((l) => l.value === layout) ?? layouts[0]
    return (
        <>
            {showLayouts && (
                <>
                    <p className={SECTION}>Presentación</p>
                    <div role="radiogroup" aria-label="Presentación" className="grid grid-cols-2 gap-1 px-2 pb-2">
                        {layouts.map((option) => {
                            const Icon = option.icon
                            const checked = option.value === current?.value
                            return (
                                <Button key={option.value} variant={checked ? "secondary" : "ghost"} size="sm" role="radio" aria-checked={checked} onClick={() => onLayoutChange(option.value)} className="h-control-sm justify-start gap-1.5 text-xs">
                                    <Icon className="size-3.5" aria-hidden />
                                    {option.label}
                                    {checked && <Check className="ml-auto size-3" aria-hidden />}
                                </Button>
                            )
                        })}
                    </div>
                </>
            )}
            {showColumns && (
                <>
                    <p className={cn(SECTION, showLayouts && "border-t border-border/50")}>Columnas</p>
                    <ColumnsMenuBody columns={columns} onColumnToggle={onColumnToggle} />
                </>
            )}
        </>
    )
}

/** Layout of the collection as a segmented toggle group (ADR-0165; was part of «Vista»). */
export function LayoutToggle({ layouts, layout, onLayoutChange }: LayoutToggleProps) {
    if (layouts.length <= 1) return null
    const current = layouts.find((l) => l.value === layout) ?? layouts[0]
    return (
        <ToggleGroup
            type="single"
            variant="segmented"
            value={current?.value}
            // Radix emits "" when the active option is pressed again: a layout is always chosen.
            onValueChange={(next) => { if (next) onLayoutChange(next) }}
            aria-label="Presentación"
        >
            {layouts.map((option) => {
                const Icon = option.icon
                return (
                    <ToggleGroupItem key={option.value} value={option.value} aria-label={option.label} title={option.label} className="h-control-sm px-2">
                        <Icon className="size-4" aria-hidden />
                    </ToggleGroupItem>
                )
            })}
        </ToggleGroup>
    )
}

/** Visible columns in their own dropdown (ADR-0165). The value is how many are hidden. */
export function ColumnsMenu({ columns, onColumnToggle }: ColumnsMenuProps) {
    const [open, setOpen] = React.useState(false)
    if (columns.length === 0) return null
    const hidden = columns.filter((column) => !column.visible && !column.locked).length
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <CommandButton icon={Columns3} name="Columnas" value={hidden > 0 ? `${hidden} ${hidden === 1 ? "oculta" : "ocultas"}` : undefined} aria-expanded={open} />
            </PopoverTrigger>
            <PopoverContent align="start" className="w-64 p-0">
                <p className={SECTION}>Columnas</p>
                <ColumnsMenuBody columns={columns} onColumnToggle={onColumnToggle} />
            </PopoverContent>
        </Popover>
    )
}

// ─── Views ───────────────────────────────────────────────────────────────────

interface ViewTabsProps {
    views: readonly { id: string; label: string }[]
    activeId: string | null
    onSelect: (id: string) => void
    dirty: boolean
    onReset: () => void
    /** Right-hand slot: the collection utility actions replace the old record count (ADR-0158 §1). */
    children?: React.ReactNode
    /** Rows of each view with its own filters (`facets/?views=`), for the views with `count: true`. */
    viewCounts?: Readonly<Record<string, number>>
}

/** Predefined views as tabs (ADR-0158 §9), with «Restablecer» once the state drifts from the view. */
export function ViewTabs({ views, activeId, onSelect, dirty, onReset, children, viewCounts }: ViewTabsProps) {
    const single = views.length === 1
    return (
        <div className="flex flex-wrap items-center gap-x-1 border-b border-border/50">
            <div role="tablist" aria-label="Vistas" className="flex flex-wrap items-center">
                {views.map((view, index) => {
                    const selected = view.id === activeId
                    const total = viewCounts?.[view.id]
                    const accent = CMYK_ACCENT[index % CMYK_ACCENT.length]
                    const interactive = !single
                    return (
                        <Button
                            key={view.id}
                            variant="ghost"
                            size="sm"
                            role="tab"
                            aria-selected={selected}
                            data-state={selected ? "active" : "inactive"}
                            onClick={interactive ? () => onSelect(view.id) : undefined}
                            className={cn(
                                "group relative -mb-px h-control-sm rounded-none border-b-2 border-transparent bg-transparent px-3 text-xs transition-colors duration-200",
                                "hover:bg-transparent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                                selected
                                    ? "text-foreground font-semibold"
                                    : cn("text-foreground/60 font-medium hover:font-semibold", accent.hoverText),
                                single && "cursor-default hover:font-semibold",
                            )}
                        >
                            {view.label}
                            {total !== undefined && (
                                <span className="ml-1.5 font-mono text-3xs font-normal tabular-nums text-muted-foreground">
                                    <span aria-hidden>{total}</span>
                                    <span className="sr-only">, {total} {total === 1 ? "resultado" : "resultados"}</span>
                                </span>
                            )}
                            <span
                                aria-hidden
                                className={cn(
                                    "absolute bottom-[-1px] left-0 h-[2px] w-full transition-opacity duration-200",
                                    accent.bar,
                                    selected && interactive ? "opacity-100" : "opacity-0",
                                    interactive && !selected && "group-hover:opacity-100",
                                )}
                            />
                        </Button>
                    )
                })}
            </div>
            {dirty && (
                <span className="flex items-center gap-1.5 text-2xs text-warning-text">
                    Filtros cambiados respecto a la vista
                    <Button variant="link" size="sm" className="h-auto p-0 text-2xs" onClick={onReset}>
                        Restablecer
                    </Button>
                </span>
            )}
            {children && <div className="ml-auto flex items-center gap-1 pl-2">{children}</div>}
        </div>
    )
}
