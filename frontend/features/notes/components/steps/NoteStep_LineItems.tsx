"use client"

/**
 * NoteStep_LineItems
 *
 * Line-items step for sales and purchase notes. Lines come pre-loaded from the original invoice;
 * the user checks a row to include it, then edits qty/price and adds a reason.
 */

import * as React from "react"
import { Package } from "lucide-react"
import { defineEditable, EditableCollection, type EditableRowValue } from "@/components/entity-view"
import type { NoteLineItem, NoteType } from "@/features/notes"
import { noteLineEntity } from "../../entity-view/noteLine.entity"
import { fadeInClass } from "@/components/shared"
import { cn } from "@/lib/utils"

// ── Props ─────────────────────────────────────────────────────────────────────

interface NoteStep_LineItemsProps {
    noteType: NoteType
    /** All available lines (from source document) */
    lines: NoteLineItem[]
    /** Only the lines included in this note (checked + qty > 0). */
    selectedLines: NoteLineItem[]
    onLinesChange: (lines: NoteLineItem[]) => void
    /** Whether original document was tax-exempt (reserved — not used in collection rendering) */
    isExempt?: boolean
}

// ── Value derivation (controlled: parent holds the truth) ─────────────────────

function toSelectValue(lines: NoteLineItem[], selectedLines: NoteLineItem[]): EditableRowValue[] {
    const selMap = new Map(selectedLines.map((s) => [String(s.lineId), s]))
    return lines.map((line) => {
        const sel = selMap.get(String(line.lineId))
        const isSelected = sel !== undefined && sel.noteQuantity > 0
        return {
            key: String(line.lineId),
            values: {
                noteQuantity: sel?.noteQuantity ?? 0,
                noteUnitPrice: (sel && sel.noteUnitPrice > 0) ? sel.noteUnitPrice : line.noteUnitPrice,
            },
            textValues: { motivo: sel?.reason ?? "" },
            selected: isSelected,
        }
    })
}

// ── Component ─────────────────────────────────────────────────────────────────

export function NoteLineItemsStep({
    noteType,
    lines,
    selectedLines,
    onLinesChange,
}: NoteStep_LineItemsProps) {
    const isCreditNote = noteType === "NOTA_CREDITO"

    // ── Editable ──────────────────────────────────────────────────
    const selectEditable = React.useMemo(
        () =>
            defineEditable(noteLineEntity, {
                rowKey: (l) => String(l.lineId),
                context: ["product", "originalQty", "deliveredQty"] as const,
                inputs: {
                    noteQuantity: {
                        kind: "quantity" as const,
                        header: "Cant. Nota",
                        label: (l: NoteLineItem) => `Cantidad de nota — ${l.productName}`,
                        min: 0,
                        max: isCreditNote ? (l: NoteLineItem) => l.originalQuantity : undefined,
                        step: () => 1,
                    },
                    noteUnitPrice: {
                        kind: "money" as const,
                        header: "Precio",
                        label: (l: NoteLineItem) => `Precio de nota — ${l.productName}`,
                        readOnly: isCreditNote,
                        initial: (l: NoteLineItem) => l.noteUnitPrice,
                    },
                    motivo: {
                        kind: "text" as const,
                        header: "Motivo",
                        label: (l: NoteLineItem) => `Motivo — ${l.productName}`,
                        placeholder: "Indique motivo...",
                    },
                },
                select: { label: (l: NoteLineItem) => `Seleccionar ${l.productName}` },
                processed: ["noteQuantity"],
            }),
        [isCreditNote],
    )

    // ── Derived value (controlled: no local state) ────────────────────────────
    const selectValue = React.useMemo(() => toSelectValue(lines, selectedLines), [lines, selectedLines])

    // ── Change handlers ───────────────────────────────────────────────────────
    const handleSelectChange = React.useCallback(
        (next: EditableRowValue[]) => {
            const selected = next
                .filter((v) => v.selected)
                .flatMap((v) => {
                    const line = lines.find((l) => String(l.lineId) === v.key)
                    if (!line) return []
                    const wasSelected = selectedLines.some((s) => String(s.lineId) === v.key && s.noteQuantity > 0)
                    const currentQty = v.values.noteQuantity ?? 0
                    // Al seleccionar un ítem por primera vez (v.selected true y cant 0),
                    // asignamos la cantidad original disponible para que tenga precio y total inmediatos.
                    const noteQuantity = (!wasSelected && currentQty === 0)
                        ? (line.originalQuantity || 1)
                        : currentQty
                    const noteUnitPrice = (v.values.noteUnitPrice && v.values.noteUnitPrice > 0)
                        ? v.values.noteUnitPrice
                        : line.noteUnitPrice
                    return [{
                        ...line,
                        noteQuantity,
                        noteUnitPrice,
                        taxAmountPerUnit: line.taxRate === undefined
                            ? line.taxAmountPerUnit
                            : noteUnitPrice * (line.taxRate / 100),
                        reason: v.textValues?.motivo ?? "",
                    }]
                })
            onLinesChange(selected)
        },
        [lines, selectedLines, onLinesChange],
    )

    if (lines.length === 0) {
        return (
            <div className="surface-panel px-6 py-10 text-center text-sm text-muted-foreground">
                No se encontraron líneas disponibles en el documento original.
            </div>
        )
    }

    return (
        <div className={cn("w-full h-full flex flex-col space-y-6", fadeInClass({ from: "bottom", distance: 4, duration: 500 }))}>
            <div className="flex flex-col gap-1">
                <h3 className="font-black tracking-tighter text-foreground uppercase flex items-center gap-3">
                    <Package className="h-5 w-5 text-primary" aria-hidden />
                    Selección de Productos
                </h3>
                <p className="text-sm text-muted-foreground">
                    Seleccione los ítems de la factura original que desea corregir.
                </p>
            </div>
            <EditableCollection
                definition={selectEditable}
                rows={lines}
                value={selectValue}
                onChange={handleSelectChange}
                label="Líneas de la nota"
            />
        </div>
    )
}
