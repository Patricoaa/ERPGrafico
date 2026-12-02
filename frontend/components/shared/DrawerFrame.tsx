"use client"

import type { ReactNode } from "react"
import { getErrorMessage } from "@/lib/errors"
import { Banner } from "./Banner"
import { Drawer, type DrawerProps } from "./Drawer"
import { SkeletonShell } from "./SkeletonShell"

export interface DrawerFrameProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    side: "left" | "right" | "bottom"
    defaultSize: string
    boundary?: DrawerProps["boundary"]
    showOverlay?: boolean
    /** Surface tint only (`view` = muted); goes away with `Drawer.mode` in phase 8. */
    mode?: DrawerProps["mode"]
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
    /** Custom skeleton blocks; default is the bare shell. */
    loadingContent?: ReactNode
    /** Above the body, below the header (e.g. the lock banner). */
    banner?: ReactNode
    children: ReactNode
}

/**
 * Presentational frame shared by `EntityDrawer` and `DocumentDrawerShell` (ADR-0170): the `Drawer`
 * with the header zones, the loading skeleton and the inline load error. It knows nothing of
 * modes, permissions or the registry: callers resolve those and pass the result.
 */
export function DrawerFrame({
    open, onOpenChange, side, defaultSize, boundary, showOverlay, mode, icon, title, subtitle, headerActions, footer,
    isLoading, error, loadingLabel, errorLabel, loadingContent, banner, children,
}: DrawerFrameProps) {
    let content: ReactNode
    if (isLoading) {
        content = <SkeletonShell isLoading ariaLabel={loadingLabel} className="flex-1 space-y-4 p-6">{loadingContent}</SkeletonShell>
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
            mode={mode}
            defaultSize={defaultSize}
            fillContent
            contentClassName="p-0"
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
