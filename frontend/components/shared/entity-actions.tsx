import { type ReactNode } from "react"
import type { LucideIcon } from "lucide-react"
import { DataCell, type ActionMenuItem } from "./DataTableCells"
import type { DocumentActionItem } from "./DocumentActionsMenu"
import { ROW_ACTIONS, type RowActionKey } from "@/lib/row-actions"

// ─── Structured Action Types ────────────────────────────────────────────────

/**
 * A single action in structured form — used by `auto()` for automatic
 * ActionSingle / ActionMenu detection based on visible count.
 *
 * Separators are only meaningful inside ActionMenu (2+ visible actions).
 */
export type StructuredAction =
    | {
        action: RowActionKey
        /** The event is absent when the action runs from the drawer's ⋮ (ADR-0171). */
        onClick: (e?: React.MouseEvent) => void
        /**
         * Where the action shows (ADR-0171). Default: `"row"` for navigation (`detail`, `view`, `hub`,
         * `edit`: inside the drawer you are already there) and `"both"` for the rest.
         */
        surface?: "row" | "drawer" | "both"
        /** Whether this action is visible (default: true). Filtered before counting. */
        visible?: boolean
        /** Whether this action is visually disabled (dimmed, pointer-events-none). */
        disabled?: boolean
        /** Why it is disabled; `toMenuItems` shows it under the label in the menu. */
        disabledReason?: string
        /** Override label from registry. */
        label?: string
        /** Override icon from registry (for module-specific icons not in ROW_ACTIONS). */
        icon?: LucideIcon
        /** Semantic color token for the icon (e.g. "text-success-text", "text-destructive"). */
        iconColor?: string
        /** Extra CSS class applied to the action button. */
        className?: string
    }
    | { separator: true }

/**
 * Function returning structured actions for an entity.
 * Used by `createEntityActions` to enable the `auto()` method.
 */
export type StructuredActions<T, Ctx> = (item: T, ctx: Ctx) => StructuredAction[]

// ─── Surfaces (ADR-0171) ────────────────────────────────────────────────────

const ROW_ONLY: ReadonlySet<RowActionKey> = new Set<RowActionKey>(["detail", "view", "hub", "edit"])

/** Navigation actions (open the record): row-only by default and never gated by the change permission. */
export function isNavigationAction(action: RowActionKey): boolean {
    return ROW_ONLY.has(action)
}

function surfaceOf(a: Extract<StructuredAction, { action: RowActionKey }>): "row" | "drawer" | "both" {
    return a.surface ?? (ROW_ONLY.has(a.action) ? "row" : "both")
}

/** Visible in the row: not hidden and not drawer-only. Separators pass. */
function inRow(a: StructuredAction): boolean {
    if (!('action' in a)) return true
    return a.visible !== false && surfaceOf(a) !== "drawer"
}

/** Click of the row's only visible action, or `null` with 0, 2+ or a disabled one (a disabled action never runs from a row click). */
export function defaultActionOf(actions: StructuredAction[]): ((e: React.MouseEvent) => void) | null {
    const visible = actions.filter(inRow)
    const only = visible.length === 1 ? visible[0] : null
    if (!only || !('action' in only) || only.disabled) return null
    return only.onClick as (e: React.MouseEvent) => void
}

/**
 * Structured actions → items of the drawer's ⋮ (`DocumentActionsMenu`, ADR-0171): drops row-only
 * navigation, hidden actions and separators; archive and destructive intents go last, separated.
 */
export function toDrawerItems(actions: StructuredAction[]): DocumentActionItem[] {
    // Several actions may share one kind (a partner has four `detail` ones): the menu keys items by id,
    // so repeats get the label appended. The first of each kind keeps the plain id.
    const seen = new Set<string>()
    return actions.flatMap((a) => {
        if (!('action' in a) || a.visible === false || surfaceOf(a) === "row") return []
        const meta = ROW_ACTIONS[a.action]
        const label = a.label ?? meta.label
        const id = seen.has(a.action) ? `${a.action}:${label}` : a.action
        seen.add(a.action)
        return [{
            id,
            label,
            icon: a.icon ?? meta.icon,
            // A disabled action never runs, whatever renders it (the menu item only dims it).
            onClick: () => { if (!a.disabled) a.onClick() },
            disabled: a.disabled ?? false,
            disabledReason: a.disabledReason,
            destructive: meta.intent === "destructive" || a.action === "archive",
        }]
    })
}

// ─── renderActions utility ──────────────────────────────────────────────────

/**
 * The lone visible action, drawn as the hover arrow (`ActionSingle`), named by its label. A disabled one
 * goes to the menu instead: `ActionSingle` has no disabled state, so it would stay clickable.
 */
function singleAction(visible: StructuredAction[]): { onClick: (e: React.MouseEvent) => void; title: string } | null {
    const a = visible.length === 1 ? visible[0] : undefined
    if (!a || !('action' in a) || a.disabled) return null
    return { onClick: a.onClick, title: a.label ?? ROW_ACTIONS[a.action].label }
}

/**
 * Converts structured actions to JSX for card surfaces (EntityCard, Kanban).
 *
 * Uses the same components as DataTable for consistent behavior:
 * - 0 visible → null
 * - 1 visible → `DataCell.ActionSingle` — ArrowRight, hidden by default, revealed on hover
 * - 2+ visible → `DataCell.ActionMenu` — kebab (`MoreVertical`) always visible
 *
 * Parent must have the `group` class for `ActionSingle` hover-reveal to work.
 */
export function renderActions(
    structuredActions: StructuredAction[],
): ReactNode {
    const visible = structuredActions.filter(inRow)
    if (visible.length === 0) return null

    const single = singleAction(visible)
    if (single) return <DataCell.ActionSingle onClick={single.onClick} title={single.title} />

    return (
        <DataCell.ActionMenu
            items={toMenuItems(structuredActions)}
        />
    )
}

// ─── Structured → ActionMenuItem[] converter ────────────────────────────────

/**
 * Converts structured actions to `ActionMenuItem[]` for `DataCell.ActionMenu`.
 * Filters out separators when there are < 2 visible actions.
 */
export function toMenuItems(actions: StructuredAction[]): ActionMenuItem[] {
    return actions
        .filter(inRow)
        .map((a) => {
            if (!('action' in a)) return { separator: true as const }
            return {
                action: a.action,
                onClick: a.onClick,
                disabled: a.disabled,
                disabledReason: a.disabledReason,
                label: a.label,
                icon: a.icon,
            }
        })
}

// ─── Factory ────────────────────────────────────────────────────────────────

/**
 * createEntityActions — Generic factory for entity actions shared between
 * entity-view collections (`forCollection`) and EntityCard (`render`).
 *
 * Supports two patterns:
 *
 * **1. Structured data (preferred for new code):**
 * ```tsx
 * export const myActions = createEntityActions<MyEntity, MyActionsCtx>(
 *   (item, ctx) => [
 *     { action: "edit", onClick: () => ctx.onEdit(item.id) },
 *     ...(!item.is_default ? [{ action: "delete", onClick: () => ctx.onDelete(item) }] : []),
 *   ]
 * )
 *
 * // DataTable — auto-detects ActionSingle (1 visible) vs ActionMenu (2+)
 * <Collection.Root actions={myActions.forCollection(ctx)}>
 *
 * // EntityCard — converts structured data → JSX
 * <EntityCard actions={myActions.render(item, ctx)} />
 * ```
 *
 * **2. JSX (legacy, still supported):**
 * ```tsx
 * export const myActions = createEntityActions<MyEntity, MyActionsCtx>(
 *   (item, ctx) => (
 *     <DataCell.Action action="edit" onClick={() => ctx.onEdit(item.id)} />
 *   )
 * )
 * <Collection.Root actions={myActions.forCollection(ctx)}>
 * ```
 */
export type EntityActionsReturn<T, Ctx> = {
    /** entity-view `Collection.Root actions`: table cell (`.cell`) or card actions (`.render`) per surface (ADR-0087). */
    forCollection: (ctx: Ctx) => (item: T, surface: "table" | "card") => ReactNode
    render: (item: T, ctx: Ctx) => ReactNode
    /** The structured actions of a record (ADR-0171); `[]` for a legacy JSX definition. */
    structured: (item: T, ctx: Ctx) => StructuredAction[]
    defaultAction: (ctx: Ctx) => ((item: T) => ((e: React.MouseEvent) => void) | null)
}

export function createEntityActions<T, Ctx = object>(
    render: (item: T, ctx: Ctx) => ReactNode | StructuredAction[],
): EntityActionsReturn<T, Ctx> {
    /** Detect if render returns structured data (array) or JSX (ReactNode). */
    const isStructured = (result: unknown): result is StructuredAction[] =>
        Array.isArray(result)

    /**
     * Table cell for one row. Counts visible actions at runtime:
     * 0 → empty, 1 → ActionSingle (ArrowRight on hover), 2+ → ActionMenu (kebab).
     * JSX from `render` (legacy) passes through.
     */
    const tableCell = (item: T, ctx: Ctx): ReactNode => {
        const result = render(item, ctx)
        if (!isStructured(result)) return result as ReactNode
        const visible = result.filter(inRow)
        if (visible.length === 0) return null
        const single = singleAction(visible)
        if (single) return <DataCell.ActionSingle onClick={single.onClick} title={single.title} />
        return <DataCell.ActionMenu items={toMenuItems(result)} />
    }

    return {
        structured: (item: T, ctx: Ctx) => {
            const result = render(item, ctx)
            return isStructured(result) ? result : []
        },

        forCollection: (ctx: Ctx) => (item: T, surface: "table" | "card") => {
            if (surface === "table") return tableCell(item, ctx)
            const result = render(item, ctx)
            return isStructured(result) ? renderActions(result) : result
        },

        /**
         * Render actions for EntityCard / Kanban.
         * Converts structured data → JSX, or passes through JSX directly.
         */
        render: (item: T, ctx: Ctx) => {
            const result = render(item, ctx)
            if (isStructured(result)) return renderActions(result)
            return result
        },

        /**
         * Returns the onClick handler of the first visible action for a given item,
         * or null if there are 0 or 2+ visible actions.
         *
         * Use with DataTable `defaultAction` or EntityCard `defaultAction` to make
         * row/card clicks execute the primary action directly.
         *
         * Usage:
         * ```tsx
         * const da = myActions.defaultAction(ctx)
         *
         * // DataTable
         * <DataTable defaultAction={(row) => da(row)} ... />
         *
         * // EntityCard
         * <EntityCard defaultAction={(e) => da(emp)?.(e)} ... />
         * ```
         */
        defaultAction: (ctx: Ctx) => {
            return (item: T) => {
                const result = render(item, ctx)
                if (!isStructured(result)) return null
                const visible = (result as StructuredAction[]).filter(inRow)
                if (visible.length === 1 && 'action' in visible[0]) {
                    return visible[0].onClick as (e: React.MouseEvent) => void
                }
                return null
            }
        },
    }
}
