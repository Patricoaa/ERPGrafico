"use client"

import { useState, useMemo, useCallback, useRef } from "react"
import { Check, ClipboardCheck, Equal, PackagePlus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { ActionConfirmModal, FormFooter, FormGrid, FormStack, SubmitButton, type DocumentField } from "@/components/shared"
import {
    Collection, EditableCollection, editableSchema, toEditableErrors, useCollectionQuery, useEntityCollection,
    type EditableRowValue,
} from "@/components/entity-view"
import { ProductSelector } from "@/components/selectors"
import { DocumentSheet, type DocumentSheetSection } from "@/features/documents"
import { showApiError } from "@/lib/errors"
import { inventoryCountLineEntity, inventoryCountLinesEditable, startingQty, type AugmentedCountLine } from "../entity-view/inventoryCountLine.entity"
import { useCountScanner } from "../hooks/useCountScanner"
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
    const {
        saveLines, applyCount, addLine, addStorables, removeLine, isSaving, isApplying, isEditingLines,
    } = useInventoryCountMutations()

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
        () => visibleLines.map((l) => ({ key: String(l.id), values: { counted: countedOf(l) ?? startingQty(l) } })),
        [visibleLines, countedOf],
    )
    const lineErrors = useMemo(() => {
        const parsed = editableSchema(inventoryCountLinesEditable, visibleLines).safeParse(lineValues)
        return parsed.success ? {} : toEditableErrors(parsed.error, lineValues)
    }, [visibleLines, lineValues])
    const hasErrors = Object.keys(lineErrors).length > 0
    const hasLines = (count?.lines.length ?? 0) > 0
    const isBusy = isSaving || isApplying || isEditingLines
    const linesRef = useRef<HTMLDivElement>(null)
    useCountScanner({
        enabled: open && isInProgress,
        busy: isSaving || isApplying || confirmApply,
        lines: count?.lines,
        edits,
        setEdits,
        tableRef: linesRef,
        addProduct: useCallback(
            async (productId: number) => (await addLine({ id: countId as number, productId })).lines,
            [addLine, countId],
        ),
    })
    const countedProductIds = useMemo(() => (count?.lines ?? []).map((l) => l.product), [count?.lines])

    const handleLinesChange = useCallback((next: EditableRowValue[]) => {
        setEdits((prev) => {
            const merged = new Map(prev)
            const byId = new Map((count?.lines ?? []).map((l) => [String(l.id), l]))
            for (const v of next) {
                const line = byId.get(v.key)
                if (!line) continue
                const entered = v.values.counted ?? 0
                if (entered !== (prev.get(line.id) ?? line.counted_qty ?? startingQty(line))) merged.set(line.id, entered)
            }
            return merged
        })
    }, [count?.lines])

    const handleSetAllToTheoretical = useCallback(() => {
        if (!count) return
        // A negative theoretical stock cannot be "counted": those lines keep what they had.
        const countable = count.lines.filter((l) => l.theoretical_qty >= 0)
        setEdits((prev) => new Map([...prev, ...countable.map((l) => [l.id, l.theoretical_qty] as const)]))
        const skipped = count.lines.length - countable.length
        toast.success(skipped === 0
            ? "Todas las cantidades ajustadas al stock teórico"
            : `Cantidades ajustadas. Quedan por contar las líneas con stock negativo: ${skipped}`)
    }, [count])

    const handleAddProduct = useCallback(async (productId: string | null) => {
        if (!countId || !productId) return
        try {
            await addLine({ id: countId, productId: Number(productId) })
        } catch (error) {
            showApiError(error, "Error al agregar el producto")
        }
    }, [countId, addLine])

    const handleAddStorables = useCallback(async () => {
        if (!countId || !count) return
        try {
            const result = await addStorables(countId)
            const added = result.total_products - count.total_products
            toast.success(added > 0 ? `Productos añadidos: ${added}` : "No quedan productos almacenables por añadir")
        } catch (error) {
            showApiError(error, "Error al añadir los productos")
        }
    }, [countId, count, addStorables])

    const handleRemoveLine = useCallback(async (lineId: number) => {
        if (!countId) return
        try {
            await removeLine({ id: countId, lineId })
            setEdits((prev) => {
                const next = new Map(prev)
                next.delete(lineId)
                return next
            })
        } catch (error) {
            showApiError(error, "Error al quitar la línea")
        }
    }, [countId, removeLine])

    // A template is only worth opening while it has a variant that is not in the count yet.
    const hasNothingToAdd = useCallback(
        (product: { has_variants?: boolean; variants?: { id: number }[] }) =>
            !!product.has_variants && !(product.variants ?? []).some((v) => !countedProductIds.includes(v.id)),
        [countedProductIds],
    )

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

    // Sin título: el encabezado y su separador no aportan sobre la tabla.
    const sections: DocumentSheetSection[] = count ? [{
        content: (
            <FormStack>
                <Collection.Root collection={lineCollection} query={lineQuery} label="Líneas de conteo">
                    <Collection.Toolbar
                        action={isInProgress ? (
                            <Button type="button" variant="outline" size="sm" onClick={handleSetAllToTheoretical} disabled={isBusy || !hasLines}>
                                <Equal className="h-4 w-4" /> Igualar a stock teórico
                            </Button>
                        ) : undefined}
                    />
                </Collection.Root>
                {isInProgress && (
                    <p className="text-xs text-muted-foreground">Cada código escaneado suma 1 al stock real del producto.</p>
                )}
                <div ref={linesRef}>
                    <EditableCollection
                        definition={inventoryCountLinesEditable}
                        rows={visibleLines}
                        value={lineValues}
                        onChange={handleLinesChange}
                        errors={lineErrors}
                        label="Líneas de conteo"
                        disabled={!isInProgress || isSaving || isApplying}
                        emptyText={lineSearch.isFiltered ? "Ningún producto coincide con la búsqueda." : "Agrega los productos que vas a contar."}
                        rowActions={isInProgress ? (line) => (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Quitar línea — ${line.product_name}`}
                                disabled={isBusy}
                                onClick={() => void handleRemoveLine(line.id)}
                            >
                                <Trash2 className="h-4 w-4 text-muted-foreground" />
                            </Button>
                        ) : undefined}
                    />
                </div>
                {isInProgress && (
                    <FormGrid>
                        <FormGrid.Item span={2}>
                            {/* La key reinicia el selector tras cada alta: es un «agregar», no un valor. */}
                            <ProductSelector
                                key={countedProductIds.length}
                                label="Agregar producto"
                                placeholder="Buscar producto almacenable…"
                                productTypes={["STORABLE"]}
                                excludeIds={countedProductIds}
                                customDisabled={hasNothingToAdd}
                                value={null}
                                onChange={(id) => void handleAddProduct(id)}
                                disabled={isBusy}
                            />
                        </FormGrid.Item>
                        <FormGrid.Item span={2}>
                            <div className="flex h-full items-end justify-end">
                                <Button type="button" variant="outline" size="sm" onClick={() => void handleAddStorables()} disabled={isBusy}>
                                    <PackagePlus className="h-4 w-4" /> Añadir todos los almacenables
                                </Button>
                            </div>
                        </FormGrid.Item>
                    </FormGrid>
                )}
            </FormStack>
        ),
    }] : []

    const footer = count && isInProgress ? (
        <FormFooter
            actions={
                <>
                    <SubmitButton
                        type="button"
                        variant="outline"
                        icon={Check}
                        loading={isSaving && !isApplying}
                        disabled={unsaved === 0 || hasErrors || isApplying || isEditingLines}
                        onClick={() => void handleSaveAll()}
                    >
                        Guardar ({unsaved})
                    </SubmitButton>
                    <SubmitButton type="button" icon={ClipboardCheck} loading={isApplying} disabled={hasErrors || !hasLines || isSaving || isEditingLines} onClick={() => setConfirmApply(true)}>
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
