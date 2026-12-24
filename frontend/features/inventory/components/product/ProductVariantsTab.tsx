"use client"

import type React from "react"
import { useMemo, useState } from "react"
import { useController, useFormState, useWatch, type UseFormReturn } from "react-hook-form"
import { Archive, ArchiveRestore, ExternalLink, Plus, Tags } from "lucide-react"
import { toast } from "sonner"
import { Collection, EditableCollection, useEntityCollection, type EditableErrors } from "@/components/entity-view"
import { ActionConfirmModal, Banner, DataCell, FormStack, Section } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { useConfirmAction } from "@/hooks/useConfirmAction"
import { showApiError } from "@/lib/errors"
import type { Product } from "@/types/entities"
import type { ProductInitialData } from "@/types/forms"
import { productVariantEntity, productVariantViews } from "../../entity-view/productVariant.entity"
import { variantNameEditable } from "../../entity-view/variantName.editable"
import { useAttributes } from "../../hooks/useAttributes"
import { useProducts } from "../../hooks/useProducts"
import { useVariants } from "../../hooks/useVariants"
import { autoVariantName, combinationKey, describeValues, type SaveVariantRow } from "../../utils/variantDraft"
import { variantGaps, type VariantGap } from "../../utils/variantMissing"
import { CreateVariantsModal } from "./CreateVariantsModal"
import type { ProductFormValues, VariantEdits } from "./schema"
import { VariantAttributesModal } from "./VariantAttributesModal"
import { VariantDraftTable } from "./VariantDraftTable"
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
    const [renaming, setRenaming] = useState(false)
    const [correcting, setCorrecting] = useState<Product | null>(null)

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

    const shownVariants = (showArchived ? archivedVariants : variants).map((v) => {
        const name = edits[variantKey(v.id)]?.name
        return name ? { ...v, name } : v
    })
    const variantCollection = useEntityCollection(productVariantEntity, { rows: shownVariants, rowCount: shownVariants.length }, { pagination: { mode: "none" } })

    const gaps = (gap: VariantGap) => variants.filter((v) => variantGaps(v).includes(gap)).map((v) => v.id)
    const withoutPrice = gaps("price")
    const withoutBom = gaps("bom")
    const withoutBarcode = gaps("barcode")
    const modal = (
        <CreateVariantsModal
            open={creating}
            onOpenChange={setCreating}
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
                    drafts={drafts}
                    names={Object.fromEntries(pending.filter((p) => p.name).map((p) => [combinationKey(p.values), p.name]))}
                    onNamesChange={(names) => pendingField.onChange(pending.map((p, i) => {
                        const name = names[drafts[i].key] ?? ""
                        return { ...p, name: name === drafts[i].name ? "" : name }
                    }))}
                    onRemove={(key) => pendingField.onChange(pending.filter((p) => combinationKey(p.values) !== key))}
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
    const showNames = !showArchived && (renaming || Object.keys(nameErrors).length > 0)

    return (
        <FormStack>
            <Section.Header
                title={showArchived ? "Variantes archivadas" : "Variantes"}
                count={shownVariants.length}
                actions={
                    <>
                        {archivedVariants.length > 0 && !showNames && (
                            <Button type="button" variant="ghost" size="sm" onClick={() => setArchivedRequested(!showArchived)}>
                                {showArchived ? "Ver activas" : `Ver archivadas (${archivedVariants.length})`}
                            </Button>
                        )}
                        {withoutBarcode.length > 0 && !showArchived && !showNames && (
                            <Button type="button" variant="ghost" size="sm" onClick={() => onTabChange?.("logistics")}>{`${withoutBarcode.length} sin código`}</Button>
                        )}
                        {variants.length > 0 && !showArchived && (
                            <Button type="button" variant="ghost" size="sm" onClick={() => setRenaming(!showNames)} disabled={Object.keys(nameErrors).length > 0}>
                                {showNames ? "Volver a la lista" : "Editar nombres"}
                            </Button>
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

            {showNames ? (
                <>
                    <Section.Note>Los nombres se guardan con el producto. Si dejas uno vacío, vuelve al nombre del producto con sus atributos.</Section.Note>
                    <EditableCollection
                        definition={variantNameEditable}
                        rows={variants}
                        value={variants.map((v) => ({ key: String(v.id), values: {}, textValues: { name: edits[variantKey(v.id)]?.name ?? v.name } }))}
                        onChange={(next) => editsField.onChange(next.reduce((result, row, i) => {
                            const name = row.textValues?.name ?? ""
                            return patchVariantEdit(result, variants[i].id, { name: name === variants[i].name ? undefined : name })
                        }, edits))}
                        errors={nameErrors}
                        label="Nombre de cada variante"
                    />
                </>
            ) : (
                <Collection.Root
                    collection={variantCollection}
                    onOpen={showArchived ? undefined : onEditVariant}
                    actions={(v) => (
                        <DataCell.ActionGroup>
                            {showArchived
                                ? <DataCell.Action icon={ArchiveRestore} title="Restaurar variante" onClick={() => void handleRestoreVariant(v)} />
                                : (
                                    <>
                                        {onEditVariant && <DataCell.Action icon={ExternalLink} title="Abrir ficha" onClick={(e) => { e.stopPropagation(); onEditVariant(v) }} />}
                                        <DataCell.Action icon={Tags} title="Corregir atributos" onClick={(e) => { e.stopPropagation(); setCorrecting(v) }} />
                                        <DataCell.Action icon={Archive} title="Archivar variante" onClick={(e) => handleDeleteVariant(v, e)} />
                                    </>
                                )}
                        </DataCell.ActionGroup>
                    )}
                    label="Variantes del producto"
                >
                    <Collection.View
                        table={productVariantViews.table}
                        emptyTitle="Sin variantes"
                        emptyDescription="Úsalas cuando el mismo producto se vende en varios papeles, tamaños o terminaciones."
                    />
                </Collection.Root>
            )}

            {modal}
            <VariantAttributesModal variant={correcting} onClose={() => setCorrecting(null)} onSave={handleSaveVariants} />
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
