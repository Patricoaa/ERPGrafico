import { createEntityActions } from '@/components/shared'
import type { Terminal } from '@/features/treasury'
import { Settings, Power, PowerOff } from "lucide-react"

/** What the actions read from a terminal: the list row and the detail both satisfy it. */
export type PosTerminalRecord = Pick<Terminal, "id" | "name" | "is_active" | "pos_session_locked">

export interface PosTerminalActionsCtx {
    onEdit: (terminal: PosTerminalRecord) => void
    onToggleActive: (terminal: PosTerminalRecord) => void
    onDelete: (terminal: PosTerminalRecord) => void
}

const LOCKED_REASON = "Hay una sesión POS abierta con esta caja"

export const posTerminalActions = createEntityActions<
    PosTerminalRecord,
    PosTerminalActionsCtx
>((item, ctx) => [
    { action: "edit", icon: Settings, onClick: () => ctx.onEdit(item) },
    {
        action: "toggle_active",
        icon: item.is_active ? PowerOff : Power,
        label: item.is_active ? "Desactivar" : "Activar",
        className: item.is_active ? "text-muted-foreground hover:text-destructive" : "",
        // The backend refuses it with an open session; saying so beats a failed request.
        ...(item.pos_session_locked ? { disabled: true, disabledReason: LOCKED_REASON } : {}),
        onClick: () => ctx.onToggleActive(item),
    },
    {
        action: "delete",
        className: "text-destructive hover:text-destructive",
        ...(item.pos_session_locked ? { disabled: true, disabledReason: LOCKED_REASON } : {}),
        onClick: () => ctx.onDelete(item),
    },
])
