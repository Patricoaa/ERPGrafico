"use client"

import type React from "react";
import { useState } from "react"
import { BaseModal } from "./BaseModal"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { AlertTriangle, AlertCircle, Info, type LucideIcon, CheckCircle2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { DangerButton, SubmitButton } from "./ActionButtons"

export type ActionVariant = "default" | "destructive" | "warning" | "info" | "success"

interface ActionConfirmModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    onConfirm: (reason?: string) => Promise<void> | void
    title: string
    description: React.ReactNode
    confirmText?: string
    cancelText?: string
    variant?: ActionVariant
    icon?: LucideIcon
    /** Muestra un textarea de motivo; confirmar queda bloqueado hasta escribirlo. */
    requireReason?: boolean
    reasonLabel?: string
    reasonPlaceholder?: string
    /** Deshabilita el botón de confirmación (p. ej. mientras un campo obligatorio esté vacío). */
    disabled?: boolean
}

export function ActionConfirmModal({
    open,
    onOpenChange,
    onConfirm,
    title,
    description,
    confirmText = "Confirmar",
    cancelText = "Cancelar",
    variant = "default",
    icon: CustomIcon,
    requireReason = false,
    reasonLabel = "Motivo",
    reasonPlaceholder = "Indique el motivo de esta operación…",
    disabled = false
}: ActionConfirmModalProps) {
    const [isLoading, setIsLoading] = useState(false)
    const [reason, setReason] = useState("")

    // Reset del motivo en cada apertura (patrón "adjust state during render")
    const [prevOpen, setPrevOpen] = useState(open)
    if (open !== prevOpen) {
        setPrevOpen(open)
        if (open) setReason("")
    }

    const reasonMissing = requireReason && reason.trim().length === 0

    // Destructive confirms use DangerButton; the rest are affirmative submits.
    // (ADR-0088: ActionSlideButton removed; success/warning map via className.)
    const ConfirmButton = variant === "destructive" ? DangerButton : SubmitButton

    const handleConfirm = async () => {
        if (reasonMissing) return
        setIsLoading(true)
        try {
            await onConfirm(requireReason ? reason.trim() : undefined)
            onOpenChange(false)
        } catch (error) {
            console.error("Action confirmation failed:", error)
        } finally {
            setIsLoading(false)
        }
    }

    // Determine styles and icons based on variant
    const getVariantConfig = () => {
        switch (variant) {
            case "destructive":
                return {
                    icon: CustomIcon || AlertCircle,
                    iconClassName: "text-destructive bg-destructive/10",
                    buttonVariant: "destructive" as const,
                    titleClassName: "text-destructive"
                }
            case "warning":
                return {
                    icon: CustomIcon || AlertTriangle,
                    iconClassName: "text-warning-text bg-warning/10",
                    buttonVariant: "default" as const,
                    titleClassName: "text-warning-text"
                }
            case "info":
                return {
                    icon: CustomIcon || Info,
                    iconClassName: "text-info bg-info/10",
                    buttonVariant: "default" as const,
                    titleClassName: "text-info"
                }
            case "success":
                return {
                    icon: CustomIcon || CheckCircle2,
                    iconClassName: "text-success-text bg-success/10",
                    buttonVariant: "default" as const,
                    titleClassName: "text-success-text"
                }
            default:
                return {
                    icon: CustomIcon || AlertCircle,
                    iconClassName: "text-primary bg-primary/10",
                    buttonVariant: "default" as const,
                    titleClassName: "text-foreground"
                }
        }
    }

    const config = getVariantConfig()
    const Icon = config.icon

    return (
        <BaseModal
            asDialog
            open={open}
            onOpenChange={onOpenChange}
            size="xs"
            title={
                <div className="flex items-center gap-4 py-1">
                    <div className={cn("p-2 rounded-full", config.iconClassName)}>
                        <Icon className="h-5 w-5" />
                    </div>
                    <span className={cn("text-lg font-bold", config.titleClassName)}>
                        {title}
                    </span>
                </div>
            }
            footer={
                <div className="flex gap-2 w-full justify-end">
                    <Button
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        disabled={isLoading || disabled}
                        className="flex-1 sm:flex-none"
                    >
                        {cancelText}
                    </Button>
                    <ConfirmButton
                        onClick={handleConfirm}
                        disabled={disabled || reasonMissing}
                        loading={isLoading}
                        className={cn(
                            "flex-1 sm:flex-none min-w-[100px]",
                            variant === "warning" && "bg-warning hover:bg-warning/90 text-warning-foreground border-none",
                            variant === "success" && "bg-success hover:bg-success/90 text-success-foreground border-none"
                        )}
                    >
                        {isLoading ? "Procesando..." : confirmText}
                    </ConfirmButton>
                </div>
            }
        >
            <div className="px-1 py-4 text-muted-foreground text-sm leading-relaxed">
                {typeof description === "string" ? (
                    <p>{description}</p>
                ) : (
                    description
                )}
                {requireReason && (
                    <div className="mt-4 flex flex-col gap-1.5">
                        <label className="text-xs font-medium text-foreground">
                            {reasonLabel} <span className="text-destructive">*</span>
                        </label>
                        <Textarea
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder={reasonPlaceholder}
                            rows={3}
                            disabled={isLoading}
                        />
                    </div>
                )}
            </div>
        </BaseModal>
    )
}
