/* eslint-disable no-restricted-syntax */
"use client"

import { type UoM, type Product } from "@/types/entities"
import { ActionConfirmModal, FormLineItemsTable, FormStack, Badge, Section, fadeInClass } from '@/components/shared'
import { FormField } from "@/components/ui/form"

import { Button } from "@/components/ui/button"
import {TableRow, TableBody, TableCell} from "@/components/ui/table"
import {Package, Layers, Clock, Settings2, Monitor, Printer, Scissors, Trash2, Warehouse} from "lucide-react"
import { type UseFormReturn } from "react-hook-form"
import { type ProductFormValues } from "./schema"
import { type ProductInitialData } from "@/types/forms"
import { cn } from "@/lib/utils"
import { Switch } from "@/components/ui/switch"

import { VariantBomsSection } from "./VariantBomsSection"
import { VariantSharedPanel } from "./VariantSharedPanel"
import { useBOMs } from "../../hooks/useBOMs"
import type { BOM, ProductMinimal } from "@/features/production"
import { useState, lazy, Suspense } from "react"
import { Edit } from "lucide-react"
import { getDomainConceptTitle } from "@/lib/entity-registry"

// Carga bajo demanda: evita un import en ejecución contra el orden de features (ADR-0180).
const BOMDrawer = lazy(() =>
    import("@/features/production").then((m) => ({ default: m.BOMDrawer })),
)

interface ProductManufacturingTabProps {
    form: UseFormReturn<ProductFormValues>
    initialData?: ProductInitialData
    products: Product[]
    uoms: UoM[]
    variantMode?: boolean
    disabled?: boolean
}

export function ProductManufacturingTab({ form, initialData, disabled = false }: ProductManufacturingTabProps) {
    const { boms, isBOMsLoading, refetch, deleteBom, toggleActive } = useBOMs({ product_id: initialData?.id })
    const [isBomModalOpen, setIsBomModalOpen] = useState(false)
    const [bomToEdit, setBomToEdit] = useState<BOM | undefined>(undefined)
    const [confirmDeleteBomId, setConfirmDeleteBomId] = useState<number | undefined>(undefined)

    const hasBom = form.watch("has_bom")
    const isExpress = form.watch("allows_immediate_delivery")
    const hasVariants = form.watch("has_variants")
    const templateId = Number(form.watch("parent_template")) || null
    const sharedDisabled = disabled || templateId !== null
    // Una variante nace sin LdM: aunque sea de entrega inmediata debe poder habilitarla aquí.
    const requiresBom = isExpress && !hasVariants && templateId === null
    // Una plantilla fabricable con variantes lista su LdM modelo y las de sus variantes en una sola tabla (#851).
    const variantBoms = hasVariants && !!initialData?.id && initialData.product_type === "MANUFACTURABLE"

    return (
        <div className={fadeInClass({ duration: 500 })}>
            <FormStack level="sections">
                <Section title="Ajustes de producción" icon={Settings2}>
                    <FormField
                        control={form.control}
                        name="allows_immediate_delivery"
                        render={({ field }) => (
                            <Section.Row
                                leading={<Clock className="h-4 w-4 text-muted-foreground" aria-hidden />}
                                title="Permite entrega inmediata"
                                description="La venta se entrega al momento: la OT se crea y se cierra sola si la línea no pide etapas. Con etapas, va al taller."
                                control={
                                    <Switch
                                        aria-label="Permite entrega inmediata"
                                        checked={field.value}
                                        disabled={sharedDisabled}
                                        onCheckedChange={(allows) => {
                                            // ADR-0204: a permission, not a mode; each sale line decides.
                                            const patch = allows
                                                ? { allows_immediate_delivery: true, has_bom: true, track_inventory: false }
                                                : { allows_immediate_delivery: false }
                                            Object.entries(patch).forEach(([k, v]) => {
                                                const key = k as keyof ProductFormValues
                                                if (form.getValues(key) !== v) {
                                                    form.setValue(key, v, { shouldDirty: true })
                                                }
                                            })
                                        }}
                                    />
                                }
                            />
                        )}
                    />

                    {!isExpress && (
                        <FormField
                            control={form.control}
                            name="track_inventory"
                            render={({ field }) => (
                                <Section.Row
                                    leading={<Warehouse className="h-4 w-4 text-muted-foreground" aria-hidden />}
                                    title="Seguimiento de inventario"
                                    description="El producto terminado acumula stock al finalizar cada OT."
                                    control={
                                        <Switch
                                            aria-label="Seguimiento de inventario"
                                            checked={field.value}
                                            disabled={sharedDisabled}
                                            onCheckedChange={(val) => form.setValue("track_inventory", val, { shouldDirty: true, shouldValidate: false })}
                                        />
                                    }
                                />
                            )}
                        />
                    )}
                </Section>

                <Section title="Etapas de fabricación" icon={Layers}>
                    {templateId !== null && <VariantSharedPanel templateId={templateId} what="Las etapas y los ajustes de producción" />}
                    {isExpress && (
                        <Section.Note>
                            Con alguna etapa activa, las ventas irán al taller salvo que se desactiven al vender.
                        </Section.Note>
                    )}
                    {([
                        { name: "mfg_enable_prepress", label: "Pre-Impresión", icon: Monitor },
                        { name: "mfg_enable_press", label: "Impresión", icon: Printer },
                        { name: "mfg_enable_postpress", label: "Post-Impresión", icon: Scissors }
                    ] as const).map((stage) => (
                        <FormField
                            key={stage.name}
                            control={form.control}
                            name={stage.name}
                            render={({ field }) => (
                                <Section.Row
                                    leading={<stage.icon className="h-4 w-4 text-muted-foreground" aria-hidden />}
                                    title={stage.label}
                                    control={
                                        <Switch
                                            aria-label={stage.label}
                                            checked={field.value}
                                            disabled={sharedDisabled}
                                            onCheckedChange={(val) => form.setValue(stage.name, val, { shouldDirty: true, shouldValidate: false })}
                                        />
                                    }
                                />
                            )}
                        />
                    ))}
                </Section>

                <div className="space-y-4">
                    <Section title="Lista de materiales (LdM)" icon={Package}>
                        <FormField
                            control={form.control}
                            name="has_bom"
                            render={({ field }) => (
                                <Section.Row
                                    title={`Habilitar ${getDomainConceptTitle('ldm')} de fabricación`}
                                    description={isExpress && !hasVariants ? "Requerida para la entrega inmediata." : "Los materiales que consume cada OT."}
                                    control={
                                        <Switch
                                            aria-label={`Habilitar ${getDomainConceptTitle('ldm')} de fabricación`}
                                            checked={field.value}
                                            disabled={disabled || requiresBom}
                                            onCheckedChange={(val) => form.setValue("has_bom", val, { shouldDirty: true, shouldValidate: false })}
                                        />
                                    }
                                />
                            )}
                        />
                    </Section>

                    {hasBom && !variantBoms && (
                    <div className={cn("space-y-4", fadeInClass({ from: "bottom", distance: 4, duration: 600 }))}>
                        {/* Contextual note for templates with variants */}


                        {!initialData?.id ? (
                            <div className="surface-panel p-12 flex flex-col items-center justify-center text-center border-2 border-dashed border-border/50">
                                <Package className="h-10 w-10 text-muted-foreground/30 mb-3" />
                                <h3 className="text-sm font-semibold mb-1">Producto no guardado</h3>
                                <p className="text-xs text-muted-foreground max-w-sm">
                                    Debe guardar el producto primero antes de poder gestionar las Listas de Materiales.
                                </p>
                            </div>
                        ) : (
                            <FormLineItemsTable

                                onAdd={() => {
                                    setBomToEdit(undefined)
                                    setIsBomModalOpen(true)
                                }}
                                addButtonText={`Nueva ${getDomainConceptTitle('ldm')}`}
                                columns={[
                                    { header: "Nombre de la LdM", width: "w-1/2", align: "left" },
                                    { header: "Componentes", width: "w-1/4", align: "center" },
                                    { header: "Vigente", width: "w-24", align: "center" },
                                    { header: "", width: "w-16" },
                                ]}
                            >
                                <TableBody>
                                    {isBOMsLoading ? (
                                        <TableRow>
                                            <TableCell colSpan={4} className="text-center py-8 text-muted-foreground text-xs italic">
                                                Cargando LdM...
                                            </TableCell>
                                        </TableRow>
                                    ) : boms.map((bom) => (
                                        <TableRow key={bom.id} className="hover:bg-primary/5 transition-colors">
                                            <TableCell className="p-3 align-middle font-medium text-xs">
                                                {bom.name}
                                            </TableCell>
                                            <TableCell className="p-3 align-middle text-center">
                                                <Badge intent="neutral" size="sm" className="font-mono">
                                                    {bom.lines?.length || 0} items
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="p-3 align-middle text-center">
                                                <div className="flex justify-center">
                                                    <Switch
                                                        checked={bom.active}
                                                        disabled={bom.active}
                                                        onCheckedChange={(checked) => {
                                                            if (checked && bom.id != null) {
                                                                toggleActive(bom.id)
                                                            }
                                                        }}
                                                    />
                                                </div>
                                            </TableCell>
                                            <TableCell className="p-3 align-middle text-right">
                                                <div className="flex items-center justify-end gap-1">
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-control-sm w-8 text-muted-foreground hover:text-primary hover:bg-primary/10"
                                                        onClick={() => {
                                                            setBomToEdit(bom)
                                                            setIsBomModalOpen(true)
                                                        }}
                                                    >
                                                        <Edit className="h-4 w-4" />
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-control-sm w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                                        onClick={() => bom.id != null && setConfirmDeleteBomId(bom.id)}
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                    {!isBOMsLoading && boms.length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan={4} className="text-center py-8 text-muted-foreground text-xs italic">
                                                No hay LdM configuradas. Haga clic en &quot;Nueva {getDomainConceptTitle('ldm')}&quot;.
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </FormLineItemsTable>
                        )}
                    </div>
                    )}
                                            {hasVariants && (
                            <Section.Note>
                                Esta LdM es del <strong>producto plantilla</strong> y sirve para copiarla.
                                Cada variante usa la suya{isExpress ? ", y sin ella no se puede vender" : ""}.
                            </Section.Note>
                        )}
                </div>

                {variantBoms && initialData?.id && (
                    <VariantBomsSection template={{ id: initialData.id, name: initialData.name ?? "" }} templateProduct={initialData as ProductMinimal} disabled={disabled} />
                )}

                {isBomModalOpen && (
                    <Suspense fallback={null}>
                        <BOMDrawer
                            open={isBomModalOpen}
                            onOpenChange={setIsBomModalOpen}
                            product={initialData as ProductMinimal}
                            bomToEdit={bomToEdit}
                            onSuccess={() => refetch()}
                        />
                    </Suspense>
                )}

                <ActionConfirmModal
                    open={confirmDeleteBomId !== undefined}
                    onOpenChange={(open) => { if (!open) setConfirmDeleteBomId(undefined) }}
                    onConfirm={async () => {
                        if (confirmDeleteBomId !== undefined) {
                            await deleteBom(confirmDeleteBomId)
                        }
                    }}
                    title="Eliminar LdM"
                    description="¿Eliminar esta LdM? Esta acción no se puede deshacer."
                    variant="destructive"
                    confirmText="Eliminar"
                />
            </FormStack>
        </div>
    )
}
