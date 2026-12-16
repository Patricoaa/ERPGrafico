"use client"

import type React from "react"
import { Paperclip, FileText, ExternalLink, Download, Trash2, X, Loader2, type LucideIcon } from "lucide-react"
import { EmptyState } from "./EmptyState"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn, formatBytes, formatPlainDate } from "@/lib/utils"

/** Una fila de la lista: un adjunto guardado o uno elegido y aún sin guardar. */
export interface AttachmentRow {
    id: string | number
    name: string
    /** Bytes, o un texto ya formateado (la API entrega `file_size_formatted`). */
    size?: number | string | null
    /** ISO; se muestra con `formatPlainDate`. */
    uploadedAt?: string | null
    userName?: string | null
    /** Enlace directo (URL firmada). Sin él, la fila solo ofrece `onOpen`. */
    href?: string | null
    /** Icono de la fila (por defecto, un archivo). */
    icon?: LucideIcon
    /** Reemplaza al nombre (p. ej. el enlace a la ficha de una entidad). Sin descarga ni enlace de archivo. */
    nameSlot?: React.ReactNode
}

interface AttachmentListProps {
    attachments: readonly AttachmentRow[]
    /** Descarga o apertura con lógica propia (p. ej. autenticada). Con `href` se usa el enlace. */
    onOpen?: (row: AttachmentRow) => void
    /** Quita o borra la fila. Sin él la lista es de solo lectura. */
    onRemove?: (row: AttachmentRow) => void
    /** `id` de la fila con una apertura en curso. */
    openingId?: AttachmentRow["id"] | null
    /** `id` de la fila con un borrado en curso. */
    removingId?: AttachmentRow["id"] | null
    /** `grid`: tarjetas en dos columnas. `compact`: una línea por adjunto, para rails estrechos. */
    density?: "grid" | "compact"
    /** Etiqueta accesible de la lista. */
    label?: string
    /** Sin filas, no dibuja nada en lugar del estado vacío. */
    hideWhenEmpty?: boolean
    className?: string
}

function sizeLabel(size: AttachmentRow["size"]): string | null {
    if (size === null || size === undefined || size === "") return null
    return typeof size === "number" ? formatBytes(size, 1) : size
}

export function AttachmentList({
    attachments,
    onOpen,
    onRemove,
    openingId = null,
    removingId = null,
    density = "grid",
    label = "Archivos adjuntos",
    hideWhenEmpty = false,
    className,
}: AttachmentListProps) {
    if (attachments.length === 0) {
        if (hideWhenEmpty) return null
        return (
            <EmptyState
                icon={Paperclip}
                variant="compact"
                title="No hay archivos adjuntos"
                className={cn("border border-dashed rounded-md bg-muted/5", className)}
            />
        )
    }

    const compact = density === "compact"

    return (
        <ul
            aria-label={label}
            className={cn(compact ? "flex flex-col gap-1" : "grid grid-cols-1 sm:grid-cols-2 gap-3", className)}
        >
            {attachments.map((row) => {
                const size = sizeLabel(row.size)
                const opening = openingId === row.id
                const removing = removingId === row.id
                const OpenIcon = row.href ? ExternalLink : Download
                const RowIcon = row.icon ?? FileText
                return (
                    <li
                        key={row.id}
                        className={cn(
                            "group flex min-w-0 items-center",
                            compact
                                ? "gap-1.5 rounded-sm border border-border/60 bg-muted/30 py-0.5 pl-1.5 pr-0.5"
                                : "surface-item gap-3 p-3 transition-colors hover:border-primary/50",
                        )}
                    >
                        {compact ? (
                            <RowIcon aria-hidden className="size-3 shrink-0 text-muted-foreground" />
                        ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/10">
                                <RowIcon aria-hidden className="h-5 w-5 text-primary" />
                            </div>
                        )}

                        <div className="min-w-0 flex-1">
                            {row.nameSlot ? (
                                <div className={cn("truncate", compact ? "text-2xs" : "pr-2 text-sm")}>{row.nameSlot}</div>
                            ) : (
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <p className={cn("truncate text-foreground", compact ? "text-2xs" : "pr-2 text-sm font-bold")}>
                                            {row.name}
                                        </p>
                                    </TooltipTrigger>
                                    <TooltipContent side="top">{row.name}</TooltipContent>
                                </Tooltip>
                            )}
                            {!compact && (size || row.uploadedAt || row.userName) && (
                                <div className="mt-0.5 flex items-center gap-2 text-3xs font-medium text-muted-foreground">
                                    {size && <span>{size}</span>}
                                    {row.uploadedAt && <span>{formatPlainDate(row.uploadedAt)}</span>}
                                    {row.userName && <span className="truncate">{row.userName}</span>}
                                </div>
                            )}
                        </div>

                        {compact && size && (
                            <span className="shrink-0 text-3xs tabular-nums text-muted-foreground/70">{size}</span>
                        )}

                        <div className={cn("flex items-center", compact ? "gap-0" : "gap-1")}>
                            {row.href ? (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    asChild
                                    className={cn("text-muted-foreground hover:text-primary", compact ? "size-5" : "h-control-sm w-8")}
                                >
                                    <a href={row.href} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${row.name}`}>
                                        <OpenIcon className={compact ? "size-3" : "h-4 w-4"} />
                                    </a>
                                </Button>
                            ) : (
                                // Con `nameSlot` la fila es una referencia (Nextcloud, entidad): no hay archivo que descargar.
                                onOpen && !row.nameSlot && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        disabled={opening}
                                        onClick={() => onOpen(row)}
                                        aria-label={`Descargar ${row.name}`}
                                        className={cn("text-muted-foreground hover:text-primary", compact ? "size-5" : "h-control-sm w-8")}
                                    >
                                        {opening ? (
                                            // eslint-disable-next-line no-restricted-syntax -- icon-only download spinner; action buttons require text content
                                            <Loader2 className={cn("animate-spin", compact ? "size-3" : "h-4 w-4")} />
                                        ) : (
                                            <OpenIcon className={compact ? "size-3" : "h-4 w-4"} />
                                        )}
                                    </Button>
                                )
                            )}

                            {onRemove && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    disabled={removing}
                                    onClick={() => onRemove(row)}
                                    aria-label={`Quitar ${row.name}`}
                                    className={cn("text-muted-foreground hover:text-destructive", compact ? "size-5" : "h-control-sm w-8")}
                                >
                                    {removing ? (
                                        // eslint-disable-next-line no-restricted-syntax -- icon-only remove spinner; action buttons require text content
                                        <Loader2 className={cn("animate-spin", compact ? "size-3" : "h-4 w-4")} />
                                    ) : compact ? (
                                        <X className="size-3" />
                                    ) : (
                                        <Trash2 className="h-4 w-4" />
                                    )}
                                </Button>
                            )}
                        </div>
                    </li>
                )
            })}
        </ul>
    )
}
