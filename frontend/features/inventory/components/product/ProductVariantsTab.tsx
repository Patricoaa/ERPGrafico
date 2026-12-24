"use client"

import type React from "react"
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react"
import { useController, useFormState, useWatch, type UseFormReturn } from "react-hook-form"
import { Archive, ArchiveRestore, Check, ExternalLink, Pencil, Plus, Tags, X } from "lucide-react"
import { toast } from "sonner"
import { EditableCollection, type EditableErrors } from "@/components/entity-view"
import { ActionConfirmModal, Banner, DataCell, FormStack, Section, SkeletonShell } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { useConfirmAction } from "@/hooks/useConfirmAction"
import { showApiError } from "@/lib/errors"
import type { Product } from "@/types/entities"
import type { ProductInitialData } from "@/types/forms"
import { productVariantEditable } from "../../entity-view/productVariant.editable"
import { useAttributes } from "../../hooks/useAttributes"
import { useProducts } from "../../hooks/useProducts"
import { useVariants } from "../../hooks/useVariants"
import { autoVariantName, combinationKey, describeValues, type SaveVariantRow } from "../../utils/variantDraft"
import { variantGaps, type VariantGap } from "../../utils/variantMissing"
import type { ProductFormValues, VariantEdits } from "./schema"
import { VariantDraftTable } from "./VariantDraftTable"
import { VariantSetModal } from "./VariantSetModal"
import { patchVariantEdit, variantKey } from "./variantPricing"

interface ProductVariantsTabProps {
    form: UseFormReturn<ProductFormValues>
    initialData?: ProductInitialData | Partial<Product>
    onEditVariant?: (variant: Product) => void
    onTabChange?: (tab: string) => void
}

/** Variantes de una plantilla: cuáles existen, qué le falta a cada una, su nombre y sus atributos. */
export function ProductVariantsTab({ form, initialData, onEditVariant, onTabChange }: ProductVariantsTabProps) {
    // Archivadas incluidas: se listan aparte, para restaurarlas.
    const { variants: variantsData, isLoading, refetch: refetchVariants } = useVariants({ productId: initialData?.id, activeOnly: false })
    const allVariants = variantsData as Product[]
    const variants = useMemo(() => (variantsData as Product[]).filter((v) => v.is_active !== false), [variantsData])
    const archivedVariants = useMemo(() => (variantsData as Product[]).filter((v) => v.is_active === false), [variantsData])
    const [archivedRequested, setArchivedRequested] = useState(false)
    // Al restaurar la última se vuelve sola a las activas.
    const showArchived = archivedRequested && archivedVariants.length > 0

    const { updateProduct, saveVariants } = useProducts()
    const { attributes } = useAttributes()
    const { field: editsField } = useController({ control: form.control, name: "variant_edits" })
    const { field: pendingField } = useController({ control: form.control, name: "new_variants" })
    const { errors: formErrors } = useFormState({ control: form.control, name: "variant_edits" })
    const edits: VariantEdits = editsField.value ?? {}
    const pending = pendingField.value ?? []
    const isNew = !initialData?.id
    // Un producto guardado nombra sus variantes con su nombre guardado, no con el que se está escribiendo.
    const typedName = useWatch({ control: form.control, name: "name" })
    const templateName = (isNew ? typedName : initialData?.name) || "Producto"

    const [creating, setCreating] = useState(false)
    const [correcting, setCorrecting] = useState<Product | null>(null)
    /** Fila cuyo nombre se edita, con lo que tenía anotado antes por si se cancela. */
    const [renaming, setRenaming] = useState<{ id: number; previous: string | undefined } | null>(null)
    const tableRef = useRef<HTMLDivElement>(null)
    useEffect(() => {
        if (!renaming) return
        const input = tableRef.current?.querySelector<HTMLInputElement>(`[data-row-key="${renaming.id}"] input[type="text"]`)
        input?.focus()
        input?.select()
    }, [renaming])

    const [variantToDelete, setVariantToDelete] = useState<Product | null>(null)

    const deleteConfirm = useConfirmAction(async () => {
        if (!variantToDelete) return
        const variant = variantToDelete
        try {
            await updateProduct({ id: variant.id, payload: { is_active: false } as never })
            toast.success("Variante archivada exitosamente")
            // updateProduct invalida PRODUCTS_KEYS.all → variants list incluida.
            // Forzamos refetch explícito para reflejar el cambio en la tabla local
            // sin esperar al stale time.
            refetchVariants()
        } catch (error) {
            console.error("Failed to archive variant", error)
            showApiError(error, "Error al archivar variante")
        } finally {
            setVariantToDelete(null)
        }
    })

    const handleDeleteVariant = (variant: Product, e: React.MouseEvent) => {
        e.stopPropagation()
        setVariantToDelete(variant)
        deleteConfirm.requestConfirm()
    }

    const handleRestoreVariant = async (variant: Product) => {
        try {
            await updateProduct({ id: variant.id, payload: { is_active: true } })
            toast.success(`${variant.name}: variante restaurada`)
        } catch (error) {
            showApiError(error, "No se pudo restaurar la variante")
        }
    }

    /** Producto nuevo: se guardan con él. Existente: se crean ya, y el modal muestra los errores. */
    const handleSaveVariants = async (rows: SaveVariantRow[]) => {
        if (!initialData?.id) {
            pendingField.onChange(rows.map((row) => ({ values: row.values ?? [], name: row.name ?? "" })))
            return
        }
        const { created, restored, updated } = await saveVariants({ templateId: initialData.id, variants: rows })
        const done = [
            created.length > 0 && `${created.length} ${created.length === 1 ? "creada" : "creadas"}`,
            restored.length > 0 && `${restored.length} ${restored.length === 1 ? "restaurada" : "restauradas"}`,
            updated.length > 0 && `${updated.length} ${updated.length === 1 ? "actualizada" : "actualizadas"}`,
        ].filter(Boolean)
        toast.success("Variantes guardadas", { description: done.join(" · ") || undefined })
    }

    const shownVariants = showArchived ? archivedVariants : variants

    const gaps = (gap: VariantGap) => variants.filter((v) => variantGaps(v).includes(gap)).map((v) => v.id)
    const withoutPrice = gaps("price")
    const withoutBom = gaps("bom")
    const withoutBarcode = gaps("barcode")
    const modal = (
        <VariantSetModal
            open={creating || correcting !== null}
            onOpenChange={(open) => { if (!open) { setCreating(false); setCorrecting(null) } }}
            correctingId={correcting?.id}
            templateName={templateName}
            variants={allVariants}
            pending={pending}
            onSave={handleSaveVariants}
        />
    )

    if (isNew) {
        const drafts = pending.map(({ values }) => {
            const described = describeValues(attributes, values)
            return { key: combinationKey(values), values: described, name: autoVariantName(templateName, described), restores: false }
        })
        return (
            <FormStack>
                <Section.Header
                    title="Variantes"
                    count={pending.length}
                    description="Se crean al guardar el producto."
                    actions={
                        <Button type="button" variant="outline" size="sm" onClick={() => setCreating(true)}>
                            <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden />{pending.length > 0 ? "Cambiar variantes" : "Crear variantes"}
                        </Button>
                    }
                />
                <VariantDraftTable
                    label="Variantes por crear"
                    drafts={drafts}
                    names={Object.fromEntries(pending.filter((p) => p.name).map((p) => [combinationKey(p.values), p.name]))}
                    onNamesChange={(names) => pendingField.onChange(pending.map((p, i) => {
                        const name = names[drafts[i].key] ?? ""
                        return { ...p, name: name === drafts[i].name ? "" : name }
                    }))}
                    rowActions={(d) => (
                        <DataCell.Action icon={X} title={`Quitar ${d.values.map((v) => v.value).join(", ")}`}
                            onClick={() => pendingField.onChange(pending.filter((p) => combinationKey(p.values) !== d.key))} />
                    )}
                    emptyText="Úsalas cuando el mismo producto se vende en varios papeles, tamaños o terminaciones."
                />
                {modal}
            </FormStack>
        )
    }

    const nameErrors: EditableErrors = {}
    const editErrors = formErrors.variant_edits as Record<string, { name?: { message?: string } }> | undefined
    for (const v of variants) {
        const message = editErrors?.[variantKey(v.id)]?.name?.message
        if (message) nameErrors[String(v.id)] = { name: message }
    }
    const isRenaming = (v: Product) => !showArchived && (renaming?.id === v.id || nameErrors[String(v.id)] !== undefined)
    const setName = (v: Product, name: string | undefined) =>
        editsField.onChange(patchVariantEdit(edits, v.id, { name: name === v.name ? undefined : name }))
    const startRenaming = (v: Product) => setRenaming({ id: v.id, previous: edits[variantKey(v.id)]?.name })
    const cancelRenaming = (v: Product) => {
        setName(v, renaming?.id === v.id ? renaming.previous : undefined)
        setRenaming(null)
    }
    const onNameKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (!(event.target instanceof HTMLInputElement) || (event.key !== "Enter" && event.key !== "Escape")) return
        // Ni Enter guarda la ficha ni Escape la cierra: los dos terminan de editar el nombre.
        event.preventDefault()
        event.stopPropagation()
        const row = event.target.closest<HTMLElement>("[data-row-key]")
        const variant = variants.find((v) => String(v.id) === row?.dataset.rowKey)
        if (!variant) return
        if (event.key === "Escape") cancelRenaming(variant)
        else setRenaming(null)
        requestAnimationFrame(() => row?.querySelector("button")?.focus())
    }

    return (
        <FormStack>
            <Section.Header
                title={showArchived ? "Variantes archivadas" : "Variantes"}
                count={shownVariants.length}
                actions={
                    <>
                        {archivedVariants.length > 0 && (
                            <Button type="button" variant="ghost" size="sm" onClick={() => setArchivedRequested(!showArchived)}>
                                {showArchived ? "Ver activas" : `Ver archivadas (${archivedVariants.length})`}
                            </Button>
                        )}
                        {withoutBarcode.length > 0 && !showArchived && (
                            <Button type="button" variant="ghost" size="sm" onClick={() => onTabChange?.("logistics")}>{`${withoutBarcode.length} sin código`}</Button>
                        )}
                        {!showArchived && (
                            <Button type="button" variant="outline" size="sm" onClick={() => setCreating(true)} disabled={isLoading}>
                                <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden />{variants.length > 0 ? "Agregar variantes" : "Crear variantes"}
                            </Button>
                        )}
                    </>
                }
            />

            {!showArchived && (withoutPrice.length > 0 || withoutBom.length > 0) && (
                <Banner
                    tone="warning"
                    title="Hay variantes que todavía no se pueden vender"
                    actions={
                        <>
                            {withoutPrice.length > 0 && (
                                <Button type="button" variant="outline" size="sm" onClick={() => onTabChange?.("pricing")}>{`${withoutPrice.length} sin precio`}</Button>
                            )}
                            {withoutBom.length > 0 && (
                                <Button type="button" variant="outline" size="sm" onClick={() => onTabChange?.("manufacturing")}>{`${withoutBom.length} sin LdM`}</Button>
                            )}
                        </>
                    }
                />
            )}

            {isLoading ? <SkeletonShell isLoading ariaLabel="Cargando variantes" /> : (
                <div ref={tableRef} onKeyDown={onNameKeyDown}>
                    <EditableCollection
                        definition={productVariantEditable(isRenaming)}
                        rows={shownVariants}
                        value={shownVariants.map((v) => ({ key: String(v.id), values: {}, textValues: { name: edits[variantKey(v.id)]?.name ?? v.name } }))}
                        onChange={(next) => {
                            const i = next.findIndex((row, index) => row.textValues?.name !== (edits[variantKey(shownVariants[index].id)]?.name ?? shownVariants[index].name))
                            if (i >= 0) setName(shownVariants[i], next[i].textValues?.name ?? "")
                        }}
                        errors={nameErrors}
                        label="Variantes del producto"
                        emptyText="Sin variantes. Úsalas cuando el mismo producto se vende en varios papeles, tamaños o terminaciones."
                        rowActions={(v) => (
                            <DataCell.ActionGroup>
                                {showArchived ? <DataCell.Action icon={ArchiveRestore} title="Restaurar variante" onClick={() => void handleRestoreVariant(v)} />
                                    : isRenaming(v) ? (
                                        <>
                                            <DataCell.Action icon={Check} title="Aceptar nombre" onClick={() => setRenaming(null)} />
                                            <DataCell.Action icon={X} title="Cancelar cambio de nombre" onClick={() => cancelRenaming(v)} />
                                        </>
                                    ) : (
                                        <>
                                            <DataCell.Action icon={Pencil} title="Cambiar nombre" onClick={() => startRenaming(v)} />
                                            <DataCell.Action icon={Tags} title="Corregir atributos" onClick={() => setCorrecting(v)} />
                                            {onEditVariant && <DataCell.Action icon={ExternalLink} title="Abrir ficha" onClick={() => onEditVariant(v)} />}
                                            <DataCell.Action icon={Archive} title="Archivar variante" onClick={(e) => handleDeleteVariant(v, e)} />
                                        </>
                                    )}
                            </DataCell.ActionGroup>
                        )}
                    />
                </div>
            )}

            {modal}
            <ActionConfirmModal
                open={deleteConfirm.isOpen}
                onOpenChange={(open) => {
                    if (!open) {
                        deleteConfirm.cancel()
                        setVariantToDelete(null)
                    }
                }}
                onConfirm={deleteConfirm.confirm}
                title="Archivar Variante"
                description={`¿Archivar la variante "${variantToDelete?.variant_display_name || variantToDelete?.name || ''}"? Dejará de aparecer en listas pero no se eliminará del sistema.`}
                variant="destructive"
            />
        </FormStack>
    )
}
