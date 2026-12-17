"use client"

import { useRef, useState, type ComponentProps, type ReactNode } from "react"
import { Cloud, FileText, Link2, Paperclip, X } from "lucide-react"
import type { AttachmentValue } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useNextcloudStatus } from "@/hooks/useNextcloud"
import { cn, formatBytes } from "@/lib/utils"
import { NextcloudFilePickerModal, type NextcloudFileReference } from "./NextcloudFilePickerModal"

interface AttachmentSourceSelectorProps {
    value: readonly AttachmentValue[]
    onChange: (value: AttachmentValue[]) => void
    /** Names the native input and the list of picked files. */
    label: string
    accept?: string
    maxFiles?: number
    maxSizeMb?: number
    /** Why a picked file was left out; `null` clears it. */
    onRejection: (message: string | null) => void
    /** Other sources offered next to the button (p. ej. a document of the ERP). */
    extraActions?: ReactNode
}

function describe(item: AttachmentValue): { name: string; size: number | null; icon: typeof FileText; key: string } {
    if (item.kind === "upload") {
        const { name, size, lastModified } = item.file
        return { name, size, icon: FileText, key: `${name}-${size}-${lastModified}` }
    }
    if (item.kind === "nextcloud") return { name: item.name, size: item.size ?? null, icon: Cloud, key: `nc-${item.fileId}` }
    return { name: item.display ?? `${item.label} #${item.id}`, size: null, icon: Link2, key: `${item.label}-${item.id}` }
}

/**
 * Picks files to attach: the button opens the native file dialog, or a menu that also offers
 * Nextcloud when the integration is on. Same gesture as the comment composer (ADR-0111).
 */
export function AttachmentSourceSelector({
    value, onChange, label, accept, maxFiles, maxSizeMb = 10, onRejection, extraActions,
}: AttachmentSourceSelectorProps) {
    const fileInputRef = useRef<HTMLInputElement | null>(null)
    const [nextcloudOpen, setNextcloudOpen] = useState(false)
    const { enabled: nextcloudEnabled } = useNextcloudStatus()
    const full = maxFiles !== undefined && value.length >= maxFiles
    const limit = maxFiles === undefined ? "" : `máx. ${maxFiles}, `
    const title = `Adjuntar archivos (${limit}${maxSizeMb} MB c/u)`

    const pickFiles = (picked: File[]) => {
        const accepted = picked.filter(file => file.size <= maxSizeMb * 1024 * 1024)
        const kept = maxFiles === undefined ? accepted : accepted.slice(0, Math.max(maxFiles - value.length, 0))
        const problems: string[] = []
        if (accepted.length < picked.length) problems.push(`Se omitieron archivos de más de ${maxSizeMb} MB`)
        if (kept.length < accepted.length) problems.push(`Máximo ${maxFiles} adjuntos`)
        onRejection(problems.length > 0 ? problems.join(". ") : null)
        if (kept.length > 0) onChange([...value, ...kept.map(file => ({ kind: "upload" as const, file }))])
    }

    const pickNextcloud = (file: NextcloudFileReference) => {
        if (value.some(item => item.kind === "nextcloud" && item.fileId === file.fileId)) {
            onRejection(`${file.name} ya está adjunto`)
            return
        }
        onRejection(null)
        onChange([...value, { kind: "nextcloud", fileId: file.fileId, path: file.path, name: file.name, size: file.size }])
    }

    return (
        <div className="flex w-full flex-col gap-1">
            {value.length > 0 && (
                <ul aria-label={`${label}: adjuntos`} className="flex flex-col gap-1">
                    {value.map(item => {
                        const { name, size, icon: Icon, key } = describe(item)
                        return (
                            <li key={key} className="flex min-w-0 items-center gap-1.5 rounded-sm border border-border/60 bg-muted/30 py-0.5 pl-1.5 pr-0.5">
                                <Icon aria-hidden className="size-3 shrink-0 text-muted-foreground" />
                                <span className="min-w-0 flex-1 truncate text-2xs text-foreground" title={name}>{name}</span>
                                {size !== null && (
                                    <span className="shrink-0 text-3xs tabular-nums text-muted-foreground/70">{formatBytes(size, 1)}</span>
                                )}
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => onChange(value.filter(other => other !== item))}
                                    aria-label={`Quitar ${name}`}
                                    className="!h-5 !min-h-0 !w-5 shrink-0 text-muted-foreground/60 hover:text-destructive"
                                >
                                    <X className="size-3" />
                                </Button>
                            </li>
                        )
                    })}
                </ul>
            )}
            <div className="flex flex-wrap justify-end gap-1">
                {extraActions}
                <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    hidden
                    accept={accept}
                    aria-label={`${label}: archivos`}
                    onChange={event => {
                        pickFiles(Array.from(event.target.files ?? []))
                        event.target.value = ""
                    }}
                />
                {nextcloudEnabled ? (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <AttachTrigger disabled={full} title={title} />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" onCloseAutoFocus={event => event.preventDefault()}>
                            <DropdownMenuItem onSelect={() => fileInputRef.current?.click()}>
                                <Paperclip className="size-3.5" /> Desde este equipo
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => requestAnimationFrame(() => setNextcloudOpen(true))}>
                                <Cloud className="size-3.5" /> Desde Nextcloud
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                ) : (
                    <AttachTrigger disabled={full} title={title} onClick={() => fileInputRef.current?.click()} />
                )}
            </div>
            {nextcloudOpen && <NextcloudFilePickerModal open onOpenChange={setNextcloudOpen} onPick={pickNextcloud} />}
        </div>
    )
}

function AttachTrigger({ disabled, ...props }: { disabled: boolean } & ComponentProps<typeof Button>) {
    return (
        <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            {...props}
            className={cn("!w-auto gap-1 text-2xs text-muted-foreground hover:text-primary")}
        >
            <Paperclip aria-hidden className="size-3" /> Adjuntar
        </Button>
    )
}
