"use client"

import type { ReactNode } from "react"
import { getErrorMessage } from "@/lib/errors"
import { cn } from "@/lib/utils"
import { Banner } from "./Banner"
import { Drawer, type DrawerProps } from "./Drawer"
import { RouteLoading } from "./RouteLoading"
import { SkeletonShell } from "./SkeletonShell"

export interface DrawerFrameProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    side: "left" | "right" | "bottom"
    defaultSize: string
    boundary?: DrawerProps["boundary"]
    showOverlay?: boolean
    icon?: DrawerProps["icon"]
    title: DrawerProps["title"]
    subtitle?: DrawerProps["subtitle"]
    headerActions?: ReactNode
    footer?: ReactNode
    isLoading?: boolean
    error?: unknown
    /** Accessible label of the loading state, e.g. «Cargando documento». */
    loadingLabel: string
    /** Start of the error sentence, e.g. «No se pudo cargar el documento». */
    errorLabel: string
    /** Skeleton with the shape of the body; without it the wait is neutral (ADR-0247). */
    loadingContent?: ReactNode
    /** Above the body, below the header (e.g. the lock banner). */
    banner?: ReactNode
    /** Extra classes for the content surface (e.g. a tint); `p-0` is always applied. */
    contentClassName?: string
    children: ReactNode
}

/**
 * Presentational frame shared by `EntityDrawer` and `DocumentDrawerShell` (ADR-0170): the `Drawer`
 * with the header zones, the loading skeleton and the inline load error. It knows nothing of
 * modes, permissions or the registry: callers resolve those and pass the result.
 */
export function DrawerFrame({
    open, onOpenChange, side, defaultSize, boundary, showOverlay, icon, title, subtitle, headerActions, footer,
    isLoading, error, loadingLabel, errorLabel, loadingContent, banner, contentClassName, children,
}: DrawerFrameProps) {
    let content: ReactNode
    if (isLoading) {
        content = loadingContent
            ? <SkeletonShell isLoading ariaLabel={loadingLabel} className="flex-1 space-y-4 p-6">{loadingContent}</SkeletonShell>
            : <RouteLoading label={loadingLabel} />
    } else if (error) {
        content = <Banner tone="destructive" className="m-6">{errorLabel}: {getErrorMessage(error)}</Banner>
    } else {
        content = (
            <div className="flex min-h-0 flex-1 flex-col">
                {banner}
                {children}
            </div>
        )
    }
    return (
        <Drawer
            open={open}
            onOpenChange={onOpenChange}
            side={side}
            boundary={boundary}
            showOverlay={showOverlay}
            defaultSize={defaultSize}
            fillContent
            contentClassName={cn("p-0", contentClassName)}
            icon={icon}
            title={title}
            subtitle={subtitle}
            headerActions={headerActions}
            footer={footer}
        >
            {content}
        </Drawer>
    )
}
