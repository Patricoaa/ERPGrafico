import { createEntityActions } from '@/components/shared'
import type { PaymentTerminalDevice } from '../hooks/useTerminalProviders'

/** What the record actions read (ADR-0171): a list row and the drawer's record both fit. */
export type DeviceRecord = Pick<PaymentTerminalDevice, 'id' | 'name'>

export interface DeviceActionsCtx {
    onEdit: (device: DeviceRecord) => void
    onDelete: (device: DeviceRecord) => void
}

export const deviceActions = createEntityActions<
    DeviceRecord,
    DeviceActionsCtx
>((item, ctx) => [
    { action: "edit", onClick: () => ctx.onEdit(item) },
    { action: "delete", onClick: () => ctx.onDelete(item) },
])
