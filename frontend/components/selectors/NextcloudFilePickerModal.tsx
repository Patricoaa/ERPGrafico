"use client"

import { useState } from "react"
import { ChevronRight, Cloud, File, Folder, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { BaseModal, EmptyState, Skeleton } from "@/components/shared"
import { useNextcloudBrowse } from "@/hooks/useNextcloud"
import type { NextcloudEntry } from "@/hooks/nextcloudApi"
import { getErrorMessage } from "@/lib/errors"
import { formatBytes } from "@/lib/utils"

/** Archivo elegido: el `fileid` identifica al archivo aunque luego lo renombren o lo muevan. */
export interface NextcloudFileReference {
    fileId: number
    path: string
    name: string
    size: number | null
}

interface NextcloudPickerBaseProps {
    open: boolean
    onOpenChange: (open: boolean) => void
}

/**
 * Dos usos del mismo explorador: elegir un archivo (adjuntos) o elegir una carpeta (carpeta raíz
 * de la configuración, que se navega desde la raíz de la cuenta y no desde la raíz guardada).
 */
type NextcloudFilePickerModalProps = NextcloudPickerBaseProps &
    (
        | { mode?: "file"; onPick: (file: NextcloudFileReference) => void }
        | { mode: "folder"; onPickFolder: (path: string) => void }
    )

/** Migas de pan de una ruta: `/a/b` → [{ name: "a", path: "/a" }, { name: "b", path: "/a/b" }]. */
function crumbs(path: string): { name: string; path: string }[] {
    const parts = path.split("/").filter(Boolean)
    return parts.map((name, index) => ({ name, path: "/" + parts.slice(0, index + 1).join("/") }))
}

/**
 * Explorador de Nextcloud para adjuntar un archivo como referencia (ADR-0227). Solo lee: navega
 * carpetas dentro de la carpeta raíz configurada y devuelve el archivo elegido. Se monta al abrir.
 */
export function NextcloudFilePickerModal(props: NextcloudFilePickerModalProps) {
    const { open, onOpenChange } = props
    const folderMode = props.mode === "folder"
    const [path, setPath] = useState("/")
    const { entries: listed, isLoading, error, refetch } = useNextcloudBrowse(path, open, folderMode ? "account" : "root")
    const entries = folderMode ? listed.filter((entry) => entry.is_dir) : listed

    const choose = (entry: NextcloudEntry) => {
        if (entry.is_dir) {
            setPath(entry.path)
            return
        }
        if (props.mode === "folder" || entry.file_id === null) return
        props.onPick({ fileId: entry.file_id, path: entry.path, name: entry.name, size: entry.size })
        onOpenChange(false)
    }

    const footer = props.mode === "folder" ? (
        <div className="flex w-full items-center justify-between gap-3">
            <span className="min-w-0 truncate font-mono text-2xs text-muted-foreground" title={path}>{path}</span>
            <Button
                type="button"
                size="sm"
                onClick={() => {
                    props.onPickFolder(path === "/" ? "" : path)
                    onOpenChange(false)
                }}
            >
                {path === "/" ? "Usar toda la cuenta" : "Usar esta carpeta"}
            </Button>
        </div>
    ) : undefined

    return (
        // asDialog: a picker is opened from another surface and must float above it; inside a
        // workspace tab BaseModal would otherwise dock it as a panel underneath the caller.
        <BaseModal
            asDialog
            open={open}
            onOpenChange={onOpenChange}
            size="md"
            icon={Cloud}
            title={folderMode ? "Carpeta raíz de Nextcloud" : "Archivos de Nextcloud"}
            description={folderMode
                ? "Navega y elige la carpeta que el ERP podrá explorar."
                : "Se adjunta una referencia: el archivo sigue en Nextcloud."}
            footer={footer}
        >
            <nav aria-label="Ruta" className="mb-2 flex flex-wrap items-center gap-0.5 text-2xs">
                <Button type="button" variant="ghost" size="sm" className="h-6 px-1.5" onClick={() => setPath("/")}>
                    Inicio
                </Button>
                {crumbs(path).map((crumb) => (
                    <span key={crumb.path} className="flex items-center gap-0.5">
                        <ChevronRight aria-hidden className="size-3 text-muted-foreground" />
                        <Button type="button" variant="ghost" size="sm" className="h-6 px-1.5" onClick={() => setPath(crumb.path)}>
                            {crumb.name}
                        </Button>
                    </span>
                ))}
            </nav>
            {isLoading ? (
                <div className="space-y-1.5" aria-label="Cargando carpeta">
                    {Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-9 w-full" />)}
                </div>
            ) : error ? (
                <EmptyState
                    context="generic"
                    title="No se pudo abrir la carpeta"
                    description={getErrorMessage(error)}
                    action={<Button type="button" variant="outline" size="sm" onClick={() => void refetch()}><RefreshCw className="size-3.5" /> Reintentar</Button>}
                />
            ) : entries.length === 0 ? (
                <EmptyState
                    context="generic"
                    title={folderMode ? "Sin subcarpetas" : "Carpeta vacía"}
                    description={folderMode ? "Puedes usar esta carpeta tal cual." : "No hay archivos ni carpetas aquí."}
                />
            ) : (
                <ul role="list" className="divide-y divide-border rounded-md border border-border">
                    {entries.map((entry) => (
                        <li key={entry.path}>
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => choose(entry)}
                                className="h-auto w-full justify-start gap-2 rounded-none px-3 py-2 text-left text-xs font-normal"
                            >
                                {entry.is_dir
                                    ? <Folder aria-hidden className="size-4 shrink-0 text-primary" />
                                    : <File aria-hidden className="size-4 shrink-0 text-muted-foreground" />}
                                <span className="min-w-0 flex-1 truncate font-medium">{entry.name}</span>
                                {!entry.is_dir && entry.size !== null && (
                                    <span className="shrink-0 font-mono text-3xs text-muted-foreground">{formatBytes(entry.size, 1)}</span>
                                )}
                            </Button>
                        </li>
                    ))}
                </ul>
            )}
        </BaseModal>
    )
}
