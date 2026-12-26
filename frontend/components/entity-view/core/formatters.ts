import { resolveCategory, type CategoryDomain } from "@/lib/badge-resolvers"
import { formatMoney, formatQuantity } from "@/lib/money"
import { EMPTY_VALUE, formatPlainDate, isMissing, parseDateOnly, translateStatus } from "@/lib/utils"

export { isMissing }
import type { CurrencyCode, DecimalString, FlowDirection, ISODate, StatusValue } from "./value-kinds"

/**
 * Pure formatters (ADR-0087 §2, P1). Single source for table, card, subtitle,
 * accessible text and export. Missing data renders as `EMPTY`.
 */
export const EMPTY = EMPTY_VALUE

type Numeric = number | DecimalString | null | undefined

export function toNumber(value: Numeric): number | null {
    if (value === null || value === undefined || value === "") return null
    const n = typeof value === "number" ? value : Number(value)
    return Number.isFinite(n) ? n : null
}


export function formatText(value: string | number | null | undefined, prefix = ""): string {
    return isMissing(value) ? EMPTY : `${prefix}${String(value)}`
}

export function formatNumber(value: Numeric, decimals = 0, suffix?: string): string {
    const n = toNumber(value)
    if (n === null) return EMPTY
    const base = formatQuantity(n, decimals)
    return suffix ? `${base} ${suffix}` : base
}

export function formatMoneyValue(value: Numeric, currency: CurrencyCode = "CLP", sign: "auto" | "always" | "never" = "auto"): string {
    const n = toNumber(value)
    if (n === null) return EMPTY
    if (sign === "never") return formatMoney(Math.abs(n), currency)
    if (sign === "always" && n > 0) return `+${formatMoney(n, currency)}`
    return formatMoney(n, currency)
}

export function formatFlow(value: Numeric, direction: FlowDirection, currency: CurrencyCode = "CLP"): string {
    const n = toNumber(value)
    if (n === null) return EMPTY
    const abs = formatMoney(Math.abs(n), currency)
    if (direction === "inflow") return `+${abs}`
    if (direction === "outflow") return `−${abs}`
    return abs
}

/** Date or datetime. Datetime uses local time (`HH:mm`); date-only never shifts timezone. */
export function formatDate(value: ISODate | null | undefined, time = false): string {
    if (isMissing(value) || !value) return EMPTY
    const date = formatPlainDate(value)
    if (!time || !value.includes("T")) return date
    const d = new Date(value)
    if (Number.isNaN(d.getTime())) return date
    // Same time format as DataCell.Date showTime (es-CL, 2-digit), so text and cell agree.
    return `${date} ${TIME_FORMAT.format(d)}`
}

const TIME_FORMAT = new Intl.DateTimeFormat("es-CL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })

/** Just the `HH:mm` of a datetime value — for a separate audit-trail timestamp shown next to an unrelated business date (e.g. `ledgerDate`). */
export function formatTimeOfDay(value: string | null | undefined): string {
    if (isMissing(value) || !value) return EMPTY
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? EMPTY : TIME_FORMAT.format(d)
}

const MONTH_FORMAT = new Intl.DateTimeFormat("es-CL", { year: "numeric", month: "long" })

/** Month and year of a date-only value ("octubre de 2026"), without timezone shift. */
export function formatMonth(value: ISODate | null | undefined): string {
    if (isMissing(value) || !value) return EMPTY
    const d = parseDateOnly(value.split("T")[0])
    return Number.isNaN(d.getTime()) ? EMPTY : MONTH_FORMAT.format(d)
}

export function formatDateRange(range: { from: ISODate; to: ISODate | null } | null): string {
    if (!range) return EMPTY
    if (!range.to || range.to === range.from) return formatDate(range.from)
    return `${formatDate(range.from)} – ${formatDate(range.to)}`
}

/**
 * "hoy" / "ayer" / "hace N d" for a date within the last 7 calendar days; `null` for older, future or unreadable dates.
 * Display only (the absolute date stays the audited truth). `now` is injectable for tests.
 */
export function formatRelativeDay(value: ISODate | null | undefined, now: Date = new Date()): string | null {
    if (isMissing(value) || !value) return null
    const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value)
    if (Number.isNaN(d.getTime())) return null
    const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
    const days = Math.round((startOf(now) - startOf(d)) / 86_400_000)
    if (days < 0 || days > 7) return null
    if (days === 0) return "hoy"
    if (days === 1) return "ayer"
    return `hace ${days} d`
}

export interface DueHint {
    text: string
    /** `overdue`: past due; `soon`: due within 7 days (today included); `later`: more than 7 days away. */
    tone: "overdue" | "soon" | "later"
}

/**
 * How far a due date is, in words: "vencido hace 8 d", "vence hoy", "vence en 3 d", "en 79 d".
 * `null` when the item is settled (`open` false) or the date is missing/invalid: a paid installment is not "overdue".
 * Display only: text, sort and export keep the plain date. `now` is injectable for tests.
 */
export function dueHint(value: ISODate | null | undefined, open: boolean, now: Date = new Date()): DueHint | null {
    if (!open || isMissing(value) || !value) return null
    const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value)
    if (Number.isNaN(d.getTime())) return null
    const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
    const days = Math.round((startOf(d) - startOf(now)) / 86_400_000)
    if (days < 0) return { text: `vencido hace ${-days} d`, tone: "overdue" }
    if (days === 0) return { text: "vence hoy", tone: "soon" }
    if (days <= 7) return { text: `vence en ${days} d`, tone: "soon" }
    return { text: `en ${days} d`, tone: "later" }
}

const MONTHS_ES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]

/**
 * Compact on-screen range: "01 – 31 oct 2026" when both ends share month and year, "15 nov – 03 dic 2026" when they share the year.
 * Display only: text, sort and export keep the full `formatDateRange`. Falls back to it when a date is not `YYYY-MM-DD`.
 */
export function formatDateRangeCompact(range: { from: ISODate; to: ISODate | null } | null): string {
    if (!range) return EMPTY
    if (!range.to || range.to === range.from) return formatDate(range.from)
    const a = /^(\d{4})-(\d{2})-(\d{2})/.exec(range.from)
    const b = /^(\d{4})-(\d{2})-(\d{2})/.exec(range.to)
    if (!a || !b || a[1] !== b[1]) return formatDateRange(range)
    const month = (m: string) => MONTHS_ES[Number(m) - 1] ?? m
    if (a[2] === b[2]) return `${a[3]} – ${b[3]} ${month(b[2])} ${b[1]}`
    return `${a[3]} ${month(a[2])} – ${b[3]} ${month(b[2])} ${b[1]}`
}

export function formatStatus(value: StatusValue | null): string {
    if (!value) return EMPTY
    return value.label ?? translateStatus(value.status)
}

/** Alert tone of a progress value against `thresholds` (percent of the total); `"default"` when there are none or total is not positive. */
export function progressTone(value: { done: number; total: number } | null, thresholds?: { warn: number; danger: number }): "default" | "warning" | "destructive" {
    if (!value || !thresholds || value.total <= 0) return "default"
    const pct = (value.done / value.total) * 100
    return pct >= thresholds.danger ? "destructive" : pct >= thresholds.warn ? "warning" : "default"
}

export function formatProgress(value: { done: number; total: number } | null, format: "percent" | "ratio" = "percent"): string {
    if (!value) return EMPTY
    if (format === "ratio") return `${formatQuantity(value.done)}/${formatQuantity(value.total)}`
    if (value.total <= 0) return EMPTY
    return `${Math.round((value.done / value.total) * 100)} %`
}

export function formatTags(value: readonly string[] | null, domain?: CategoryDomain): string {
    if (!value || value.length === 0) return EMPTY
    return value.map((tag) => (domain ? resolveCategory(domain, tag).label : tag)).join(", ")
}
