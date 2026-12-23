"use client"

import { showApiError } from "@/lib/errors"
import type React from "react";
import {useState, useMemo} from "react"
import { type UseFormReturn } from "react-hook-form"
import { type ProductFormValues } from "./schema"
import { Button } from "@/components/ui/button"
import { Layers, Wand2, X, Archive, ArchiveRestore } from "lucide-react"
import { toast } from "sonner"
import { Collection, useEntityCollection } from "@/components/entity-view"
import { productVariantEntity, productVariantViews } from "../../entity-view/productVariant.entity"
import { cn } from "@/lib/utils"
import { type Product } from "@/types/entities"
import { type ProductInitialData } from "@/types/forms"
import { ActionConfirmModal, DataCell, type MultiSelectOption, MultiSelectTagInput, fadeInClass } from '@/components/shared'

import { VariantQuickEditForm } from "./VariantQuickEditForm"
import { BulkVariantEditForm } from "./BulkVariantEditForm"
import { useConfirmAction } from "@/hooks/useConfirmAction"

import { useAttributes } from "../../hooks/useAttributes"
import { useVariants } from "../../hooks/useVariants"
import { useProducts } from "../../hooks/useProducts"
import { describeGeneration } from "../../utils/variantGeneration"

interface ProductVariantsTabProps {
    form: UseFormReturn<ProductFormValues>
    initialData?: ProductInitialData | Partial<Product>
    onEditVariant?: (variant: Product) => void
    onTabChange?: (tab: string) => void
}

interface Attribute {
    id: number
    name: string
    values: AttributeValue[]
}

interface AttributeValue {
    id: number
    value: string
}

export function ProductVariantsTab({ form, initialData, onTabChange }: ProductVariantsTabProps) {
    // Attributes y attribute-values vienen unidos por useAttributes.
    // Cast: el hook tipa AttributeValue con name/code pero el serializer
    // del backend usa { value } — el componente trabaja con la forma runtime.
    const { attributes: hookAttributes } = useAttributes()
    const availableAttributes = hookAttributes as unknown as Attribute[]

    // Variantes de la plantilla, archivadas incluidas: se listan aparte, para restaurarlas.
    const { variants: variantsData, refetch: refetchVariants } = useVariants({
        productId: initialData?.id,
        activeOnly: false,
    })
    const variants = useMemo(() => (variantsData as Product[]).filter((v) => v.is_active !== false), [variantsData])
    const archivedVariants = useMemo(() => (variantsData as Product[]).filter((v) => v.is_active === false), [variantsData])
    const [archivedRequested, setArchivedRequested] = useState(false)
    // Al restaurar la última se vuelve sola a las activas.
    const showArchived = archivedRequested && archivedVariants.length > 0

    const { updateProduct, generateVariants, isGeneratingVariants: isGenerating } = useProducts()
    const { createAttributeValue } = useAttributes()

    const [selectedValues, setSelectedValues] = useState<Record<number, number[]>>({})
    const [isPendingGeneration, setIsPendingGeneration] = useState(false)

    // Master-Detail State
    const [selectedVariantIds, setSelectedVariantIds] = useState<number[]>([])
    const [variantToDelete, setVariantToDelete] = useState<Product | null>(null)

    const handleMultiSelectChange = (attrId: number, selectedValueStrs: string[]) => {
        setSelectedValues(prev => ({
            ...prev,
            [attrId]: selectedValueStrs.map(v => Number(v))
        }))
    }

    const handleCreateAttributeValue = async (attrId: number, value: string) => {
        try {
            const newVal = await createAttributeValue({ attribute: attrId, value })
            toast.success(`Valor "${value}" creado`)
            // useAttributes invalida ATTRIBUTES_QUERY_KEY → el listado de
            // attributes+values se recompone solo. Auto-seleccionamos el nuevo.
            setSelectedValues(prev => {
                const current = prev[attrId] || []
                return { ...prev, [attrId]: [...current, (newVal as { id: number }).id] }
            })
        } catch (error) {
            showApiError(error, "Error al crear valor de atributo")
        }
    }

    const deleteConfirm = useConfirmAction(async () => {
        if (!variantToDelete) return
        const variant = variantToDelete
        try {
            await updateProduct({ id: variant.id, payload: { is_active: false } as never })
            toast.success("Variante archivada exitosamente")
            setSelectedVariantIds(prev => prev.filter(id => id !== variant.id))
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

    const handleGenerateVariants = async () => {
        const selection = Object.entries(selectedValues).map(([id, vals]) => ({
            attribute: Number(id),
            values: vals.map(String)
        })).filter(item => item.values.length > 0)

        if (selection.length === 0) {
            toast.error("Seleccione al menos un valor de atributo")
            return
        }

        if (!initialData?.id) {
            // Case: New Product Workflow
            form.setValue("variant_generation_selection", selection, { shouldDirty: true })
            setIsPendingGeneration(true)
            toast.success("Configuración de variantes guardada. Se generarán automáticamente al guardar el producto.")
            setSelectedValues({})
            return
        }

        // Case: Existing Product Workflow.
        // generateVariants invalida PRODUCTS_KEYS.all + ['inventory','variants']
        // → la tabla se refresca automáticamente. isGenerating viene del hook.
        try {
            const result = await generateVariants({
                templateId: initialData.id,
                selection: selection.map(s => ({
                    attribute: s.attribute,
                    values: s.values.map(Number)
                }))
            })
            const { title, description } = describeGeneration(result)
            if (result.created > 0) {
                toast.success(title, { description })
                setSelectedValues({})
            } else {
                toast.info(title, { description })
            }
        } catch (error: unknown) {
            showApiError(error, "Error al generar variantes")
        }
    }

    // Selection: the collection's checkboxes and a row click edit the same ids (controlled, ADR-0159).
    const variantSelection = useMemo(() => ({
        state: Object.fromEntries(selectedVariantIds.map((id) => [String(id), true])),
        onChange: (next: Record<string, boolean>) => setSelectedVariantIds(Object.entries(next).filter(([, on]) => on).map(([id]) => Number(id))),
    }), [selectedVariantIds])
    const shownVariants = showArchived ? archivedVariants : variants
    const variantCollection = useEntityCollection(productVariantEntity, { rows: shownVariants, rowCount: shownVariants.length }, { pagination: { mode: "none" }, selection: variantSelection })

    const toggleVariantSelect = (id: number) => {
        setSelectedVariantIds(prev => {
            if (prev.includes(id)) {
                return prev.filter(vid => vid !== id)
            } else {
                return [...prev, id]
            }
        })
    }

    const activeEditVariant = useMemo(() => {
        if (selectedVariantIds.length === 1) {
            return variants.find(v => v.id === selectedVariantIds[0]) || null;
        }
        return null;
    }, [selectedVariantIds, variants])

    const selectedVariantsList = useMemo(() => {
        return variants.filter(v => selectedVariantIds.includes(v.id))
    }, [selectedVariantIds, variants])

    // If it's a variant itself, we don't show the generator
    if (form.watch("parent_template")) {
        return (
            <div className="mt-0 text-center space-y-4">
                <div className="flex flex-col items-center justify-center py-12 bg-muted/20 rounded-md border-2 border-dashed">
                    <Layers className="h-12 w-12 text-muted-foreground mb-4" />
                    <h3 className="text-lg font-bold">Este producto es una variante</h3>
                    <p className="text-sm text-muted-foreground">
                        Las variantes se gestionan desde el producto plantilla.
                    </p>
                    {initialData?.parent_template && (
                        <Button type="button" variant="link" className="mt-2">Ver Plantilla Origen</Button>
                    )}
                </div>
            </div>
        )
    }

    return (
        <div className={cn("mt-0 space-y-2 flex flex-col h-[650px]", fadeInClass({ duration: 500 }))}>
            {/* Header / Actions */}
            <div className="surface-panel flex items-center justify-between border-primary/20 p-4">
                <div className="flex items-center gap-4">
                    <div className="p-2.5 bg-primary/10 rounded-md border border-primary/20">
                        <Layers className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                        <h3 className="text-sm font-black uppercase tracking-widest text-primary">
                            {selectedVariantIds.length > 1
                                ? `Edición Masiva (${selectedVariantIds.length} variantes)`
                                : selectedVariantIds.length === 1
                                    ? `Editar Variante`
                                    : `Generador de Variantes`
                            }
                        </h3>
                        {selectedVariantIds.length > 0 || activeEditVariant ? (
                            <p className="text-3xs text-muted-foreground font-bold italic">Modifique los campos y guarde los cambios.</p>
                        ) : (
                            <p className="text-3xs text-muted-foreground font-bold italic">Seleccione los atributos para combinar.</p>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    {selectedVariantIds.length > 1 ? (
                        <>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-control-md px-4 text-3xs font-medium uppercase tracking-widest"
                                onClick={() => setSelectedVariantIds([])}
                            >
                                <X className="h-3.5 w-3.5 mr-2" />
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                form="bulk-edit-form"
                                size="sm"
                                className="h-control-md px-5 text-3xs font-medium uppercase tracking-widest bg-primary text-primary-foreground hover:scale-[1.02]"
                            >
                                Guardar Variantes
                            </Button>
                        </>
                    ) : selectedVariantIds.length === 1 ? (
                        <>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-control-md px-4 text-3xs font-medium uppercase tracking-widest"
                                onClick={() => setSelectedVariantIds([])}
                            >
                                <X className="h-3.5 w-3.5 mr-2" />
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                form="quick-edit-form"
                                size="sm"
                                className="h-control-md px-5 text-3xs font-medium uppercase tracking-widest bg-primary text-primary-foreground hover:scale-[1.02]"
                            >
                                Guardar Variante
                            </Button>
                        </>
                    ) : (
                        <>
                            <div className="text-3xs font-bold uppercase tracking-widest text-muted-foreground">
                                {showArchived ? `${archivedVariants.length} archivadas` : `${variants.length} variantes`}
                            </div>
                            {archivedVariants.length > 0 && (
                                <Button type="button" variant="outline" size="sm" onClick={() => setArchivedRequested(!showArchived)}>
                                    {showArchived ? "Ver activas" : `Ver archivadas (${archivedVariants.length})`}
                                </Button>
                            )}
                        </>
                    )}
                </div>
            </div>

            <div className={cn("flex-1 flex gap-4 overflow-hidden relative", fadeInClass({ from: "left", distance: 8, duration: 300 }))}>
                {/* Left: Master Table */}
                <div className={cn(
                    "surface-panel flex flex-1 flex-col overflow-hidden transition-all duration-300",
                    "md:w-1/2 lg:w-7/12"
                )}>
                    <div className="overflow-y-auto scrollbar-thin flex-1">
                        <Collection.Root
                            collection={variantCollection}
                            selection={showArchived ? undefined : "bulk"}
                            onOpen={showArchived ? undefined : (v) => toggleVariantSelect(v.id)}
                            actions={(v) => (
                                <DataCell.ActionGroup>
                                    {showArchived
                                        ? <DataCell.Action icon={ArchiveRestore} title="Restaurar variante" onClick={() => void handleRestoreVariant(v)} />
                                        : <DataCell.Action icon={Archive} title="Archivar variante" onClick={(e) => handleDeleteVariant(v, e)} />}
                                </DataCell.ActionGroup>
                            )}
                            label="Variantes del producto"
                        >
                            <Collection.View
                                table={productVariantViews.table}
                                emptyTitle={isPendingGeneration ? "Variantes configuradas" : "Sin variantes"}
                                emptyDescription={isPendingGeneration
                                    ? "Se generarán automáticamente una vez que guarde este producto."
                                    : "Genere variantes con el generador de la derecha."}
                            />
                        </Collection.Root>
                    </div>
                </div>

                {/* Right: Detail View / Generator */}
                <div className="w-full md:w-1/2 lg:w-5/12 flex-shrink-0 h-full">
                    {selectedVariantIds.length > 1 ? (
                        <BulkVariantEditForm
                            selectedVariants={selectedVariantsList}
                            availableVariants={variants}
                            templateData={initialData as Product | undefined}
                            onSaved={() => {
                                refetchVariants();
                                setSelectedVariantIds([]);
                            }}
                            onCancel={() => setSelectedVariantIds([])}
                        />
                    ) : selectedVariantIds.length === 1 && activeEditVariant ? (
                        <VariantQuickEditForm
                            variant={activeEditVariant}
                            templateData={initialData as Product | undefined}
                            availableVariants={variants}
                            onSaved={() => {
                                refetchVariants();
                            }}
                            onCancel={() => setSelectedVariantIds([])}
                            onTabChange={(tab: string) => onTabChange?.(tab)}
                        />
                    ) : (
                        <div className={cn("surface-panel flex h-full min-h-0 w-full flex-1 flex-col p-5", fadeInClass({ from: "right", distance: 4, duration: 300 }))}>
                            <div className="flex-1 overflow-y-auto scrollbar-thin pb-4">
                                <div className="flex flex-col gap-y-6">
                                    {availableAttributes.map(attr => {
                                        const options: MultiSelectOption[] = attr.values.map(v => ({
                                            label: v.value,
                                            value: String(v.id)
                                        }))
                                        const selectedStrs = (selectedValues[attr.id] || []).map(String)

                                        return (
                                            <div key={attr.id} className="flex flex-col">
                                                <div className="flex items-center gap-2 mb-2">
                                                    <Layers className="h-4 w-4 text-primary" />
                                                    <h4 className="font-bold text-sm uppercase tracking-wider text-foreground/80">{attr.name}</h4>
                                                </div>
                                                <MultiSelectTagInput
                                                    placeholder="Buscar o crear..."
                                                    options={options}
                                                    value={selectedStrs}
                                                    onChange={(val) => handleMultiSelectChange(attr.id, val)}
                                                    onCreateOption={(val) => handleCreateAttributeValue(attr.id, val)}
                                                />
                                            </div>
                                        )
                                    })}
                                    {availableAttributes.length === 0 && (
                                        <div className="text-center text-sm text-muted-foreground italic py-8">
                                            No hay atributos configurados en el sistema.
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="shrink-0 pt-4 mt-4">
                                <Button
                                    type="button"
                                    className="w-full rounded-md font-medium uppercase tracking-widest text-2xs shadow-elevated bg-primary hover:bg-primary/90 text-primary-foreground transition-all hover:scale-[1.01] active:scale-[0.98]"
                                    onClick={handleGenerateVariants}
                                    disabled={isGenerating || availableAttributes.length === 0}
                                >
                                    <Wand2 className="h-3.5 w-3.5 mr-2" />
                                    {isGenerating ? "Procesando..." : !initialData?.id ? "Fijar Configuración" : "Generar variantes"}
                                </Button>

                                {!initialData?.id && (
                                    <div className="mt-4 p-3 bg-warning/10 border border-warning/20 rounded-md">
                                        <p className="text-3xs text-warning-text text-center font-bold uppercase tracking-tighter italic">
                                            * Las variantes se crearán automáticamente al guardar la ficha principal del producto.
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>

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
        </div>
    )
}
