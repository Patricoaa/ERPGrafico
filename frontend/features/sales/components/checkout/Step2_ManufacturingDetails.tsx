"use client"

import { useState, useMemo } from "react"
import { AdvancedManufacturingDrawer } from "../forms/AdvancedManufacturingDrawer"
import { EmptyState } from "@/components/shared"
import { type SaleOrderLine } from "../../types"
import { getMfgLineSubType, type ManufacturableLine } from "../../utils/mfgLine"
import { lineFulfillmentMode, type FulfillmentMode } from "@/lib/manufacturing-mode"
import { MfgLineCard } from "./MfgLineCard"

const NO_STAGES = { phases: { prepress: false, press: false, postpress: false } }

/** The mode a line falls back to without specs of its own, when that is not the workshop. */
function fallbackMode(line: SaleOrderLine): Exclude<FulfillmentMode, "WORKSHOP"> | null {
    const subType = getMfgLineSubType(line)
    if (subType === 'EXPRESS') return 'QUICK'
    if (subType === 'ADVANCED' && line.track_inventory) return 'STOCK'
    return null
}

interface Step2_ManufacturingDetailsProps {
    orderLines: SaleOrderLine[]
    setOrderLines: (lines: SaleOrderLine[]) => void
    customer?: { name: string; tax_id?: string | null } | null
}

/**
 * Every manufacturable line (ADR-0204). Workshop lines must be configured. Lines of products
 * that allow immediate fulfillment are delivered on the spot, and lines of stocked products
 * ship from the warehouse, unless the seller adds specs here, which sends them to the workshop.
 */
export function Step2_ManufacturingDetails({ orderLines, setOrderLines, customer }: Step2_ManufacturingDetailsProps) {
    const [editingLineIndex, setEditingLineIndex] = useState<number | null>(null)

    const manufacturableLines: ManufacturableLine[] = useMemo(() =>
        orderLines
            .map((line, index) => ({ ...line, originalIndex: index }))
            .filter(line => getMfgLineSubType(line) !== null),
        [orderLines]
    )

    const setManufacturingData = (index: number, data: Record<string, unknown> | undefined) => {
        const newLines = [...orderLines]
        // The checkout only edits drafts: drop the server's resolved mode so the line is
        // resolved again from its new data (ADR-0204).
        newLines[index] = { ...newLines[index], manufacturing_data: data, fulfillment_mode: null }
        setOrderLines(newLines)
    }

    const handleConfirmManufacturing = (data: Record<string, unknown>) => {
        if (editingLineIndex === null) return
        setManufacturingData(editingLineIndex, data)
        setEditingLineIndex(null)
    }

    const editingLine = editingLineIndex !== null ? orderLines[editingLineIndex] : null
    // Advanced products open every stage when they declare none; the others open with their
    // own default stages, so the drawer starts from what the line would get.
    const drawerProduct = useMemo(() => {
        if (!editingLine) return null
        const advanced = getMfgLineSubType(editingLine) === 'ADVANCED'
        return {
            ...editingLine,
            id: editingLine.id as number,
            mfg_enable_prepress: editingLine.mfg_enable_prepress ?? advanced,
            mfg_enable_press: editingLine.mfg_enable_press ?? advanced,
            mfg_enable_postpress: editingLine.mfg_enable_postpress ?? advanced,
        }
    }, [editingLine])

    return (
        <div className="space-y-6">
            {manufacturableLines.length === 0 ? (
                <EmptyState
                    context="production"
                    variant="compact"
                    title="Sin configuración de fabricación"
                    description="Esta orden no tiene productos fabricables."
                />
            ) : (
                <div className="flex flex-col gap-3">
                    {manufacturableLines.map((line) => (
                        <MfgLineCard
                            key={line.originalIndex}
                            line={line}
                            mode={lineFulfillmentMode(line) ?? 'WORKSHOP'}
                            fallback={fallbackMode(line)}
                            onConfigure={() => setEditingLineIndex(line.originalIndex)}
                            // QUICK: explicit "no stages", so the product's default stages no
                            // longer apply. STOCK: no specs of its own.
                            onReset={() => setManufacturingData(
                                line.originalIndex,
                                fallbackMode(line) === 'QUICK' ? NO_STAGES : undefined,
                            )}
                        />
                    ))}
                </div>
            )}

            {drawerProduct && (
                <AdvancedManufacturingDrawer
                    open={editingLineIndex !== null}
                    onOpenChange={(open) => !open && setEditingLineIndex(null)}
                    product={drawerProduct}
                    onConfirm={handleConfirmManufacturing}
                    customer={customer}
                />
            )}
        </div>
    )
}
