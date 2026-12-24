"use client"

import type { ReactNode } from "react"
import { EditableCollection, type EditableErrors } from "@/components/entity-view"
import { variantDraftEditable, variantPickEditable } from "../../entity-view/variantDraft.editable"
import type { VariantDraft } from "../../utils/variantDraft"

interface VariantDraftTableProps {
    label: string
    drafts: VariantDraft[]
    /** Nombres escritos, por clave de combinación. */
    names: Record<string, string>
    onNamesChange: (names: Record<string, string>) => void
    /** Con selección, cada fila lleva casilla y solo las marcadas se crean. */
    selection?: { isSelected: (draft: VariantDraft) => boolean; onChange: (key: string, selected: boolean) => void }
    rowActions?: (draft: VariantDraft) => ReactNode
    errors?: EditableErrors
    disabled?: boolean
    emptyText?: string
}

/** Combinaciones por crear, con su nombre editable. */
export function VariantDraftTable({ label, drafts, names, onNamesChange, selection, rowActions, errors, disabled, emptyText }: VariantDraftTableProps) {
    return (
        <EditableCollection
            definition={selection ? variantPickEditable : variantDraftEditable}
            rows={drafts}
            value={drafts.map((d) => ({ key: d.key, values: {}, textValues: { name: names[d.key] ?? d.name }, selected: selection?.isSelected(d) }))}
            onChange={(next) => next.forEach((row, i) => {
                const draft = drafts[i]
                const name = row.textValues?.name ?? ""
                if (name !== (names[draft.key] ?? draft.name)) onNamesChange({ ...names, [draft.key]: name })
                if (selection && !!row.selected !== selection.isSelected(draft)) selection.onChange(draft.key, !!row.selected)
            })}
            errors={errors}
            label={label}
            disabled={disabled}
            emptyText={emptyText}
            rowActions={rowActions}
        />
    )
}
