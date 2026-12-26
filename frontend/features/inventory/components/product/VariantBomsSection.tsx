"use client"

import { lazy, Suspense, useMemo, useState } from "react"
import { Archive, Copy, ListChecks, Pencil, Plus, Trash2 } from "lucide-react"
import { Collection, useEntityCollection } from "@/components/entity-view"
import { Banner, DataCell, FormStack, Section, SkeletonShell } from "@/components/shared"
import { Button } from "@/components/ui/button"
import type { ProductMinimal } from "@/features/production"
import { useVariants } from "@/hooks/useVariants"
import type { Product } from "@/types/entities"
import { variantBomEntity, variantBomViews, type VariantBomRow } from "../../entity-view/variantBom.entity"
import { useCopyBom } from "../../hooks/useCopyBom"
import { useVariantBoms } from "../../hooks/useVariantBoms"
import type { BOM } from "@/features/production"
import { BomRemovalModal, type BomRemoval } from "./BomRemovalModal"
import { BomVersionsPanel } from "./BomVersionsPanel"
import { CopyBomPanel } from "./CopyBomPanel"

// Carga bajo demanda: evita un import en ejecución contra el orden de features (ADR-0180).
const BOMDrawer = lazy(() =>
    import("@/features/production").then((m) => ({ default: m.BOMDrawer })),
)

interface VariantBomsSectionProps {
    template: { id: number; name: string }
    /** La plantilla como producto, para editar su LdM modelo. */
    templateProduct?: ProductMinimal
    disabled?: boolean
}

/**
 * Lista de materiales de la plantilla y de cada variante en una sola tabla (#851): el modelo de la
 * plantilla primero, después cada variante con sus versiones. Crear, editar, archivar, eliminar, elegir la
 * vigente o copiar una LdM a las elegidas. No espera a «Guardar»: cada cambio se guarda al hacerlo.
 */
export function VariantBomsSection({ template, templateProduct, disabled }: VariantBomsSectionProps) {
    const { variants: listed, isLoading } = useVariants({ productId: template.id })
    const { bomOf, versionsOf, isLoading: loadingBoms, isError, refresh, activate, archive, remove } = useVariantBoms(template.id)
    const { copyBom } = useCopyBom(template.id)
    const [removal, setRemoval] = useState<BomRemoval | null>(null)
    const [selected, setSelected] = useState<Record<string, boolean>>({})
    const [editing, setEditing] = useState<VariantBomRow | null>(null)

    const rows = useMemo(() => [
        { id: template.id, name: "Modelo de la plantilla", bom: bomOf.get(template.id), required: false, model: true, versions: versionsOf.get(template.id) ?? [] } satisfies VariantBomRow,
        ...(listed as Product[]).map((v): VariantBomRow => ({
            id: v.id, name: v.variant_display_name || v.name, bom: bomOf.get(v.id), required: v.allows_immediate_delivery === true, versions: versionsOf.get(v.id) ?? [],
        })),
    ], [listed, bomOf, versionsOf, template.id])
    const variantRows = rows.filter((r) => !r.model)
    const selection = useMemo(() => ({ state: selected, onChange: setSelected }), [selected])
    const collection = useEntityCollection(variantBomEntity, { rows, rowCount: rows.length }, { pagination: { mode: "none" }, selection })
    const editedProduct = useMemo(
        () => (editing?.model
            ? templateProduct ?? ({ id: template.id, name: template.name } as ProductMinimal)
            : (listed as Product[]).find((v) => v.id === editing?.id) as ProductMinimal | undefined),
        [listed, editing, templateProduct, template],
    )

    if (isLoading || loadingBoms) return <SkeletonShell isLoading ariaLabel="Cargando LdM de las variantes" />
    if (isError) return <Banner tone="destructive">No se pudieron cargar las LdM de las variantes. Cierre la ficha y vuelva a abrirla.</Banner>

    const missing = variantRows.filter((r) => !r.bom)
    const targets = variantRows.filter((r) => selected[String(r.id)])
    /** Abre el editor con una LdM de la fila; sin ella, para crear una nueva. */
    const open = (row: VariantBomRow, bom?: BOM) => setEditing({ ...row, bom })

    return (
        <FormStack>
            <Section.Header
                title="Lista de materiales"
                count={missing.length > 0 ? `${missing.length} sin LdM` : undefined}
                description="Se guardan al momento, sin esperar a guardar la ficha."
                actions={missing.length > 0 && !disabled ? (
                    <Section.Action text="Elegir las que faltan" icon={ListChecks} variant="outline"
                        onClick={() => setSelected(Object.fromEntries(missing.map((r) => [String(r.id), true])))} />
                ) : undefined}
            />
            <Collection.Root
                collection={collection}
                selection={disabled ? undefined : "bulk"}
                onOpen={disabled ? undefined : (r) => open(r, r.bom)}
                actions={disabled ? undefined : (r) => (
                    <DataCell.ActionGroup>
                        {r.versions && r.versions.length > 0 && (
                            <BomVersionsPanel
                                name={r.name}
                                versions={r.versions}
                                onActivate={(bom) => { if (bom.id != null && !bom.active) void activate(bom.id) }}
                                onEdit={(bom) => open(r, bom)}
                                onDelete={(bom) => setRemoval({ action: "delete", bom })}
                                onCreate={() => open(r)}
                            />
                        )}
                        {!r.model && !r.bom && bomOf.has(template.id) && (
                            <Button type="button" variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); copyBom({ variant_ids: [r.id], source_variant: null, replace: false }) }}>
                                <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden />Copiar modelo
                            </Button>
                        )}
                        <DataCell.Action
                            icon={r.bom ? Pencil : Plus}
                            title={`${r.bom ? "Editar" : "Crear"} LdM de ${r.name}`}
                            onClick={(e) => { e.stopPropagation(); open(r, r.bom) }}
                        />
                        {r.bom && (
                            <>
                                <DataCell.Action icon={Archive} title={`Archivar LdM de ${r.name}`} onClick={(e) => { e.stopPropagation(); if (r.bom) setRemoval({ action: "archive", bom: r.bom }) }} />
                                <DataCell.Action icon={Trash2} title={`Eliminar LdM de ${r.name}`} onClick={(e) => { e.stopPropagation(); if (r.bom) setRemoval({ action: "delete", bom: r.bom }) }} />
                            </>
                        )}
                    </DataCell.ActionGroup>
                )}
                label="LdM vigente de cada variante"
            >
                <Collection.View
                    table={variantBomViews.table}
                    emptyTitle="Sin variantes"
                    emptyDescription="Este producto aún no tiene variantes activas."
                />
            </Collection.Root>
            {targets.length > 0 && !disabled && (
                <CopyBomPanel template={template} templateHasBom={bomOf.has(template.id)} variants={variantRows} targets={targets} onCopied={() => setSelected({})} />
            )}
            <BomRemovalModal removal={removal} onClose={() => setRemoval(null)} onArchive={archive} onDelete={remove} />
            {editing && editedProduct && (
                <Suspense fallback={null}>
                    <BOMDrawer
                        open
                        onOpenChange={(open) => { if (!open) setEditing(null) }}
                        product={editedProduct}
                        bomToEdit={editing.bom}
                        onSuccess={refresh}
                    />
                </Suspense>
            )}
        </FormStack>
    )
}
