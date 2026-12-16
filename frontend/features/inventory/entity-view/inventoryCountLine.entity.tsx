"use client"

import { DataCell, QuantityDisplay } from "@/components/shared"
import { defineEditable, defineEntity, registerValueKind, type ValueRenderProps } from "@/components/entity-view"
import { cn } from "@/lib/utils"
import type { InventoryCountLine } from "../types"

/** A count line with its live difference (counted − theoretical) given the unsaved edits; null while uncounted. */
export interface AugmentedCountLine extends InventoryCountLine {
    _diff: number | null
}

declare module "@/components/entity-view/core/value-kinds" {
    interface ValueKinds {
        inventoryCountLineName: { value: AugmentedCountLine; options: Record<never, never> }
        inventoryCountDiff: { value: AugmentedCountLine; options: Record<never, never> }
    }
}

function LineNameCell({ value: row }: ValueRenderProps<"inventoryCountLineName">) {
    return (
        <div className="flex flex-col">
            <DataCell.Text>{row.product_name}</DataCell.Text>
            {row.product_internal_code && (
                <span className="text-3xs text-muted-foreground font-mono">{row.product_internal_code}</span>
            )}
        </div>
    )
}

function DiffCell({ value: row }: ValueRenderProps<"inventoryCountDiff">) {
    const diff = row._diff
    if (diff === null)
        return <span className="text-muted-foreground text-center block">--</span>
    return (
        <div
            className={cn(
                "text-center font-medium text-sm",
                diff > 0 && "text-success-text",
                diff < 0 && "text-destructive",
                diff === 0 && "text-muted-foreground",
            )}
        >
            <QuantityDisplay value={diff} showSign />
        </div>
    )
}

let registered = false
function registerInventoryCountLineKinds(): void {
    if (registered) return
    registered = true
    registerValueKind("inventoryCountLineName", {
        format: (r) => r.product_name,
        sortValue: (r) => r.product_name,
        render: LineNameCell,
    })
    registerValueKind("inventoryCountDiff", {
        format: (r) => r._diff != null ? String(r._diff) : "--",
        sortValue: (r) => r._diff ?? -Infinity,
        align: "center",
        render: DiffCell,
    })
}

registerInventoryCountLineKinds()

export const inventoryCountLineEntity = defineEntity<AugmentedCountLine>()((f) => ({
    title: "Líneas de Conteo",
    rowId: (r) => r.id,
    fields: {
        code: f.code("product_code", { label: "Código", sortable: true }),
        name: f.value("inventoryCountLineName", (r) => r, { label: "Producto", sortable: false }),
        theoretical: f.quantity("theoretical_qty", { label: "Stock Teórico", sortable: true }),
        counted: f.quantity("counted_qty", { label: "Stock Real", sortable: false }),
        diff: f.value("inventoryCountDiff", (r) => r, { label: "Diferencia", sortable: true }),
        uom: f.text("uom_name", { label: "Unidad", sortable: false }),
    },
    // Command bar of the count detail (ADR-0158): every line is loaded, so it searches in the browser.
    query: {
        search: { placeholder: "Buscar producto, código o SKU…" },
        sort: { fields: ["code", "theoretical", "diff"] },
    },
}))

/** Value an uncounted line starts at: the theoretical stock, never negative (nobody can count less than 0). */
export const startingQty = (line: InventoryCountLine): number => Math.max(line.theoretical_qty, 0)

/**
 * "Stock real" of each line as an editable cell (ADR-0087 P1, E-series): an uncounted line starts at the
 * theoretical stock (0 if it is negative), and the drawer only sends the lines the user touched (or filled with the bulk action).
 */
export const inventoryCountLinesEditable = defineEditable(inventoryCountLineEntity, {
    rowKey: (l) => l.id,
    context: ["code", "name", "theoretical", "diff", "uom"],
    inputs: {
        counted: {
            kind: "quantity",
            header: "Stock real",
            label: (l) => `Stock real — ${l.product_name}`,
            min: 0,
            initial: (l) => l.counted_qty ?? startingQty(l),
            unit: (l) => l.uom_name,
        },
    },
})
