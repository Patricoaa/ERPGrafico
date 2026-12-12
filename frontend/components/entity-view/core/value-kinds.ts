import type { ComponentType } from "react"
import type { BadgeIntent, CategoryDomain } from "@/lib/badge-resolvers"
import type { EntityLabel } from "@/lib/entity-registry"

// ─── Primitive value shapes ──────────────────────────────────────────────────

/** Decimal transported as string by DRF (e.g. "1250.00"). */
export type DecimalString = string
/** ISO date (`YYYY-MM-DD`) or datetime string. */
export type ISODate = string
export type CurrencyCode = string
export type FlowDirection = "inflow" | "outflow" | "neutral"
/** `cardFooter`: the pinned amount of an entity card (same as `card`, at the kit's amount size). */
export type Surface = "table" | "card" | "cardFooter" | "kanban" | "export"
export type Align = "start" | "center" | "end"

/** Status rendered by StatusBadge (invariant #7). */
export interface StatusValue {
    status: string
    label?: string
    intent?: BadgeIntent
}

type Numeric = number | DecimalString | null | undefined

// ─── Open registry of value kinds ────────────────────────────────────────────

/**
 * Open registry of semantic value kinds (ADR-0087 §2).
 *
 * The core declares the common and frequent kinds. A feature adds its own kind by
 * module augmentation of THIS module and registers its spec with `registerValueKind`:
 *
 * ```ts
 * declare module "@/components/entity-view/core/value-kinds" {
 *   interface ValueKinds { docRef: { value: DocRefValue | null; options: { fallback?: string } } }
 * }
 * ```
 *
 * A kind enters the core only when ≥3 entities from ≥2 features use it (Gate B).
 */
export interface ValueKinds {
    text: { value: string | null | undefined; options: { tone?: "default" | "secondary"; truncate?: boolean } }
    code: { value: string | number | null | undefined; options: { prefix?: string } }
    number: { value: Numeric; options: { suffix?: string; decimals?: number } }
    quantity: { value: Numeric; options: { uom?: string | null; decimals?: number } }
    money: { value: Numeric; options: { currency?: CurrencyCode; sign?: "auto" | "always" | "never"; zero?: "show" | "dash"; /** "total": the figure that leads the row is drawn bold. */ emphasis?: "total" } }
    flow: { value: Numeric; options: { direction: FlowDirection; currency?: CurrencyCode; showIcon?: boolean } }
    date: { value: ISODate | null | undefined; options: { time?: boolean; /** Activity lists: a "hoy" / "ayer" / "hace N d" line under dates of the last 7 days. */ relative?: boolean } }
    dateRange: { value: { from: ISODate; to: ISODate | null } | null; options: Record<never, never> }
    status: {
        value: StatusValue | null
        /** `"exception"`: warning and destructive states keep the filled badge; every other state is drawn quiet (dot + text). For lists where most rows are in a completed state. */
        options: { emphasis?: "exception" }
    }
    /** Multi-axis document hub with its readable label (Gate C: same vocabulary in table and card). */
    hubStatus: { value: object | null; options: { entity: EntityLabel; caption: StatusValue; /** Table only: names the next step after the icons ("Por cobrar"; sales or purchases cycle). Off: icons alone. */ next?: "sales" | "purchases" } }
    contact: { value: { id: number; name: string } | null; options: { /** Blobatar before the name on tables (default). `false` for secondary columns. */ avatar?: boolean } }
    tags: { value: readonly string[] | null; options: { domain?: CategoryDomain } }
    progress: {
        value: { done: number; total: number } | null
        /** `thresholds` (percent of the total): for figures where "full" is an alert (budget, credit line). From `warn` the bar is amber and from `danger` red, with the label in bold; without it, "full" is the green completion state. */
        options: { format?: "percent" | "ratio"; thresholds?: { warn: number; danger: number } }
    }
    /**
     * One cell, one identity: the primary line carries the hierarchy, `secondary` and `meta` qualify it
     * (who, how much). Replaces two or three columns that repeat the same row's context.
     */
    stack: { value: { primary: string; secondary?: string | null; meta?: string | null; /** Seed of the `leading: "avatar"` picture; defaults to `primary`. Use the account name where the person also appears elsewhere. */ avatarKey?: string } | null; options: { leading?: "avatar" } }
    /** A due date that is still open or already settled (ADR-0208). The hint under the date only exists while `open`. */
    dueDate: { value: { date: ISODate | null | undefined; open: boolean }; options: Record<never, never> }
}

export type ValueKind = keyof ValueKinds
export type KindValue<K extends ValueKind> = ValueKinds[K]["value"]
export type KindOptions<K extends ValueKind> = ValueKinds[K]["options"]

export interface ValueRenderProps<K extends ValueKind> {
    value: KindValue<K>
    options: KindOptions<K>
    surface: Surface
    align: Align
    /** Field label: accessible name for widgets that need one (progressbar, icon-only values). */
    label: string
}

/** Contract of a kind: pure format (export, subtitle, a11y text) + optional sort key + renderer. */
export interface ValueKindSpec<K extends ValueKind> {
    format: (value: KindValue<K>, options: KindOptions<K>) => string
    /** Sort key. Defaults to `format`. Sorting always uses the displayed semantics (fixes sort-on-raw-key). */
    sortValue?: (value: KindValue<K>, options: KindOptions<K>) => string | number | null
    /** Default alignment in tables (numbers right-aligned). */
    align?: Align
    /**
     * The value can shrink with an ellipsis when the table is narrower than its content (free text,
     * names). Numbers, money, dates and statuses keep their width. The renderer must truncate.
     */
    shrink?: boolean
    render: ComponentType<ValueRenderProps<K>>
    /**
     * Phrasing-content renderer (spans only), used where the value sits inside a link or button
     * such as the row's primary cell. Kinds without it fall back to their formatted text there.
     */
    inline?: ComponentType<ValueRenderProps<K>>
}

type Registry = { [K in ValueKind]?: ValueKindSpec<K> }
const registry: Registry = {}

export function registerValueKind<K extends ValueKind>(kind: K, spec: ValueKindSpec<K>): void {
    // Single bridge of the registry (TS#30581): writing through a generic key widens the slot to the
    // intersection of every kind's spec. Reads (`getValueKind`) keep the correlation without a cast.
    registry[kind] = spec as Registry[K]
}

/** Resolves a registered kind. Indexing the homomorphic mapped `Registry` with `K` keeps the correlation (no cast). */
export function getValueKind<K extends ValueKind>(kind: K): ValueKindSpec<K> {
    const spec = registry[kind]
    if (!spec) {
        throw new Error(`entity-view: el tipo de valor "${String(kind)}" no está registrado`)
    }
    return spec
}
