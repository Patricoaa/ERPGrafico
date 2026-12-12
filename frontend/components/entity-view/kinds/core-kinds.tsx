"use client"

import {
    EMPTY,
    formatDate,
    formatDateRange,
    formatDateRangeCompact,
    formatFlow,
    formatMoneyValue,
    formatNumber,
    dueHint,
    formatRelativeDay,
    formatProgress,
    progressTone,
    formatStatus,
    formatTags,
    formatText,
    isMissing,
    toNumber,
} from "../core/formatters"
import { registerValueKind } from "../core/value-kinds"
import { ALIGN_FLEX } from "../core/align"
// After the core imports (see index.ts): the shared graph may re-enter this barrel.
import { DataCell, DomainHubStatus, StatusBadge } from "@/components/shared"
import { Blobatar } from "@/components/ui/blobatar"
import { resolveStatus } from "@/lib/badge-resolvers"
import { cn } from "@/lib/utils"

/**
 * The product's avatar (Blobatar, as in profile, comments and contact cards), static: a list is the case the package
 * keeps as a single <img>; the app wrapper animates by default, so it is switched off here. Decorative: the name is
 * always written beside it.
 */
function Avatar({ seed }: { seed: string }) {
    return <Blobatar name={seed} blobatar={{ animate: undefined }} className="size-6 shrink-0 rounded-md" />
}

/** Code content: `null` when missing so DataCell.Code renders its own empty marker. */
const codeContent = (value: string | number | null | undefined, prefix?: string) => (isMissing(value) ? null : formatText(value, prefix))

/** A state that asks for attention: its resolved intent is warning or destructive. */
const isLoudStatus = (value: { status: string; intent?: string }): boolean => {
    const intent = value.intent ?? resolveStatus(value.status).intent
    return intent === "warning" || intent === "destructive"
}

let registered = false

/** Registers the core kinds. Idempotent; called on module evaluation (barrel side-effect import). */
const DUE_TONE = {
    overdue: "text-destructive-text font-semibold",
    soon: "text-warning-text",
    later: "text-muted-foreground",
} as const

export function registerCoreValueKinds(): void {
    if (registered) return
    registered = true

    registerValueKind("text", {
        format: (v) => formatText(v),
        shrink: true,
        render: ({ value, options, align }) => {
            const Cell = options.tone === "secondary" ? DataCell.Secondary : DataCell.Text
            if (isMissing(value)) return <DataCell.Empty align={align} />
            const text = formatText(value)
            // The span is the flex item that ellipsizes when the column shrinks; the full text stays in the tooltip.
            return <Cell align={align}><span className="min-w-0 truncate" title={text}>{text}</span></Cell>
        },
        inline: ({ value }) => {
            if (isMissing(value)) return <DataCell.Empty inline />
            const text = formatText(value)
            return <DataCell.Text inline className="min-w-0 max-w-full"><span className="min-w-0 truncate" title={text}>{text}</span></DataCell.Text>
        },
    })

    registerValueKind("code", {
        format: (v, o) => formatText(v, o.prefix),
        render: ({ value, options, align }) => (
            <DataCell.Code align={align}>{codeContent(value, options.prefix)}</DataCell.Code>
        ),
        inline: ({ value, options }) => <DataCell.Code inline>{codeContent(value, options.prefix)}</DataCell.Code>,
    })

    registerValueKind("number", {
        format: (v, o) => formatNumber(v, o.decimals, o.suffix),
        sortValue: (v) => toNumber(v),
        align: "end",
        render: ({ value, options, align }) => (
            <DataCell.Number value={toNumber(value)} decimals={options.decimals} suffix={options.suffix} align={align} />
        ),
    })

    registerValueKind("quantity", {
        format: (v, o) => formatNumber(v, o.decimals, o.uom ?? undefined),
        sortValue: (v) => toNumber(v),
        align: "end",
        render: ({ value, options, align }) => (
            <DataCell.Number value={toNumber(value)} decimals={options.decimals} suffix={options.uom ?? undefined} align={align} />
        ),
    })

    registerValueKind("money", {
        format: (v, o) => formatMoneyValue(v, o.currency, o.sign),
        sortValue: (v) => toNumber(v),
        align: "end",
        render: ({ value, options, align, surface }) => (
            <DataCell.Currency
                value={toNumber(value)}
                currency={options.currency}
                showZeroAsDash={options.zero === "dash"}
                weight={options.emphasis === "total" ? "bold" : undefined}
                align={align}
                className={surface === "cardFooter" ? "text-lg font-semibold" : undefined}
            />
        ),
    })

    registerValueKind("flow", {
        format: (v, o) => formatFlow(v, o.direction, o.currency),
        sortValue: (v, o) => {
            const n = toNumber(v)
            if (n === null) return null
            return o.direction === "outflow" ? -Math.abs(n) : Math.abs(n)
        },
        align: "end",
        render: ({ value, options, align }) => {
            const n = toNumber(value)
            if (n === null) return <DataCell.Empty align={align} />
            return <DataCell.CurrencyFlow value={n} direction={options.direction} currency={options.currency} showIcon={options.showIcon} align={align} />
        },
    })

    registerValueKind("date", {
        format: (v, o) => formatDate(v, o.time),
        sortValue: (v) => v ?? null,
        render: ({ value, options, align }) => {
            const cell = <DataCell.Date value={value ?? null} showTime={options.time} align={align} />
            const relative = options.relative ? formatRelativeDay(value) : null
            if (!relative) return cell
            // Two lines: the row grows, which is why this is an option for activity lists and not the default.
            return (
                <div className="flex min-w-0 flex-col gap-0.5">
                    {cell}
                    <DataCell.Secondary size="2xs" weight="normal" align={align}>{relative}</DataCell.Secondary>
                </div>
            )
        },
    })

    registerValueKind("dueDate", {
        format: (v) => formatDate(v.date),
        sortValue: (v) => v.date ?? null,
        render: ({ value, align }) => {
            const cell = <DataCell.Date value={value.date ?? null} align={align} />
            const hint = dueHint(value.date, value.open)
            if (!hint) return cell
            // The words carry the state, colour only reinforces it (AX-7). Two lines: the row grows.
            return (
                <div className="flex min-w-0 flex-col gap-0.5">
                    {cell}
                    <DataCell.Secondary size="2xs" weight="normal" align={align} className={DUE_TONE[hint.tone]}>{hint.text}</DataCell.Secondary>
                </div>
            )
        },
    })

    registerValueKind("dateRange", {
        format: (v) => formatDateRange(v),
        sortValue: (v) => v?.from ?? null,
        render: ({ value, align }) => (value ? <DataCell.Text align={align}><span title={formatDateRange(value)}>{formatDateRangeCompact(value)}</span></DataCell.Text> : <DataCell.Empty align={align} />),
    })

    registerValueKind("status", {
        format: (v) => formatStatus(v),
        sortValue: (v) => v?.status ?? null,
        align: "center",
        render: ({ value, options, align }) =>
            value ? (
                <div className={cn("flex w-full", ALIGN_FLEX[align])}>
                    <StatusBadge
                        status={value.status}
                        label={value.label}
                        intent={value.intent}
                        variant={options.emphasis === "exception" && !isLoudStatus(value) ? "quiet" : undefined}
                        size="sm"
                    />
                </div>
            ) : (
                <DataCell.Empty align={align} />
            ),
    })

    registerValueKind("hubStatus", {
        // The caption (StatusValue) still feeds text, sort and export (Gate C: hub always labelled).
        // Table and card both render the processing rings only; the state chip is not drawn on screen,
        // and the label stays as `sr-only` for screen readers (AX-7: state not only by color).
        format: (v, o) => (v ? formatStatus(o.caption) : EMPTY),
        sortValue: (v, o) => (v ? formatStatus(o.caption) : null),
        align: "start",
        render: ({ value, options, align, surface }) =>
            value ? (
                <div className={cn("flex w-full items-center gap-2", ALIGN_FLEX[align])}>
                    <span className="sr-only">{options.caption.label ?? options.caption.status}</span>
                    <DomainHubStatus label={options.entity} data={value} next={surface === "table" ? options.next : undefined} />
                </div>
            ) : (
                <DataCell.Empty align={align} />
            ),
    })

    registerValueKind("contact", {
        format: (v) => (v ? v.name : EMPTY),
        shrink: true,
        sortValue: (v) => v?.name ?? null,
        render: ({ value, options, align }) => {
            if (!value) return <DataCell.Empty align={align} />
            const avatar = options.avatar !== false
            // Without an id there is nothing to open: plain text, not a link that does nothing.
            if (value.id) return <DataCell.ContactLink contactId={value.id} align={align} avatar={avatar}>{value.name}</DataCell.ContactLink>
            return avatar
                ? <div className="flex min-w-0 items-center gap-1.5"><Avatar seed={value.name} /><DataCell.Text align={align}>{value.name}</DataCell.Text></div>
                : <DataCell.Text align={align}>{value.name}</DataCell.Text>
        },
    })

    registerValueKind("stack", {
        format: (v) => (v ? [v.primary, v.secondary, v.meta].filter(Boolean).join(" · ") : EMPTY),
        sortValue: (v) => v?.primary ?? null,
        shrink: true,
        render: ({ value, options, align }) => {
            // A lone dash is centred in the column, like the chips and badges of its neighbours.
            if (!value || isMissing(value.primary)) return <DataCell.Empty align="center" />
            const detail = [value.secondary, value.meta].filter(Boolean).join(" · ")
            const lines = (
                <div className="flex min-w-0 flex-col gap-0.5">
                    <DataCell.Text weight="semibold" align={align}><span className="min-w-0 truncate" title={value.primary}>{value.primary}</span></DataCell.Text>
                    {detail ? <DataCell.Secondary size="2xs" weight="normal" align={align}><span className="min-w-0 truncate" title={detail}>{detail}</span></DataCell.Secondary> : null}
                </div>
            )
            return options.leading === "avatar"
                ? <div className="flex min-w-0 items-center gap-2"><Avatar seed={value.avatarKey ?? value.primary} />{lines}</div>
                : lines
        },
        // The row's primary cell sits inside a link: spans only, two lines, each one truncating.
        inline: ({ value, options }) => {
            if (!value || isMissing(value.primary)) return <DataCell.Empty inline />
            const detail = [value.secondary, value.meta].filter(Boolean).join(" · ")
            const lines = (
                <span className="flex min-w-0 max-w-full flex-col items-start gap-0.5 text-left">
                    <DataCell.Text inline weight="semibold" align="start" className="min-w-0 max-w-full"><span className="min-w-0 truncate" title={value.primary}>{value.primary}</span></DataCell.Text>
                    {detail ? <DataCell.Secondary inline size="2xs" weight="normal" align="start" className="min-w-0 max-w-full"><span className="min-w-0 truncate" title={detail}>{detail}</span></DataCell.Secondary> : null}
                </span>
            )
            return options.leading === "avatar"
                ? <span className="flex min-w-0 max-w-full items-center gap-2"><Avatar seed={value.avatarKey ?? value.primary} />{lines}</span>
                : lines
        },
    })

    registerValueKind("tags", {
        format: (v, o) => formatTags(v, o.domain),
        // DataCell.Category needs a domain (it renders "-" without one): free tags use neutral chips.
        render: ({ value, options, align, surface }) => {
            if (options.domain) return <DataCell.Category value={value ? [...value] : null} domain={options.domain} align={align} />
            if (!value || value.length === 0) return <DataCell.Empty align={surface === "table" ? "center" : align} />
            // One line: the first two chips plus "+N" keep row height stable (full list in the title attribute).
            const shown = value.slice(0, 2)
            return (
                <div className={cn("flex w-full flex-nowrap items-center gap-1 overflow-hidden", ALIGN_FLEX[align])} title={value.join(", ")}>
                    {/* Table cells centre each chip in its share of the row; on cards chips keep their width and follow the alignment. */}
                    {shown.map((tag) => <DataCell.Chip key={tag} size="sm" className={surface === "table" ? undefined : cn("w-auto", ALIGN_FLEX[align])}>{tag}</DataCell.Chip>)}
                    {value.length > shown.length && <span className="text-xs text-muted-foreground">+{value.length - shown.length}</span>}
                </div>
            )
        },
    })

    registerValueKind("progress", {
        format: (v, o) => formatProgress(v, o.format),
        sortValue: (v) => (v && v.total > 0 ? v.done / v.total : null),
        // DataCell.Progress is visual only: the wrapper exposes the progressbar semantics (AX-7).
        render: ({ value, options, label }) => {
            if (!value) return <DataCell.Empty align="start" />
            const tone = progressTone(value, options.thresholds)
            // Not colour alone (AX-7): the alert is also in the accessible value text.
            const alert = tone === "destructive" ? " (límite superado)" : tone === "warning" ? " (cerca del límite)" : ""
            return (
                <div
                    role="progressbar"
                    aria-label={label}
                    aria-valuemin={0}
                    aria-valuemax={value.total > 0 ? value.total : 1}
                    aria-valuenow={value.done}
                    aria-valuetext={`${formatProgress(value, options.format)}${alert}`}
                    className="w-full"
                >
                    <DataCell.Progress value={value.done} max={value.total > 0 ? value.total : 1} label={formatProgress(value, options.format)} tone={tone} />
                </div>
            )
        },
    })
}

// Registered when the module is evaluated (barrel side-effect import), mirroring the feature
// kinds (`<kind>.kind.tsx`): calling a "use client" export from the server graph is not allowed.
registerCoreValueKinds()
