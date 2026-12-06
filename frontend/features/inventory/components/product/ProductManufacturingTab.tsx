/* eslint-disable no-restricted-syntax */
"use client"

import { type UoM, type Product } from "@/types/entities"
import { ActionConfirmModal, Banner, FormLineItemsTable, FormStack, LabeledSeparator, LabeledSwitch, FormSelectionGroup, Badge, Section, fadeInClass } from '@/components/shared'
import { FormField } from "@/components/ui/form"

import { Button } from "@/components/ui/button"
import {TableRow, TableBody, TableCell} from "@/components/ui/table"
import {Package, Layers, Clock, Settings2, Monitor, Printer, Scissors, Trash2, Factory, Warehouse} from "lucide-react"
import { type UseFormReturn } from "react-hook-form"
import { type ProductFormValues } from "./schema"
import { type ProductInitialData } from "@/types/forms"
import { cn } from "@/lib/utils"
import { Switch } from "@/components/ui/switch"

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
    const requiresAdvancedmfg = form.watch("requires_advanced_manufacturing")
    const isExpress = form.watch("mfg_auto_finalize")
    const hasVariants = form.watch("has_variants")
    const productionMode = isExpress ? "express" : "advanced"

    return (
        <div className={fadeInClass({ duration: 500 })}>
            <FormStack level="sections">
                <FormStack>
                    <Section.Header title="Ajustes de Producción" icon={Settings2} />

                    <FormSelectionGroup
                        mode="single"
                        label="Modo de Producción"
                        icon={<Factory className="h-4 w-4" />}
                        columns={2}
                        disabled={disabled}
                        value={productionMode}
                        onChange={(value) => {
                            if (value === "express") {
                                const patch = {
                                    has_bom: true,
                                    requires_advanced_manufacturing: false,
                                    mfg_auto_finalize: true,
                                    track_inventory: false,
                                };
                                Object.entries(patch).forEach(([k, v]) => {
                                    const key = k as keyof ProductFormValues;
                                    if (form.getValues(key) !== v) {
                                        form.setValue(key, v, { shouldDirty: true });
                                    }
                                });
                            } else if (value === "advanced") {
                                const patch = {
                                    has_bom: true,
                                    requires_advanced_manufacturing: true,
                                    mfg_auto_finalize: false,
                                };
                                Object.entries(patch).forEach(([k, v]) => {
                                    const key = k as keyof ProductFormValues;
                                    if (form.getValues(key) !== v) {
                                        form.setValue(key, v, { shouldDirty: true });
                                    }
                                });
                            }
                        }}
                        items={[
                            { value: "express", label: "Express", description: "Auto-cierre", icon: <Clock className="h-5 w-5" aria-hidden /> },
                            { value: "advanced", label: "Avanzado", description: "Wizard Etapas", icon: <Layers className="h-5 w-5" aria-hidden /> },
                        ]}
                    />


                    {!isExpress && (
                        <FormField
                            control={form.control}
                            name="track_inventory"
                            render={({ field }) => (
                                <LabeledSwitch
                                    label="Seguimiento de Inventario"
                                    description="El producto terminado acumula stock al finalizar cada OT."
                                    checked={field.value}
                                    onCheckedChange={(val) => {
                                        form.setValue("track_inventory", val, { shouldDirty: true, shouldValidate: false })
                                    }}
                                    disabled={disabled}
                                    color="info"
                                    icon={<Warehouse className="h-4 w-4" />}
                                />
                            )}
                        />
                    )}

                    <FormField
                        control={form.control}
                        name="has_bom"
                        render={({ field }) => (
                            <LabeledSwitch
                                label={getDomainConceptTitle('ldm')}
                                description={isExpress && !hasVariants ? "Requerido para modo Express." : "Habilitar LdM de fabricación."}
                                checked={field.value}
                                onCheckedChange={(val) => {
                                    form.setValue("has_bom", val, { shouldDirty: true, shouldValidate: false })
                                }}
                                disabled={isExpress && !hasVariants}
                                color="info"
                                icon={<Package className="h-4 w-4" />}
                                className="h-full"
                            />
                        )}
                    />

                    <div
                        className={cn(
                            fadeInClass({ from: "top", duration: 300 }),
                            !requiresAdvancedmfg && "hidden"
                        )}
                    >
                        <FormStack>
                            <LabeledSeparator
                                label="Etapas de Flujo Requeridas"
                                icon={<Layers className="h-3 w-3" />}
                            />

                            <FormStack>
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
                                            <LabeledSwitch
                                                label={stage.label}
                                                checked={field.value}
                                                onCheckedChange={(val) => {
                                                    form.setValue(stage.name, val, { shouldDirty: true, shouldValidate: false })
                                                }}
                                                icon={<stage.icon className="h-4 w-4" />}
                                            />
                                        )}
                                    />
                                ))}
                            </FormStack>
                        </FormStack>
                    </div>
                </FormStack>

                {hasBom && (
                    <div className={cn("space-y-4", fadeInClass({ from: "bottom", distance: 4, duration: 600 }))}>
                        <Section.Header spaced title="Lista de materiales (LdM)" icon={Layers} />

                        {/* Contextual note for templates with variants */}
                        {hasVariants && (
                            <Banner tone="info" className="mb-4">
                                Esta LdM aplica al <strong>producto plantilla</strong>.
                                Para gestionar las LdM de las variantes, use <strong>&quot;Clonar LdM&quot;</strong> en el Tab Variantes.
                            </Banner>
                        )}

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
                                    { header: "Activa", width: "w-24", align: "center" },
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
