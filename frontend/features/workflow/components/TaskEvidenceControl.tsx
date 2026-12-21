"use client"

import { useState } from "react"
import { FormStack, LabeledContainer, type AttachmentValue } from "@/components/shared"
import { AttachmentSourceSelector } from "@/components/selectors"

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
    const [rejection, setRejection] = useState<string | null>(null)
    // Approval evidence comes from this device or Nextcloud; other kinds are ignored.
    const items = value.filter(item => item.kind === "upload" || item.kind === "nextcloud")

    const shownError = error ?? rejection ?? undefined

    return (
        <LabeledContainer label={label} required={required} error={shownError} containerClassName={className}>
            {/* LabeledContainer lays its content out in a row: this block claims the full width for the stack. */}
            <div className="w-full min-w-0">
                <FormStack>
                    <textarea
                        rows={rows}
                        value={note}
                        onChange={event => onNoteChange(event.target.value)}
                        placeholder={placeholder}
                        aria-label={label}
                        className="w-full px-2 text-sm text-foreground placeholder:text-muted-foreground/60"
                    />
                    <div className="w-full px-1.5">
                        <AttachmentSourceSelector
                            label={label}
                            value={items}
                            onChange={onChange}
                            accept={accept}
                            maxFiles={maxFiles}
                            maxSizeMb={maxSizeMb}
                            onRejection={setRejection}
                        />
                    </div>
                </FormStack>
            </div>
        </LabeledContainer>
    )
}
