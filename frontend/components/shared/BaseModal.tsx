"use client"

import React from "react"
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import { type VariantProps } from "class-variance-authority"
import { type dialogContentVariants } from "@/components/ui/dialog"
import type * as DialogPrimitive from "@radix-ui/react-dialog"

import { PanelHeader, type PanelBaseProps } from "./PanelHeader"
import { Drawer } from "./Drawer"
import { EmbeddedSurfaceProvider } from "./EmbeddedSurfaceContext"
import { usePersistentPanel } from "./PersistentPanelContext"

export type BaseModalVariant = "default" | "transaction" | "wizard" | "form-tabs" | "raw"

export interface BaseModalProps extends
    Omit<React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>, "title">,
    VariantProps<typeof dialogContentVariants>,
    PanelBaseProps {
    /** Description text shown under the title (wrapped in DialogDescription for ARIA) */
    description?: React.ReactNode
    hideScrollArea?: boolean
    allowOverflow?: boolean
    variant?: BaseModalVariant
    showCloseButton?: boolean
    /** Extra classes for the header close button (e.g. a larger tap target on touch surfaces). */
    closeButtonClassName?: string
    /** Force rendering as a dialog even inside a workspace persistent panel. */
    asDialog?: boolean
}

export function BaseModal({
    open,
    onOpenChange,
    icon,
    title,
    description,
    children,
    footer,
    headerActions,
    size = "md",
    className,
    contentClassName,
    headerClassName,
    footerClassName,
    titleClassName,
    centered,
    hideScrollArea = false,
    allowOverflow = false,
    variant = "default",
    showCloseButton = true,
    closeButtonClassName,
    asDialog = false,
    ...props
}: BaseModalProps) {
    // Dentro de una pestaña del espacio de trabajo (ADR-0101 §10) el modal es un panel a tamaño completo.
    // Salvo que asDialog=true indique expresamente forzar modal flotante (p. ej. confirmaciones/alertas).
    const persistent = usePersistentPanel()
    const isTransaction = variant === "transaction"
    const isWizard = variant === "wizard"
    const isFormTabs = variant === "form-tabs"
    const isRaw = variant === "raw"

    const headerStyles = cn(
        "px-6 py-3 flex-shrink-0",
        isTransaction && "bg-primary text-primary-foreground",
        isWizard && "pb-2",
        isFormTabs && "bg-background/50 backdrop-blur-sm",
        headerClassName
    )

    const titleStyles = cn(
        "text-lg font-bold min-w-0 truncate",
        isTransaction && "tracking-tight text-primary-foreground"
    )

    const descriptionStyles = cn(
        "text-xs font-medium text-muted-foreground truncate",
        isTransaction && "text-primary-foreground/80"
    )

    const footerStyles = cn(
        "px-6 py-3 flex-shrink-0",
        footerClassName
    )

    const iconElement: React.ReactNode = icon
        ? (typeof icon === "function" || (typeof icon === "object" && "render" in icon))
            ? React.createElement(icon as React.ComponentType<{ className?: string }>, {
                className: cn("h-5 w-5 flex-shrink-0", isTransaction ? "text-primary-foreground" : "text-muted-foreground/80")
            })
            : icon
        : null

    if (persistent && !asDialog) {
        const fill = hideScrollArea || isRaw
        return (
            <Drawer
                open={!!open}
                onOpenChange={onOpenChange ?? (() => {})}
                side="right"
                title={title}
                subtitle={description}
                icon={icon}
                headerActions={headerActions}
                footer={footer}
                fillContent={fill}
                contentClassName={fill ? contentClassName : cn("p-5", contentClassName)}
                titleClassName={titleClassName}
            >
                {children}
            </Drawer>
        )
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                size={size}
                showCloseButton={false}
                className={cn(
                    "p-0 flex flex-col",
                    size === "workspace" ? "max-h-[calc(100dvh-1rem)]" : "max-h-[95vh]",
                    allowOverflow ? "overflow-visible" : "overflow-hidden",
                    isTransaction && "border-none shadow-overlay",
                    // ADR-0218: los asistentes comparten la superficie de los paneles (riel y cuerpo ya son card).
                    isWizard && "bg-card",
                    className
                )}
                {...props}
            >
                {!title && (
                    <DialogTitle className="sr-only">
                        Modal Window
                    </DialogTitle>
                )}
                {(title || description || headerActions || icon) && (
                    <DialogHeader className={headerStyles}>
                        <PanelHeader
                            icon={iconElement}
                            title={
                                <DialogTitle className={titleStyles}>
                                    {title}
                                </DialogTitle>
                            }
                            titleClassName={titleClassName ?? ""}
                            centered={centered}
                            subtitle={description ? (
                                <DialogDescription
                                    asChild={React.isValidElement(description) && description.type !== React.Fragment}
                                    className={descriptionStyles}
                                >
                                    {description}
                                </DialogDescription>
                            ) : undefined}
                            headerActions={headerActions}
                            onClose={showCloseButton ? () => onOpenChange(false) : undefined}
                            closeButtonClassName={isTransaction ? cn("text-primary-foreground hover:text-primary-foreground", closeButtonClassName) : closeButtonClassName}
                        />
                    </DialogHeader>
                )}

                {/* Content Area */}
                <EmbeddedSurfaceProvider>
                {hideScrollArea || isRaw ? (
                    <div className={cn(
                        "flex-1 flex flex-col min-h-0",
                        allowOverflow ? "overflow-visible" : "overflow-hidden",
                        contentClassName
                    )}>
                        {children}
                    </div>
                ) : (
                    <ScrollArea className={cn("flex-1 p-5", contentClassName)}>
                        {children}
                    </ScrollArea>
                )}
                </EmbeddedSurfaceProvider>

                {/* Footer Area */}
                {footer && (
                    <DialogFooter className={footerStyles}>
                        {footer}
                    </DialogFooter>
                )}
            </DialogContent>
        </Dialog>
    )
}

