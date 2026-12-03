import { createEntityActions } from '@/components/shared'
import type { Warehouse } from './hooks/useWarehouses'

/** What the record actions read (ADR-0171): a list row and the drawer's record both fit. */
export type WarehouseRecord = Pick<Warehouse, 'id' | 'name' | 'is_active'>

export interface WarehouseActionsCtx {
    onEdit: (id: number) => void
    onArchive: (warehouse: WarehouseRecord) => void
}

export const warehouseActions = createEntityActions<
    WarehouseRecord,
    WarehouseActionsCtx
>((item, ctx) => [
    { action: "edit", onClick: () => ctx.onEdit(item.id) },
    { action: item.is_active ? "archive" : "restore", onClick: () => ctx.onArchive(item) },
])
