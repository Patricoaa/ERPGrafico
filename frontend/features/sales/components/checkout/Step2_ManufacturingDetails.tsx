"use client"

import { useState, useMemo } from "react"
import { AdvancedManufacturingDrawer } from "../forms/AdvancedManufacturingDrawer"
import { EmptyState } from "@/components/shared"
import { type SaleOrderLine } from "../../types"
import { getMfgLineSubType, type ManufacturableLine } from "../../utils/mfgLine"
import { lineFulfillmentMode } from "@/lib/manufacturing-mode"
import { MfgLineCard } from "./MfgLineCard"

const NO_STAGES = { phases: { prepress: false, press: false, postpress: false } }

interface Step2_ManufacturingDetailsProps {
    orderLines: SaleOrderLine[]
    setOrderLines: (lines: SaleOrderLine[]) => void
    customer?: { name: string; tax_id?: string | null } | null
}

/**
 * Every manufacturable line (ADR-0204). Workshop lines must be configured; lines of products
 * that allow immediate fulfillment are delivered on the spot unless the seller adds stages
 * here, which sends them to the workshop.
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
        newLines[index] = { ...newLines[index], manufacturing_data: data }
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
    const advanced = editingLine ? getMfgLineSubType(editingLine) === 'ADVANCED' : false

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
                            allowsQuick={getMfgLineSubType(line) === 'EXPRESS'}
                            onConfigure={() => setEditingLineIndex(line.originalIndex)}
                            // Explicit "no stages": the product's default stages no longer apply.
                            onResetToQuick={() => setManufacturingData(line.originalIndex, NO_STAGES)}
                        />
                    ))}
                </div>
            )}

            {editingLine && (
                <AdvancedManufacturingDrawer
                    open={editingLineIndex !== null}
                    onOpenChange={(open) => !open && setEditingLineIndex(null)}
                    product={{
                        ...editingLine,
                        id: editingLine.id as number,
                        mfg_enable_prepress: editingLine.mfg_enable_prepress ?? advanced,
                        mfg_enable_press: editingLine.mfg_enable_press ?? advanced,
                        mfg_enable_postpress: editingLine.mfg_enable_postpress ?? advanced
                    }}
                    onConfirm={handleConfirmManufacturing}
                    customer={customer}
                />
            )}
        </div>
    )
}
