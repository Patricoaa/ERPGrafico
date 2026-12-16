"use client"

import { useState, type ReactNode } from "react"
import { Link2, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { LabeledContainer } from "./LabeledContainer"
import { AttachmentList, type AttachmentRow } from "./AttachmentList"
import type { AttachmentSource, AttachmentValue } from "./attachment-value"

/** Entidad elegida por el selector inyectado en `renderEntityPicker`. */
export interface PickedEntity {
    label: string
    id: number
    display: string
}

interface AttachmentFieldProps {
    value: readonly AttachmentValue[]
    onChange: (value: AttachmentValue[]) => void
    /**
     * Fuentes permitidas. Una fuente no disponible no se ofrece: `entity` exige `renderEntityPicker`
     * y `nextcloud` aún no existe (ADR-0226, fase 3).
     */
    sources?: readonly AttachmentSource[]
    /**
     * Selector de entidad (fuente `entity`). Se inyecta porque `components/shared` no puede importar
     * `components/selectors`: p. ej. `({ onPick, trigger }) => <EntityReferencePicker onPick={onPick} trigger={trigger} />`.
     */
    renderEntityPicker?: (args: { onPick: (entity: PickedEntity) => void; trigger: ReactNode }) => ReactNode
    /** Varios adjuntos. Sin él, un archivo nuevo reemplaza al anterior. */
    multiple?: boolean
    /** Atributo `accept` del selector nativo. Solo aplica a la fuente `upload`. */
    accept?: string
    maxFiles?: number
    maxSizeMb?: number
    label?: string
    required?: boolean
    disabled?: boolean
    /** Mensaje de error externo (p. ej. de react-hook-form). */
    error?: string
    className?: string
}

function rowFor(item: AttachmentValue, index: number): AttachmentRow {
    switch (item.kind) {
        case "upload":
            return { id: index, name: item.file.name, size: item.file.size }
        case "nextcloud":
            return { id: index, name: item.name }
        case "entity":
            return { id: index, name: item.display ?? `${item.label} #${item.id}`, icon: Link2 }
    }
}

/**
 * AttachmentField — campo único para adjuntar (ADR-0226, contrato component-attachment-field.md).
 *
 * Fase 1: solo la fuente `upload` (explorador nativo y arrastrar y soltar).
 * Las reglas de validación (tamaño, cantidad, extensiones) las declara el consumidor.
 */
export function AttachmentField({
    value,
    onChange,
    sources = ["upload"],
    renderEntityPicker,
    multiple = false,
    accept,
    maxFiles,
    maxSizeMb,
    label = "Archivo adjunto",
    required = false,
    disabled = false,
    error,
    className,
}: AttachmentFieldProps) {
    const [rejection, setRejection] = useState<string | null>(null)
    const canUpload = sources.includes("upload")
    const canPickEntity = sources.includes("entity") && renderEntityPicker !== undefined
    const limit = multiple ? maxFiles : 1
    const full = limit !== undefined && value.length >= limit
    const hasRoom = multiple ? !full : value.length === 0
    const showDropzone = canUpload && !disabled && hasRoom
    const showEntityPicker = canPickEntity && !disabled && hasRoom

    const handlePickEntity = (entity: PickedEntity) => {
        const duplicate = value.some((item) => item.kind === "entity" && item.label === entity.label && item.id === entity.id)
        if (duplicate) {
            setRejection(`${entity.display} ya está adjunto`)
            return
        }
        setRejection(null)
        const added: AttachmentValue = { kind: "entity", label: entity.label, id: entity.id, display: entity.display }
        onChange(multiple ? [...value, added] : [added])
    }

    const handlePick = (picked: File[]) => {
        if (picked.length === 0) return
        const maxBytes = maxSizeMb ? maxSizeMb * 1024 * 1024 : null
        const accepted = picked.filter((file) => maxBytes === null || file.size <= maxBytes)
        const tooBig = picked.length - accepted.length
        const room = multiple && maxFiles !== undefined ? Math.max(maxFiles - value.length, 0) : accepted.length
        const kept = accepted.slice(0, room)
        const dropped = accepted.length - kept.length

        const messages: string[] = []
        if (tooBig > 0) messages.push(`${tooBig} archivo(s) superan ${maxSizeMb} MB`)
        if (dropped > 0) messages.push(`Máximo ${maxFiles} archivos`)
        setRejection(messages.length > 0 ? messages.join(". ") : null)

        if (kept.length === 0) return
        const added = kept.map((file): AttachmentValue => ({ kind: "upload", file }))
        onChange(multiple ? [...value, ...added] : added.slice(0, 1))
    }

    const handleRemove = (row: AttachmentRow) => {
        setRejection(null)
        onChange(value.filter((_, index) => index !== row.id))
    }

    return (
        <LabeledContainer
            label={label}
            required={required}
            disabled={disabled}
            error={error ?? rejection ?? undefined}
            className={className}
        >
            <div className="w-full space-y-1 py-1">
                <AttachmentList
                    attachments={value.map(rowFor)}
                    density="compact"
                    hideWhenEmpty
                    onRemove={disabled ? undefined : handleRemove}
                    label={`${label}: seleccionados`}
                />
                {showDropzone && (
                    <div className={cn("group relative w-full", value.length === 0 ? "min-h-18" : "min-h-9")}>
                        <Input
                            type="file"
                            multiple={multiple}
                            accept={accept}
                            aria-label={label}
                            className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                            onChange={(event) => {
                                handlePick(Array.from(event.target.files ?? []))
                                event.target.value = ""
                            }}
                        />
                        <div
                            className={cn(
                                "flex w-full flex-col items-center justify-center gap-1 transition-colors group-hover:text-primary",
                                value.length === 0 ? "min-h-18" : "min-h-9",
                            )}
                        >
                            <Upload className="h-4 w-4 text-muted-foreground transition-colors group-hover:text-primary" />
                            <p className="px-4 text-center text-3xs font-bold uppercase text-muted-foreground transition-colors group-hover:text-primary">
                                {multiple ? "Seleccionar o arrastrar archivos" : "Seleccionar o arrastrar archivo"}
                            </p>
                        </div>
                    </div>
                )}
                {showEntityPicker &&
                    renderEntityPicker?.({
                        onPick: handlePickEntity,
                        trigger: (
                            <Button type="button" variant="ghost" size="sm" className="w-full gap-1.5">
                                <Link2 aria-hidden className="size-3.5" />
                                Documento del ERP
                            </Button>
                        ),
                    })}
            </div>
        </LabeledContainer>
    )
}
