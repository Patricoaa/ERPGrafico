"use client"

import { useState, useEffect, useMemo } from "react"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"

import {
    CheckCircle2,
    ClipboardList,
    Package,
    RotateCcw,
    TrendingDown,
    TrendingUp,
    Info,
    Scale
} from "lucide-react"
import { Banner, Chip, FormGrid, FormStack, QuantityDisplay, LabeledInput, StepHeader } from "@/components/shared"
import { EditableCollection, initialEditableValues, type EditableRowValue } from "@/components/entity-view"
import { stockMatEditable, outsourcedMatEditable } from '../../entity-view/workOrderMaterial.entity'
import { useWizardStore } from "../WorkOrderWizardStore"

import type { WorkOrder, WorkOrderMaterial } from "../../types"

interface MaterialAdjustment {
    material_id: number
    actual_quantity: number
}

interface OutsourcedAdjustment {
    material_id: number
    actual_quantity?: number
    actual_unit_price?: number
}

interface RectificationStepProps {
    order: WorkOrder | null
    headerActions?: ReactNode
    onChange: (
        materialAdjustments: MaterialAdjustment[],
        producedQuantity: number | null,
        outsourcedAdjustments?: OutsourcedAdjustment[]
    ) => void
}

interface CostImpactPanelProps {
    materials: WorkOrderMaterial[]
    stockValues: EditableRowValue[]
    outsourcedValues: EditableRowValue[]
    actualProducedQty: string
    plannedProducedQty: string
    reportsProduced: boolean
}

function CostImpactPanel({
    materials, stockValues, outsourcedValues, actualProducedQty, plannedProducedQty, reportsProduced
}: CostImpactPanelProps) {
    const stockByKey = useMemo(() => new Map(stockValues.map(v => [v.key, v.values])), [stockValues])
    const outsourcedByKey = useMemo(() => new Map(outsourcedValues.map(v => [v.key, v.values])), [outsourcedValues])

    const plannedTotal = materials.reduce((sum, m) => {
        if (!m.is_outsourced) return sum + (m.planned_cost ?? m.total_cost ?? 0)
        return sum + (parseFloat(String(m.unit_price ?? 0)) * m.quantity_planned)
    }, 0)

    const actualTotal = materials.reduce((sum, m) => {
        if (!m.is_outsourced) {
            const vals = stockByKey.get(String(m.id))
            const qty = vals?.actualQty ?? m.quantity_planned
            const unitCost = (m.planned_cost ?? m.total_cost ?? 0) / (m.quantity_planned || 1)
            return sum + qty * unitCost
        }
        const vals = outsourcedByKey.get(String(m.id))
        const qty = vals?.actualQty ?? m.quantity_planned
        const price = vals?.actualPrice ?? (parseFloat(m.unit_price ?? "0") || 0)
        return sum + qty * price
    }, 0)

    const delta = actualTotal - plannedTotal
    const isIncrease = delta > 0

    const plannedQty = parseFloat(plannedProducedQty) || 1
    const actualQty = parseFloat(actualProducedQty) || plannedQty
    const plannedUnitCost = plannedTotal / plannedQty
    const actualUnitCost = actualTotal / actualQty
    const unitDelta = actualUnitCost - plannedUnitCost

    return (
        <div className="rounded-md border border-primary/20 bg-primary/5 p-4 space-y-3">
            <p className="text-xs font-bold uppercase tracking-widest text-primary flex items-center gap-2">
                <Info className="h-3.5 w-3.5" />
                Impacto de costos estimado
            </p>
            <div className="grid grid-cols-3 gap-3 text-center">
                <div className="space-y-0.5">
                    <p className="text-3xs text-muted-foreground uppercase font-bold">Costo planificado</p>
                    <p className="text-sm font-bold">${plannedTotal.toFixed(0)}</p>
                </div>
                <div className="space-y-0.5">
                    <p className="text-3xs text-muted-foreground uppercase font-bold">Costo real</p>
                    <p className={`text-sm font-bold ${isIncrease ? "text-destructive" : "text-success-text"}`}>
                        ${actualTotal.toFixed(0)}
                    </p>
                </div>
                <div className="space-y-0.5">
                    <p className="text-3xs text-muted-foreground uppercase font-bold">Δ Total</p>
                    <p className={`text-sm font-bold flex items-center justify-center gap-1 ${isIncrease ? "text-destructive" : "text-success-text"}`}>
                        {isIncrease ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                        {isIncrease ? '+' : ''}{delta.toFixed(0)}
                    </p>
                </div>
            </div>
            {reportsProduced && (
                <div className="border-t border-primary/10 pt-3 grid grid-cols-2 gap-3 text-center">
                    <div className="space-y-0.5">
                        <p className="text-3xs text-muted-foreground uppercase font-bold">Costo unit. planif.</p>
                        <p className="text-sm font-bold">${plannedUnitCost.toFixed(2)}</p>
                    </div>
                    <div className="space-y-0.5">
                        <p className="text-3xs text-muted-foreground uppercase font-bold">Costo unit. real</p>
                        <p className={`text-sm font-bold ${unitDelta > 0 ? "text-destructive" : "text-success-text"}`}>
                            ${actualUnitCost.toFixed(2)}
                            <span className="text-3xs ml-1">({unitDelta > 0 ? '+' : ''}{unitDelta.toFixed(2)})</span>
                        </p>
                    </div>
                </div>
            )}
        </div>
    )
}

/** Lays the values declared earlier over the planned ones, row by row. */
function restore(initial: EditableRowValue[], declared: { key: string; values: Record<string, number> }[]) {
    const byKey = new Map(declared.map(d => [d.key, d.values]))
    return initial.map(row => ({ ...row, values: { ...row.values, ...byKey.get(row.key) } }))
}

export function RectificationStep({ order, headerActions, onChange }: RectificationStepProps) {
    const materials = order?.materials || []
    const stockMaterials = materials.filter((m: WorkOrderMaterial) => !m.is_outsourced)
    const outsourcedMaterials = materials.filter((m: WorkOrderMaterial) => m.is_outsourced)

    // What was already declared in this session is what the screen shows again.
    const {
        rectificationAdjustments, rectificationOutsourcedAdjustments, rectificationProducedQty,
    } = useWizardStore()

    const [stockValues, setStockValues] = useState<EditableRowValue[]>(() =>
        restore(initialEditableValues(stockMatEditable, stockMaterials), rectificationAdjustments.map(a => (
            { key: String(a.material_id), values: { actualQty: a.actual_quantity } }
        )))
    )
    const [outsourcedValues, setOutsourcedValues] = useState<EditableRowValue[]>(() =>
        restore(initialEditableValues(outsourcedMatEditable, outsourcedMaterials), rectificationOutsourcedAdjustments.map(a => (
            { key: String(a.material_id), values: { actualQty: a.actual_quantity ?? 0, actualPrice: a.actual_unit_price ?? 0 } }
        )))
    )

    // A linked OT takes its quantity from the sale line, a manual one from its own data.
    const plannedProducedQty = order?.quantity != null ? String(order.quantity) : ""
    const reportsProduced = !!(order?.sale_line || order?.product_tracks_inventory)
    const [actualProducedQty, setActualProducedQty] = useState<string>(
        () => String(rectificationProducedQty ?? order?.actual_quantity_produced ?? plannedProducedQty)
    )

    // What is on screen is what gets sent, also before anything is touched.
    useEffect(() => {
        const adjustments: MaterialAdjustment[] = stockValues.map(v => ({
            material_id: Number(v.key),
            actual_quantity: v.values.actualQty ?? 0,
        }))
        const outsourcedAdj: OutsourcedAdjustment[] = outsourcedValues.map(v => ({
            material_id: Number(v.key),
            actual_quantity: v.values.actualQty ?? 0,
            actual_unit_price: v.values.actualPrice ?? 0,
        }))
        const producedQty = reportsProduced && actualProducedQty
            ? parseFloat(actualProducedQty) || null
            : null
        onChange(adjustments, producedQty, outsourcedAdj)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [stockValues, outsourcedValues, actualProducedQty])

    const hasMeaningfulChanges = useMemo(() => {
        const stockChanged = stockValues.some(v => {
            const row = stockMaterials.find(m => String(m.id) === v.key)
            return row && (v.values.actualQty ?? row.quantity_planned) !== row.quantity_planned
        })
        const outsourcedChanged = outsourcedValues.some(v => {
            const row = outsourcedMaterials.find(m => String(m.id) === v.key)
            if (!row) return false
            const plannedPrice = parseFloat(row.unit_price ?? "0") || 0
            return (v.values.actualQty ?? row.quantity_planned) !== row.quantity_planned
                || (v.values.actualPrice ?? plannedPrice) !== plannedPrice
        })
        const producedChanged = !!reportsProduced
            && parseFloat(actualProducedQty) !== parseFloat(plannedProducedQty)
        return stockChanged || outsourcedChanged || producedChanged
    }, [stockValues, outsourcedValues, stockMaterials, outsourcedMaterials, reportsProduced, actualProducedQty, plannedProducedQty])

    const resetAll = () => {
        setStockValues(initialEditableValues(stockMatEditable, stockMaterials))
        setOutsourcedValues(initialEditableValues(outsourcedMatEditable, outsourcedMaterials))
        if (reportsProduced) setActualProducedQty(plannedProducedQty)
    }

    return (
        <div className="space-y-6 p-1">
            <StepHeader
                title="Rectificación de Producción"
                description="Declare las cantidades reales consumidas. Esto ajustará los movimientos de inventario antes de finalizar."
                icon={ClipboardList}
                rightContent={
                    <div className="flex items-center gap-2">
                        {hasMeaningfulChanges && (
                            <Button variant="ghost" size="sm" onClick={resetAll} className="shrink-0 text-muted-foreground hover:text-foreground">
                                <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                                Restablecer
                            </Button>
                        )}
                        {headerActions}
                    </div>
                }
            />

            {hasMeaningfulChanges && (
                <Banner tone="warning">
                    Las cantidades han sido modificadas. Al finalizar, se crearán movimientos de inventario compensatorios y se recalcularán los costos de producción.
                </Banner>
            )}

            {hasMeaningfulChanges && (
                <CostImpactPanel
                    materials={materials}
                    stockValues={stockValues}
                    outsourcedValues={outsourcedValues}
                    actualProducedQty={actualProducedQty}
                    plannedProducedQty={plannedProducedQty}
                    reportsProduced={!!reportsProduced}
                />
            )}

            {/* Stock Materials */}
            {stockMaterials.length > 0 ? (
                <div>
                    <div className="flex items-center gap-2 mb-3">
                        <Package className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm font-medium text-foreground">Materiales de Stock</span>
                        <Chip size="xs">{stockMaterials.length}</Chip>
                    </div>
                    <EditableCollection
                        definition={stockMatEditable}
                        rows={stockMaterials}
                        value={stockValues}
                        onChange={setStockValues}
                        label="Materiales de stock a rectificar"
                    />
                </div>
            ) : (
                <Banner tone="neutral" icon={Info}>
                    Esta OT no tiene materiales de stock a rectificar.
                </Banner>
            )}

            {/* Outsourced Materials */}
            {outsourcedMaterials.length > 0 && (
                <div>
                    <div className="flex items-center gap-2 mb-3">
                        <Package className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm font-medium text-foreground">Servicios Tercerizados</span>
                        <Chip size="xs">{outsourcedMaterials.length}</Chip>
                    </div>
                    <EditableCollection
                        definition={outsourcedMatEditable}
                        rows={outsourcedMaterials}
                        value={outsourcedValues}
                        onChange={setOutsourcedValues}
                        label="Servicios tercerizados a rectificar"
                    />
                </div>
            )}

            {/* Produced Quantity (only for manual OTs with inventory tracking) */}
            {reportsProduced && (
                <div className="surface-panel p-4">
                    <FormStack>
                        <div className="flex items-center gap-2">
                            <Scale className="h-4 w-4 text-primary" />
                            <span className="text-sm font-semibold text-foreground">Cantidad Real Producida</span>
                        </div>

                        <FormGrid>
                            <FormGrid.Item span={2}>
                                <p className="text-xs text-muted-foreground mb-1.5">Cantidad planificada</p>
                                <div className="text-lg font-semibold text-foreground flex items-center">
                                    <QuantityDisplay value={plannedProducedQty} decimals={4} inline />
                                    <span className="text-sm text-muted-foreground ml-1.5">{order?.uom_name || "un."}</span>
                                </div>
                            </FormGrid.Item>
                            <FormGrid.Item span={2}>
                                <LabeledInput
                                    label="Cantidad real producida"
                                    type="number"
                                    min="0.001"
                                    step="any"
                                    value={actualProducedQty}
                                    onChange={e => setActualProducedQty(e.target.value)}
                                    placeholder="Ej: 95"
                                    containerClassName={
                                        parseFloat(actualProducedQty) !== parseFloat(plannedProducedQty)
                                            ? "[&_fieldset]:border-warning [&_legend]:text-warning-text"
                                            : undefined
                                    }
                                />
                            </FormGrid.Item>
                        </FormGrid>

                        {order?.product_tracks_inventory && parseFloat(actualProducedQty) !== parseFloat(plannedProducedQty) && actualProducedQty !== "" && (
                            <Banner tone="warning">
                                El cambio en la cantidad producida recalculará el <strong>Costo Promedio Ponderado (WAC)</strong> del producto terminado en inventario.
                            </Banner>
                        )}
                        {order?.sale_line && parseFloat(actualProducedQty) < parseFloat(plannedProducedQty) && (
                            <Banner tone="warning">
                                Al cliente solo se le podrá despachar lo producido; la diferencia quedará pendiente en la venta.
                            </Banner>
                        )}
                    </FormStack>
                </div>
            )}

            {!hasMeaningfulChanges && stockMaterials.length > 0 && (
                <div className="flex items-center justify-center gap-2 py-3 text-sm text-success-text font-medium">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Todo producido según lo planificado. Puede finalizar sin cambios.</span>
                </div>
            )}
        </div>
    )
}
