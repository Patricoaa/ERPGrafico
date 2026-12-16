"use client"

import { useRef, useState, type ComponentProps } from "react"
import { Cloud, FileText, Paperclip, X } from "lucide-react"
import { LabeledContainer, type AttachmentValue } from "@/components/shared"
import { NextcloudFilePickerModal, type NextcloudFileReference } from "@/components/selectors"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useNextcloudStatus } from "@/hooks/useNextcloud"
import { cn, formatBytes } from "@/lib/utils"

/** Fuentes de la evidencia de una aprobación: archivos del equipo y referencias de Nextcloud. */
type EvidenceValue = Extract<AttachmentValue, { kind: "upload" | "nextcloud" }>

interface TaskEvidenceControlProps {
    label: string
    required?: boolean
    note: string
    onNoteChange: (note: string) => void
    value: readonly AttachmentValue[]
    onChange: (value: AttachmentValue[]) => void
    placeholder?: string
    accept?: string
    maxFiles?: number
    maxSizeMb?: number
    rows?: number
    error?: string
    className?: string
}

function describe(item: EvidenceValue): { name: string; size: number | null } {
    return item.kind === "upload"
        ? { name: item.file.name, size: item.file.size }
        : { name: item.name, size: item.size ?? null }
}

function isEvidence(item: AttachmentValue): item is EvidenceValue {
    return item.kind === "upload" || item.kind === "nextcloud"
}

/**
 * Comentario + evidencia de una aprobación: una sola caja `LabeledContainer` con el texto y, debajo,
 * los adjuntos (archivo del equipo o referencia de Nextcloud). Es el mismo gesto que el composer de
 * comentarios (ADR-0111), con la estética de campo con etiqueta. Un adjunto de otra fuente se ignora.
 */
export function TaskEvidenceControl({
    label,
    required = false,
    note,
    onNoteChange,
    value,
    onChange,
    placeholder = "Notas u observaciones técnicas…",
    accept,
    maxFiles = 5,
    maxSizeMb = 10,
    rows = 2,
    error,
    className,
}: TaskEvidenceControlProps) {
    const fileInputRef = useRef<HTMLInputElement | null>(null)
    const [nextcloudOpen, setNextcloudOpen] = useState(false)
    const [rejection, setRejection] = useState<string | null>(null)
    const { enabled: nextcloudEnabled } = useNextcloudStatus()
    const items = value.filter(isEvidence)
    const full = items.length >= maxFiles

    const pickFiles = (picked: File[]) => {
        const maxBytes = maxSizeMb * 1024 * 1024
        const accepted = picked.filter(file => file.size <= maxBytes)
        const room = Math.max(maxFiles - items.length, 0)
        const kept = accepted.slice(0, room)
        const problems: string[] = []
        if (accepted.length < picked.length) problems.push(`Se omitieron archivos de más de ${maxSizeMb} MB`)
        if (kept.length < accepted.length) problems.push(`Máximo ${maxFiles} adjuntos`)
        setRejection(problems.length > 0 ? problems.join(". ") : null)
        if (kept.length > 0) onChange([...value, ...kept.map(file => ({ kind: "upload" as const, file }))])
    }

    const pickNextcloud = (file: NextcloudFileReference) => {
        if (value.some(item => item.kind === "nextcloud" && item.fileId === file.fileId)) {
            setRejection(`${file.name} ya está adjunto`)
            return
        }
        setRejection(null)
        onChange([...value, { kind: "nextcloud", fileId: file.fileId, path: file.path, name: file.name, size: file.size }])
    }

    const remove = (item: EvidenceValue) => onChange(value.filter(other => other !== item))
    const attachTitle = `Adjuntar archivos (máx. ${maxFiles}, ${maxSizeMb} MB c/u)`
    const shownError = error ?? rejection ?? undefined

    return (
        <LabeledContainer label={label} required={required} error={shownError} containerClassName={className}>
            <div className="flex w-full flex-col gap-1 py-1">
                <textarea
                    rows={rows}
                    value={note}
                    onChange={event => onNoteChange(event.target.value)}
                    placeholder={placeholder}
                    aria-label={label}
                    className="px-2 text-sm text-foreground placeholder:text-muted-foreground/60"
                />
                {items.length > 0 && (
                    <ul aria-label={`${label}: adjuntos`} className="flex flex-col gap-1 px-1.5">
                        {items.map(item => {
                            const { name, size } = describe(item)
                            const Icon = item.kind === "nextcloud" ? Cloud : FileText
                            return (
                                <li
                                    key={item.kind === "upload" ? `${name}-${item.file.size}-${item.file.lastModified}` : `nc-${item.fileId}`}
                                    className="flex min-w-0 items-center gap-1.5 rounded-sm border border-border/60 bg-muted/30 py-0.5 pl-1.5 pr-0.5"
                                >
                                    <Icon aria-hidden className="size-3 shrink-0 text-muted-foreground" />
                                    <span className="min-w-0 flex-1 truncate text-2xs text-foreground" title={name}>{name}</span>
                                    {size !== null && (
                                        <span className="shrink-0 text-3xs tabular-nums text-muted-foreground/70">{formatBytes(size, 1)}</span>
                                    )}
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => remove(item)}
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
                <div className="flex justify-end px-1">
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
                                <AttachTrigger disabled={full} title={attachTitle} />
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
                        <AttachTrigger disabled={full} title={attachTitle} onClick={() => fileInputRef.current?.click()} />
                    )}
                </div>
                {nextcloudOpen && <NextcloudFilePickerModal open onOpenChange={setNextcloudOpen} onPick={pickNextcloud} />}
            </div>
        </LabeledContainer>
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
            className={cn("!w-auto gap-1 text-2xs text-muted-foreground/60 hover:text-primary")}
        >
            <Paperclip aria-hidden className="size-3" /> Adjuntar
        </Button>
    )
}
