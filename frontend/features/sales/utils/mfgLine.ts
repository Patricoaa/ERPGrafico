// types / helpers for manufacturing lines in the POS checkout
// extracted from mfgDetailLine.entity.tsx so the step doesn't depend on entity-view

import type { SaleOrderLine } from "../types"
import { manufacturingModeOf, type ManufacturingMode } from "@/lib/manufacturing-mode"

export interface ManufacturableLine extends SaleOrderLine {
    originalIndex: number
}

/** Manufacturing mode of the line, or `null` when it is not manufacturable (#402: no "Simple"). */
export function getMfgLineSubType(line: SaleOrderLine): ManufacturingMode | null {
    return manufacturingModeOf(line)
}