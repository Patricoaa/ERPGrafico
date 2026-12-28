"use client"

import type * as React from "react"
import { type LucideIcon } from "lucide-react"
import { SEG_TEXT, TAB_TOOLBAR_TRIGGER } from './search-styles'
import { cn } from "@/lib/utils"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"

/**
 * Positional CMYK accent cycle for navigation surfaces (TabBar underline +
 * module rail). Each element gets its process ink by position: 1º Cyan, 2º
 * Magenta, 3º Yellow, 4º Black (Key), cycling every 4. Authorized as a
 * Layer-1 consumer by ADR-0076 — restricted to navigation decoration.
 *
 * ADR-0243: the ink colours only the bar (`bar`). The label always uses
 * `foreground`, so an active tab never depends on its position for contrast
 * (yellow measured 1.36:1 as text). The `*Text` keys stay so callers keep
 * working, but they no longer carry a colour.
 */
const FOREGROUND_TEXT = {
    text: "text-foreground",
    activeText: "data-[state=active]:text-foreground",
    openText: "data-[state=open]:text-foreground",
    hoverText: "hover:text-foreground",
} as const

export const CMYK_ACCENT = [
    { ...FOREGROUND_TEXT, bar: "bg-cyan" },
    { ...FOREGROUND_TEXT, bar: "bg-magenta" },
    { ...FOREGROUND_TEXT, bar: "bg-yellow" },
    // K plate renders with `foreground` (like ribbon-cmyk) so it stays visible in dark mode (ADR-0157).
    { ...FOREGROUND_TEXT, bar: "bg-foreground" },
] as const

export interface TabItem {
    value: string
    label: string
    icon?: LucideIcon
    badge?: string | number
    hasErrors?: boolean
    hidden?: boolean
    disabled?: boolean
}

export interface TabBarProps {
    items: TabItem[]
    value: string
    onValueChange: (value: string) => void
    orientation?: "vertical" | "horizontal"
    variant?: "toolbar" | "folder" | "underline"
    className?: string
    listClassName?: string
    contentClassName?: string
    header?: React.ReactNode
    footer?: React.ReactNode
    headerClassName?: string
    containerClassName?: string
    dense?: boolean
    /** Underline variant only: make each trigger fill equal width (flex-1) */
    stretchTabs?: boolean
    children: React.ReactNode
}

export function TabBar({
    items,
    value,
    onValueChange,
    orientation = "horizontal",
    variant = "toolbar",
    className,
    listClassName,
    contentClassName,
    header,
    footer,
    headerClassName,
    containerClassName,
    dense,
    stretchTabs,
    children
}: TabBarProps) {
    const visible = items.filter((i) => !i.hidden)

    const isVertical = orientation === "vertical"
    const isToolbar = variant === "toolbar" && !isVertical
    const isUnderline = variant === "underline" && !isVertical
    const triggerStyles = isToolbar
        ? cn(
            TAB_TOOLBAR_TRIGGER,
            "group relative transition-all duration-200",
            "data-[state=active]:bg-transparent data-[state=active]:shadow-none rounded-sm",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
            "disabled:opacity-40 disabled:pointer-events-none",
            "inline-flex items-center justify-center whitespace-nowrap"
        )
        : isUnderline
            ? cn(
                "group relative transition-all duration-200 bg-transparent rounded-none",
                stretchTabs ? "flex-1" : "w-auto",
                dense ? "h-7" : "h-9",
                "data-[state=active]:bg-transparent data-[state=active]:shadow-none",
                "focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center gap-2"
            )
            : cn(
                "group relative w-auto h-auto transition-all duration-200",
                isVertical ? "rounded-l-lg rounded-r-none" : "rounded-t-lg rounded-b-none",
                isVertical ? "border-y border-l border-r-0" : "border-x border-t border-b-0",
                "hover:bg-muted hover:text-foreground",
                "data-[state=active]:bg-card data-[state=active]:text-primary",
                "data-[state=active]:border-transparent",
                "data-[state=active]:shadow-[-4px_4px_12px_-4px_oklch(0.12_0.02_240_/_0.10)] z-20",
                "data-[state=inactive]:bg-primary-foreground/70 data-[state=inactive]:border-border/40 data-[state=inactive]:text-muted-foreground",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                "disabled:opacity-20 disabled:pointer-events-none",
                isVertical
                    ? "px-2 overflow-hidden data-[state=active]:min-h-24 data-[state=active]:py-4 data-[state=inactive]:min-h-0 data-[state=inactive]:py-2.5 hover:!min-h-24 hover:!py-4"
                    : "min-w-24 px-6 py-2"
            )

    const renderTabsList = () => {
        const list = (
            <TabsList
                className={cn(
                    "bg-transparent rounded-none p-0 z-20",
                    isVertical
                        ? "h-auto w-auto flex-col items-start justify-start gap-3 col-start-1 overflow-visible max-h-full"
                        : isToolbar
                            ? "h-auto p-0 gap-0 bg-transparent items-center"
                            : isUnderline
                                ? cn("h-full flex-row items-end gap-0 px-0 pb-0", stretchTabs ? "w-full justify-stretch" : "w-auto justify-start")
                                : "h-auto w-auto flex-row items-end justify-center gap-1 px-1 pb-0",
                    listClassName
                )}
                style={isVertical ? {
                    paddingTop: header ? "5.4rem" : "0.75rem",
                    paddingBottom: footer ? "5rem" : "0.75rem",
                    marginLeft: "-2.64rem",
                } : undefined}
            >
                {visible.map((item, index) => {
                    const Icon = item.icon
                    const isActive = value === item.value
                    const accent = (isUnderline || isToolbar) ? CMYK_ACCENT[index % CMYK_ACCENT.length] : null
                    return (
                        <TabsTrigger
                            key={item.value}
                            value={item.value}
                            disabled={item.disabled}
                            className={cn(
                                triggerStyles,
                                accent && cn(
                                    isActive ? accent.activeText : cn(isUnderline ? "text-foreground/60" : "text-muted-foreground", accent.hoverText),
                                    isUnderline && (isActive ? "font-bold" : "font-medium hover:font-bold")
                                )
                            )}
                        >
                            <span
                                className={cn(
                                    "flex items-center justify-center gap-1.5 px-1 py-1",
                                    isVertical && "[writing-mode:vertical-rl] rotate-180"
                                )}
                            >
                                {Icon && (
                                    <Icon className={cn(dense ? "h-3 w-3" : "h-3.5 w-3.5", "shrink-0", isVertical && "rotate-90")} />
                                )}
                                <span
                                    className={cn(
                                        SEG_TEXT + " leading-tight",
                                        "whitespace-nowrap text-center",
                                        isVertical && "group-data-[state=inactive]:hidden group-hover:!block"
                                    )}
                                >
                                    {item.label}
                                </span>
                                {item.badge !== undefined && (
                                    <span className={cn(
                                        "shrink-0 flex px-1 items-center justify-center rounded border border-border bg-muted/50 text-muted-foreground font-bold tabular-nums leading-none h-4 min-w-[1rem] text-xs",
                                        isVertical && "rotate-90",
                                        // Active: solid pair, readable on any surface (the tab itself has no fill).
                                        "group-data-[state=active]:bg-primary group-data-[state=active]:text-primary-foreground group-data-[state=active]:border-primary",
                                        isToolbar && "group-data-[state=active]:bg-muted/50 group-data-[state=active]:text-muted-foreground group-data-[state=active]:border-border",
                                        isVertical && "group-data-[state=inactive]:hidden group-hover:!flex"
                                    )}>
                                        {item.badge}
                                    </span>
                                )}
                                {item.hasErrors && (
                                    <span
                                        aria-label="Errores en pestaña"
                                        className={cn(
                                            "shrink-0 flex h-4 w-4 items-center justify-center rounded-full text-4xs font-bold",
                                            isVertical && "rotate-90",
                                            "bg-destructive text-destructive-foreground shadow",
                                            "ring-2 ring-primary"
                                        )}
                                    >
                                        !
                                    </span>
                                )}
                            </span>
                            {(isUnderline || isToolbar) && accent && (
                                <div className={cn(
                                    isUnderline
                                        ? "absolute bottom-[-1px] w-full h-[2px] transition-opacity duration-200"
                                        : "absolute bottom-0 left-0 w-full h-[4px] rounded-t-sm transition-opacity duration-200",
                                    accent.bar,
                                    isActive ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                                )} />
                            )}
                        </TabsTrigger>
                    )
                })}
            </TabsList>
        )

        if (isVertical) return list

        if (isToolbar) {
            return (
                <div className={cn(
                    "flex items-center justify-center shrink-0 bg-transparent p-0",
                    containerClassName
                )}>
                    {list}
                </div>
            )
        }

        if (isUnderline) {
            return (
                // The rule is the container's own border-b (in flow, never covered by the content below);
                // the active bar overlaps it with bottom-[-1px].
                <div className={cn(
                    "relative flex shrink-0 items-end w-full bg-transparent border-b border-border",
                    dense ? "h-7" : "h-10",
                    stretchTabs ? "px-0" : (dense ? "px-2" : "px-4"),
                    headerClassName,
                )}>
                    <div className={stretchTabs ? "w-full" : "w-fit"}>
                        {list}
                    </div>
                </div>
            )
        }

        return (
            <div className={cn("flex justify-center w-full", headerClassName || "bg-muted/5")}>
                <div className={cn("p-1.5 rounded-t-[1.75rem] border-x border-t border-border/40 mb-[-1px] flex items-center justify-center", containerClassName || "bg-muted/20")}>
                    {list}
                </div>
            </div>
        )
    }

    if (isVertical) {
        return (
            <Tabs
                value={value}
                onValueChange={onValueChange}
                orientation="vertical"
                className={cn(
                    "flex-1 grid overflow-visible min-h-0 h-full",
                    "grid-cols-[0.5rem_minmax(0,1fr)] grid-rows-1",
                    className
                )}
            >
                {renderTabsList()}

                <div
                    className={cn(
                        "col-start-2 flex flex-col overflow-hidden min-h-0 min-w-0 h-full",
                        contentClassName || "bg-card rounded-t-lg"
                    )}
                >
                    {header && (
                        <div className="shrink-0 border-b border-border/60">
                            {header}
                        </div>
                    )}
                    <div className="flex-1 overflow-hidden min-h-0 flex">
                        {children}
                    </div>
                    {footer && (
                        <div className="shrink-0 border-t border-border/60">
                            {footer}
                        </div>
                    )}
                </div>
            </Tabs>
        )
    }

    return (
        <Tabs
            value={value}
            onValueChange={onValueChange}
            className={cn("flex-1 flex flex-col overflow-hidden", className)}
        >
            <div className={cn("relative flex shrink-0 justify-center", isToolbar && !isVertical ? "pt-0" : isUnderline ? "pt-0" : "pt-3")}>
                {renderTabsList()}
            </div>

            <div className={cn("flex-1 overflow-hidden flex flex-col", contentClassName || "bg-card")}>
                {children}
            </div>
        </Tabs>
    )
}

export const TabBarContent = TabsContent
