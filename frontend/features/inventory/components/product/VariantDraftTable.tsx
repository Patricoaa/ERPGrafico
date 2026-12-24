"use client"

import { X } from "lucide-react"
import { DataCell } from "@/components/shared"
import { EditableCollection, type EditableErrors } from "@/components/entity-view"
import { variantDraftEditable } from "../../entity-view/variantDraft.editable"
import type { VariantDraft } from "../../utils/variantDraft"

interface VariantDraftTableProps {
    drafts: VariantDraft[]
    /** Nombres escritos, por clave de combinación. */
    names: Record<string, string>
    onNamesChange: (names: Record<string, string>) => void
    onRemove: (key: string) => void
    errors?: EditableErrors
    disabled?: boolean
    emptyText?: string
}

/** Combinaciones por crear: nombre editable y opción de quitarlas. */
export function VariantDraftTable({ drafts, names, onNamesChange, onRemove, errors, disabled, emptyText }: VariantDraftTableProps) {
    return (
        <EditableCollection
            definition={variantDraftEditable}
            rows={drafts}
            value={drafts.map((d) => ({ key: d.key, values: {}, textValues: { name: names[d.key] ?? d.name } }))}
            onChange={(next) => {
                const changed = next.find((row, i) => row.textValues?.name !== (names[row.key] ?? drafts[i].name))
                if (changed) onNamesChange({ ...names, [changed.key]: changed.textValues?.name ?? "" })
            }}
            errors={errors}
            label="Variantes por crear"
            disabled={disabled}
            emptyText={emptyText}
            rowActions={(d) => (
                <DataCell.Action icon={X} title={`Quitar ${d.values.map((v) => v.value).join(", ")}`} onClick={() => onRemove(d.key)} disabled={disabled} />
            )}
        />
    )
}
