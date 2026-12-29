import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export interface WorkbenchPaneProps {
    title: string
    count: number
    /** Right end of the heading: a status badge or the pane's own action. */
    action?: ReactNode
    className?: string
    children: ReactNode
}

/**
 * One side of a matching workbench (bank reconciliation, fiscal match): title, total and a body that
 * scrolls on its own. The parent grid gives it the height (ADR-0264).
 */
export function WorkbenchPane({ title, count, action, className, children }: WorkbenchPaneProps) {
    return (
        <section aria-label={title} className={cn("flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border", className)}>
            <div className="flex h-10 shrink-0 items-center gap-2 border-b pr-2 pl-3">
                <h3 className="text-xs font-bold">{title}</h3>
                <span className="font-mono text-xs tabular-nums text-muted-foreground">{count}</span>
                {action && <div className="ml-auto flex items-center">{action}</div>}
            </div>
            {children}
        </section>
    )
}

export interface WorkbenchStatProps {
    label: ReactNode
    value: ReactNode
    /** Text tone of the value (semantic token class). */
    className?: string
    /** Beside the value: how it compares with its reference. */
    hint?: ReactNode
}

/** A total in the footer of a matching workbench. */
export function WorkbenchStat({ label, value, className, hint }: WorkbenchStatProps) {
    return (
        <div className="flex flex-col">
            <span className="text-3xs text-muted-foreground">{label}</span>
            <span className="flex items-baseline gap-1.5">
                <span className={cn("font-mono text-sm font-bold tabular-nums", className)}>{value}</span>
                {hint}
            </span>
        </div>
    )
}
