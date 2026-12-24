"use client"

import { lazy, Suspense, useMemo, useState } from "react"
import { ListChecks, Pencil, Plus } from "lucide-react"
import { Collection, useEntityCollection } from "@/components/entity-view"
import { Banner, DataCell, FormStack, Section, SkeletonShell } from "@/components/shared"
import type { ProductMinimal } from "@/features/production"
import { useVariants } from "@/hooks/useVariants"
import type { Product } from "@/types/entities"
import { variantBomEntity, variantBomViews, type VariantBomRow } from "../../entity-view/variantBom.entity"
import { useVariantBoms } from "../../hooks/useVariantBoms"
import { CopyBomPanel } from "./CopyBomPanel"

// Carga bajo demanda: evita un import en ejecución contra el orden de features (ADR-0180).
const BOMDrawer = lazy(() =>
    import("@/features/production").then((m) => ({ default: m.BOMDrawer })),
)

interface VariantBomsSectionProps {
    template: { id: number; name: string }
    disabled?: boolean
}

/**
 * LdM vigente de cada variante en la ficha de su plantilla (#851): crear, editar o copiar una LdM a las
 * elegidas. No espera a «Guardar»: cada cambio se guarda al hacerlo.
 */
export function VariantBomsSection({ template, disabled }: VariantBomsSectionProps) {
    const { variants: listed, isLoading } = useVariants({ productId: template.id })
    const { bomOf, isLoading: loadingBoms, isError, refresh } = useVariantBoms(template.id)
    const [selected, setSelected] = useState<Record<string, boolean>>({})
    const [editing, setEditing] = useState<VariantBomRow | null>(null)

    const rows = useMemo(() => (listed as Product[]).map((v): VariantBomRow => ({
        id: v.id, name: v.name, bom: bomOf.get(v.id), required: v.allows_immediate_delivery === true,
    })), [listed, bomOf])
    const selection = useMemo(() => ({ state: selected, onChange: setSelected }), [selected])
    const collection = useEntityCollection(variantBomEntity, { rows, rowCount: rows.length }, { pagination: { mode: "none" }, selection })
    const editedProduct = useMemo(
        () => (listed as Product[]).find((v) => v.id === editing?.id) as ProductMinimal | undefined,
        [listed, editing],
    )

    if (isLoading || loadingBoms) return <SkeletonShell isLoading ariaLabel="Cargando LdM de las variantes" />
    if (isError) return <Banner tone="destructive">No se pudieron cargar las LdM de las variantes. Cierre la ficha y vuelva a abrirla.</Banner>

    const missing = rows.filter((r) => !r.bom)
    const targets = rows.filter((r) => selected[String(r.id)])

    return (
        <FormStack>
            <Section.Header
                title="LdM de cada variante"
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
                onOpen={disabled ? undefined : setEditing}
                actions={disabled ? undefined : (r) => (
                    <DataCell.ActionGroup>
                        <DataCell.Action
                            icon={r.bom ? Pencil : Plus}
                            title={`${r.bom ? "Editar" : "Crear"} LdM de ${r.name}`}
                            onClick={(e) => { e.stopPropagation(); setEditing(r) }}
                        />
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
                <CopyBomPanel template={template} templateHasBom={bomOf.has(template.id)} variants={rows} targets={targets} onCopied={() => setSelected({})} />
            )}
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
