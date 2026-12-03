"use client"

import { useState, useMemo, useCallback } from "react"
import { Check, ClipboardCheck, Equal, ListOrdered } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { ActionConfirmModal, FormFooter, SubmitButton, type DocumentField } from "@/components/shared"
import {
    Collection, EditableCollection, editableSchema, toEditableErrors, useCollectionQuery, useEntityCollection,
    type EditableRowValue,
} from "@/components/entity-view"
import { DocumentSheet, type DocumentSheetSection } from "@/features/documents"
import { showApiError } from "@/lib/errors"
import { inventoryCountLineEntity, inventoryCountLinesEditable, type AugmentedCountLine } from "../entity-view/inventoryCountLine.entity"
import { useInventoryCount, useInventoryCountMutations } from "../hooks/useInventoryCounts"
import type { InventoryCountLine } from "../types"

interface InventoryCountDetailDrawerProps {
    countId: number | null
    open: boolean
    onOpenChange: (open: boolean) => void
    /** Called after a successful "aplicar conteo" so the parent list refetches. */
    onApplied: () => void
}

/**
 * Ficha de un conteo de inventario (`inventory.inventorycount`, arquetipo documento): el «stock real» de
 * cada línea se edita en una `EditableCollection` y el pie guarda o aplica el conteo (ADR-0170, ADR-0087).
 */
export function InventoryCountDetailDrawer({ countId, open, onOpenChange, onApplied }: InventoryCountDetailDrawerProps) {
    // Own URL keys (`count_…`): the drawer opens over the counts list.
    const lineQuery = useCollectionQuery(inventoryCountLineEntity, { sorting: "client", urlPrefix: "count_" })
    const lineSearch = lineQuery.search
    const { data: count, isLoading, isError } = useInventoryCount(countId)
    const { saveLines, applyCount, isSaving, isApplying } = useInventoryCountMutations()

    // Remounted with a fresh `key` by the parent whenever `countId` changes, so a newly selected count
    // always starts with clean edits.
    const [edits, setEdits] = useState<Map<number, number>>(new Map())
    const [confirmApply, setConfirmApply] = useState(false)

    const isInProgress = count?.status === "IN_PROGRESS"

    const countedOf = useCallback(
        (line: InventoryCountLine): number | null => edits.get(line.id) ?? line.counted_qty,
        [edits],
    )

    const augmentedLines = useMemo<AugmentedCountLine[]>(
        () => (count?.lines ?? []).map((line) => {
            const counted = countedOf(line)
            return { ...line, _diff: counted === null ? null : counted - line.theoretical_qty }
        }),
        [count?.lines, countedOf],
    )
    const visibleLines = useMemo(() => lineSearch.filterFn(augmentedLines), [lineSearch, augmentedLines])

    // The toolbar (search) keeps the command bar of the list; the lines themselves are the editable table.
    const lineCollection = useEntityCollection(
        inventoryCountLineEntity,
        { rows: visibleLines, isFiltered: lineSearch.isFiltered },
        { pagination: { mode: "none" }, sorting: lineQuery.sorting },
    )

    // An uncounted line shows the theoretical stock; only touched lines are sent.
    const lineValues = useMemo<EditableRowValue[]>(
        () => visibleLines.map((l) => ({ key: String(l.id), values: { counted: countedOf(l) ?? l.theoretical_qty } })),
        [visibleLines, countedOf],
    )
    const lineErrors = useMemo(() => {
        const parsed = editableSchema(inventoryCountLinesEditable, visibleLines).safeParse(lineValues)
        return parsed.success ? {} : toEditableErrors(parsed.error, lineValues)
    }, [visibleLines, lineValues])
    const hasErrors = Object.keys(lineErrors).length > 0

    const handleLinesChange = useCallback((next: EditableRowValue[]) => {
        setEdits((prev) => {
            const merged = new Map(prev)
            const byId = new Map((count?.lines ?? []).map((l) => [String(l.id), l]))
            for (const v of next) {
                const line = byId.get(v.key)
                if (!line) continue
                const entered = v.values.counted ?? 0
                if (entered !== (prev.get(line.id) ?? line.counted_qty ?? line.theoretical_qty)) merged.set(line.id, entered)
            }
            return merged
        })
    }, [count?.lines])

    const handleSetAllToTheoretical = useCallback(() => {
        if (!count) return
        setEdits(new Map(count.lines.map((l) => [l.id, l.theoretical_qty])))
        toast.success("Todas las cantidades ajustadas al stock teórico")
    }, [count])

    const toPayload = useCallback(
        () => Array.from(edits.entries()).map(([line_id, counted_qty]) => ({ line_id, counted_qty })),
        [edits],
    )

    const handleSaveAll = useCallback(async () => {
        if (!countId || edits.size === 0 || hasErrors) return
        try {
            await saveLines({ id: countId, lines: toPayload() })
            setEdits(new Map())
            toast.success("Cantidades guardadas correctamente")
        } catch (error) {
            showApiError(error, "Error al guardar las cantidades")
        }
    }, [countId, edits, hasErrors, saveLines, toPayload])

    const handleApply = useCallback(async () => {
        if (!countId || hasErrors) return
        if (edits.size > 0) {
            try {
                await saveLines({ id: countId, lines: toPayload() })
            } catch (error) {
                showApiError(error, "Error al guardar las cantidades antes de aplicar")
                return
            }
        }
        try {
            const result = await applyCount(countId)
            toast.success(result.document_id
                ? `Conteo aplicado. Documento de ajuste #${result.document_id} generado.`
                : "Conteo aplicado. No se encontraron diferencias.")
            setEdits(new Map())
            onApplied()
        } catch (error) {
            showApiError(error, "Error al aplicar el conteo")
        }
    }, [countId, edits, hasErrors, saveLines, applyCount, onApplied, toPayload])

    const unsaved = edits.size
    const context: DocumentField[] = count ? [
        { label: "Bodega", value: count.warehouse_name },
        {
            label: "Productos",
            value: (
                <>
                    {count.counted_products} contados de {count.total_products}
                    {unsaved > 0 && <span className="ml-1 text-warning-text">({unsaved} sin guardar)</span>}
                </>
            ),
        },
        { label: "Con diferencia", value: String(count.products_with_difference) },
        { label: "Creado por", value: count.created_by_name ?? "—", hidden: !count.created_by_name },
    ] : []

    const sections: DocumentSheetSection[] = count ? [{
        title: "Líneas de conteo",
        icon: ListOrdered,
        content: (
            <div className="space-y-3">
                <Collection.Root collection={lineCollection} query={lineQuery} label="Líneas de conteo">
                    <Collection.Toolbar />
                </Collection.Root>
                <EditableCollection
                    definition={inventoryCountLinesEditable}
                    rows={visibleLines}
                    value={lineValues}
                    onChange={handleLinesChange}
                    errors={lineErrors}
                    label="Líneas de conteo"
                    disabled={!isInProgress || isSaving || isApplying}
                    emptyText={lineSearch.isFiltered ? "Ningún producto coincide con la búsqueda." : "Este conteo no tiene productos registrados."}
                />
            </div>
        ),
    }] : []

    const footer = count && isInProgress ? (
        <FormFooter
            leftActions={
                <Button type="button" variant="ghost" className="text-muted-foreground" onClick={handleSetAllToTheoretical} disabled={isSaving || isApplying}>
                    <Equal className="h-4 w-4" /> Igual a Stock Teórico
                </Button>
            }
            actions={
                <>
                    <SubmitButton
                        type="button"
                        variant="outline"
                        icon={Check}
                        loading={isSaving && !isApplying}
                        disabled={unsaved === 0 || hasErrors || isApplying}
                        onClick={() => void handleSaveAll()}
                    >
                        Guardar ({unsaved})
                    </SubmitButton>
                    <SubmitButton type="button" icon={ClipboardCheck} loading={isApplying} disabled={hasErrors || isSaving} onClick={() => setConfirmApply(true)}>
                        Aplicar Conteo
                    </SubmitButton>
                </>
            }
        />
    ) : undefined

    return (
        <>
        <DocumentSheet
            label="inventory.inventorycount"
            open={open}
            onOpenChange={onOpenChange}
            document={count ?? null}
            title={count ? `Conteo #${count.id}` : undefined}
            isLoading={open && (isLoading || (!count && !isError))}
            error={isError ? new Error("No se pudo cargar el conteo.") : undefined}
            loadingLabel="Cargando conteo"
            status={count?.status ?? null}
            statusLabel={count?.status_display}
            context={context}
            sections={sections}
            drawerSize="100%"
            footer={footer}
            auditType="inventory_count"
        />
        <ActionConfirmModal
            open={confirmApply}
            onOpenChange={setConfirmApply}
            title="Aplicar conteo"
            description="Se generará el ajuste de inventario con las diferencias del conteo y el conteo quedará cerrado. Esta acción no se puede deshacer."
            variant="destructive"
            confirmText="Aplicar conteo"
            onConfirm={async () => {
                setConfirmApply(false)
                await handleApply()
            }}
        />
        </>
    )
}
