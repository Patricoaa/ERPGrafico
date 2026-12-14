import { createEntityActions } from '@/components/shared'
import type { Subscription } from './hooks/useSubscriptions'
import { Pause, Play } from "lucide-react"

export interface SubscriptionActionsCtx {
    onEdit: (subscription: Subscription) => void
    onPause: (id: number) => void
    onResume: (id: number) => void
    onViewHistory: (id: number) => void
    onCancel: (subscription: Subscription) => void
}

const isOpen = (s: Subscription) => s.status === "ACTIVE" || s.status === "PAUSED"

/** Acciones del contrato recurrente (ADR-0215): se edita el contrato, no el producto. */
export const subscriptionActions = createEntityActions<
    Subscription,
    SubscriptionActionsCtx
>((item, ctx) => [
    { action: "edit", label: "Editar suscripción", onClick: () => ctx.onEdit(item) },
    { action: "lock", icon: Pause, label: "Pausar", iconColor: "text-warning-text", onClick: () => ctx.onPause(item.id), visible: item.status === "ACTIVE" },
    { action: "disburse", icon: Play, label: "Reanudar", iconColor: "text-success-text", onClick: () => ctx.onResume(item.id), visible: item.status === "PAUSED" },
    { action: "history", label: "Ver historial", iconColor: "text-primary", onClick: () => ctx.onViewHistory(item.id) },
    { action: "annul", label: "Cancelar suscripción", onClick: () => ctx.onCancel(item), visible: isOpen(item) },
])
