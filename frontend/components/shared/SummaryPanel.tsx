"use client"

import type { ReactNode } from "react"
import { MoreVertical, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

/**
 * Panel derecho de resumen (carrito del POS, lista de la calculadora de costos).
 * Una sola superficie: encabezado · líneas · total · acciones. Pensado para uso táctil:
 * todos los controles son visibles siempre y miden al menos `control-touch`.
 * Ver docs/20-contracts/component-summary-panel.md.
 */

/* ───────────────────────── Layout ───────────────────────── */

/**
 * Reparto de pantalla catálogo + resumen, idéntico en el POS y la calculadora de costos:
 * 12 columnas, 7/5 desde `lg`, apiladas por debajo. Cambiar las proporciones aquí las cambia en ambos.
 */
export function SummaryPanelLayout({ main, summary }: { main: ReactNode; summary: ReactNode }) {
    return (
        <div className="relative grid flex-1 min-h-0 grid-cols-1 gap-3 overflow-hidden p-3 md:grid-cols-12">
            <div className="flex min-h-0 flex-col md:col-span-12 lg:col-span-7">{main}</div>
            <div className="flex min-h-0 flex-col md:col-span-12 lg:col-span-5">{summary}</div>
        </div>
    )
}

/* ───────────────────────── Superficie ───────────────────────── */

export function SummaryPanel({ children, className, label }: { children: ReactNode; className?: string; /** Nombre de la región para lectores de pantalla. */ label?: string }) {
    return (
        <section aria-label={label} className={cn("surface-panel flex min-h-0 flex-1 flex-col overflow-hidden", className)}>
            {children}
        </section>
    )
}

/* ───────────────────────── Menú ⋮ ───────────────────────── */

export interface SummaryMenuItem {
    id: string
    label: string
    icon?: LucideIcon
    onSelect: () => void
    /** Texto a la derecha (p. ej. el descuento ya aplicado). */
    detail?: ReactNode
    destructive?: boolean
    /** Oculta la entrada (permiso, estado). Si no queda ninguna, el menú no se dibuja. */
    hidden?: boolean
}

interface SummaryMenuProps {
    items: SummaryMenuItem[]
    label?: string
    /** Tamaño de los controles de una línea, en vez del encabezado. */
    compact?: boolean
    /** Con una sola entrada visible muestra su icono en vez del menú. Si destruye algo, la entrada debe pedir confirmación. */
    singleAsIcon?: boolean
}

export function SummaryMenu({ items, label = "Más acciones", compact = false, singleAsIcon = false }: SummaryMenuProps) {
    const visible = items.filter(item => !item.hidden)
    if (visible.length === 0) return null

    const triggerClass = cn("shrink-0 text-muted-foreground hover:text-foreground", compact ? "size-control-lg rounded-sm" : "size-control-touch")
    const [only] = visible
    if (singleAsIcon && visible.length === 1 && only.icon) {
        return (
            <Button variant="ghost" size="icon" type="button" aria-label={only.label} title={only.label} onClick={only.onSelect} className={cn(triggerClass, only.destructive && "hover:text-destructive")}>
                <only.icon className="size-5" aria-hidden />
            </Button>
        )
    }

    const regular = visible.filter(item => !item.destructive)
    const destructive = visible.filter(item => item.destructive)

    const renderItem = (item: SummaryMenuItem) => (
        <DropdownMenuItem
            key={item.id}
            onSelect={item.onSelect}
            className={cn("h-control-touch cursor-pointer gap-3 text-base", item.destructive && "text-destructive focus:text-destructive")}
        >
            {item.icon && <item.icon className="size-5" aria-hidden />}
            <span>{item.label}</span>
            {item.detail && <span className="ml-auto text-sm font-bold">{item.detail}</span>}
        </DropdownMenuItem>
    )

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" type="button" aria-label={label} className={triggerClass}>
                    <MoreVertical className="size-5" aria-hidden />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-56">
                {regular.map(renderItem)}
                {regular.length > 0 && destructive.length > 0 && <DropdownMenuSeparator />}
                {destructive.map(renderItem)}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}

/* ───────────────────────── Encabezado ───────────────────────── */

interface SummaryPanelHeaderProps {
    title?: string
    /** Cantidad de ítems; se muestra como "N ítems". */
    count?: number
    /** Acción a la izquierda (p. ej. "Editar carrito"), en lugar del título. */
    leading?: ReactNode
    menu?: ReactNode
}

export function SummaryPanelHeader({ title, count, leading, menu }: SummaryPanelHeaderProps) {
    return (
        <header className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-1.5">
            {leading ?? (
                <h2 className="truncate text-base font-bold tracking-tight">{title}</h2>
            )}
            {count !== undefined && (
                <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-muted-foreground">
                    {count} {count === 1 ? "ítem" : "ítems"}
                </span>
            )}
            <span className="flex-1" />
            {menu}
        </header>
    )
}

/* ───────────────────────── Líneas ───────────────────────── */

interface SummaryLineListProps {
    children?: ReactNode
    isEmpty?: boolean
    /** Contenido del estado vacío (icono + mensaje). */
    empty?: ReactNode
    /** Esqueleto mientras carga. */
    loading?: ReactNode
    isLoading?: boolean
}

export function SummaryLineList({ children, isEmpty = false, empty, loading, isLoading = false }: SummaryLineListProps) {
    return (
        <div className="relative min-h-0 flex-1 overflow-auto px-2 py-1 scrollbar-thin">
            {isLoading ? loading : isEmpty ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-8 text-center text-muted-foreground">
                    {empty}
                </div>
            ) : (
                <ul className="divide-y divide-border/60">{children}</ul>
            )}
        </div>
    )
}

interface SummaryLineProps {
    name: ReactNode
    /** Total de la línea, ya formateado. */
    total: ReactNode
    /** Precio unitario ya formateado. Va tras la unidad o, en un panel angosto, bajo el total. */
    unit?: ReactNode
    stepper?: ReactNode
    /** Unidad de medida (texto o selector). */
    uom?: ReactNode
    /** Descuento aplicado u otro dato breve de la línea. */
    badges?: ReactNode
    /** Botones de la línea (opciones, quitar). Siempre visibles. */
    actions?: ReactNode
    /** Aviso de esta línea con su solución. Es el único lugar donde se explica un problema de la línea. */
    note?: ReactNode
    id?: string
}

/**
 * Línea de 2 filas: nombre + total, y debajo cantidad · unidad · precio · acciones. La cantidad va primero para
 * que quede alineada entre líneas. El nombre ocupa hasta dos renglones: lo que distingue un producto suele ir al final.
 */
export function SummaryLine({ name, total, unit, stepper, uom, badges, actions, note, id }: SummaryLineProps) {
    return (
        <li id={id} className="@container touch-manipulation px-1 py-2.5">
            <div className="grid gap-1.5">
                <div className="flex items-start justify-between gap-3">
                    <span className="line-clamp-2 min-w-0 text-base font-medium leading-snug text-pretty text-foreground">{name}</span>
                    <span className="shrink-0 text-right font-mono tabular-nums">
                        <span className="block text-base font-bold leading-snug text-foreground">{total}</span>
                        {unit && <span className="block text-sm text-muted-foreground @min-[29rem]:hidden">{unit} c/u</span>}
                    </span>
                </div>
                {/* Si no cabe, baja el descuento: los botones quedan siempre en su lugar. */}
                <div className="flex items-start gap-2 @max-[29rem]:gap-1 text-sm text-muted-foreground">
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 @max-[29rem]:gap-1">
                        {stepper}
                        {uom}
                        {unit && <span className="hidden whitespace-nowrap font-mono tabular-nums @min-[29rem]:inline"><span aria-hidden>× </span>{unit}</span>}
                        {badges && <span className="@max-[29rem]:order-last @max-[29rem]:basis-full">{badges}</span>}
                    </div>
                    {actions && <span className="flex shrink-0 items-center">{actions}</span>}
                </div>
                {note}
            </div>
        </li>
    )
}

/* ───────────────────────── Total ───────────────────────── */

export interface SummaryBreakdownRow {
    label: string
    value: ReactNode
}

interface SummaryTotalProps {
    label?: string
    total: ReactNode
    breakdown?: SummaryBreakdownRow[]
    /** Aviso corto bajo el total (p. ej. "Simulación, no mueve stock"). */
    note?: ReactNode
}

export function SummaryTotal({ label = "Total", total, breakdown, note }: SummaryTotalProps) {
    return (
        <div className="grid shrink-0 gap-1 border-t border-border px-3 py-2.5">
            {breakdown && breakdown.length > 0 && (
                <dl className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                    {breakdown.map(row => (
                        <div key={row.label} className="flex gap-1.5">
                            <dt>{row.label}</dt>
                            <dd className="font-mono tabular-nums">{row.value}</dd>
                        </div>
                    ))}
                </dl>
            )}
            <div className="flex items-baseline justify-between gap-3">
                <span className="text-lg font-bold">{label}</span>
                <strong className="font-mono text-3xl font-black leading-none tracking-tighter tabular-nums">{total}</strong>
            </div>
            {note && <p className="flex items-start gap-1.5 text-xs text-muted-foreground">{note}</p>}
        </div>
    )
}

/* ───────────────────────── Acciones ───────────────────────── */

export function SummaryActions({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
    return (
        <footer className="grid shrink-0 gap-2 border-t border-border bg-card px-3 pb-3 pt-3">
            {children}
            {hint && <p role="status" className="text-xs text-muted-foreground">{hint}</p>}
        </footer>
    )
}

/** Fila de botones de igual alto. `ratio` reparte el ancho (p. ej. "1:2" para Atrás / Siguiente). */
export function SummaryActionRow({ children, ratio = "1:1" }: { children: ReactNode; ratio?: "1:1" | "1:2" }) {
    return (
        // Container query: two columns only when each button has ~11 rem (a two-line label fits, as on the POS at 1024 px); a phone stacks them (P2-7).
        <div className="@container">
            <div className={cn("grid gap-2", ratio === "1:2" ? "grid-cols-[1fr_2fr]" : "grid-cols-1 @min-[23rem]:grid-cols-2")}>{children}</div>
        </div>
    )
}
