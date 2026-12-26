"use client"

import { useCreatePanelRoute } from "@/hooks/useCreatePanelRoute"
import { EntityPanelTab, useGlobalModals } from "@/components/providers"
import { showApiError } from "@/lib/errors"

import { useState, useMemo, useCallback } from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import { Pause, Play } from "lucide-react"
import { toast } from "sonner"
import {
    ActionConfirmModal,
    FormStack,
    LabeledSwitch,
    PageHeader,
    PageHeaderButton,
    Metric,
    MetricStrip,
    type BulkAction,
} from "@/components/shared"
import { formatMoney } from '@/lib/money'
import { Collection, useCollectionQuery, useCollectionViewMode, useEntityCollection } from "@/components/entity-view"
import { SubscriptionDrawer } from "./SubscriptionDrawer"
import { SubscriptionHistoryModal } from "./SubscriptionHistoryModal"
import { subscriptionActions, type SubscriptionActionsCtx } from "../subscriptionActions"
import { useSubscriptions, useSubscriptionStats, type Subscription } from "../hooks/useSubscriptions"
import { subscriptionEntity, subscriptionViews } from "../entity-view/subscription.entity"

/** Search group keys → entity field ids (grouping uses the formatted cell text). */

// Subscription type imported from useSubscriptions hook

interface Stats {
    active_subscriptions: number
    paused_subscriptions: number
    cancelled_subscriptions: number
    total_monthly_cost: number
    upcoming_renewals_30_days: number
}

interface SubscriptionsClientViewProps {
    hideHeader?: boolean
    createAction?: React.ReactNode
}

export function SubscriptionsClientView({ hideHeader = false, createAction }: SubscriptionsClientViewProps) {
    const query = useCollectionQuery(subscriptionEntity, { sorting: "client" })
    const { subscriptions, isLoading: loading, isError, refetch: fetchSubscriptions, pauseSubscription, resumeSubscription, cancelSubscription } = useSubscriptions(query.params)
    const { groupBy } = query
    const { view, onViewChange } = useCollectionViewMode("inventory.subscription", "card")
    const collection = useEntityCollection(
        subscriptionEntity,
        { rows: subscriptions, isLoading: loading, error: isError, refetch: fetchSubscriptions, isFiltered: query.search.isFiltered },
        // Groups span the whole list, not one page.
        { pagination: groupBy ? { mode: "none" } : { mode: "client", pageSize: 20 }, sorting: query.sorting, groupBy },
    )
    const { data: stats, isLoading: loadingStats } = useSubscriptionStats<Stats>()
    // Cancelación: confirmación local con la opción de terminar al cierre del período.
    const [cancelling, setCancelling] = useState<Subscription | null>(null)
    const [atPeriodEnd, setAtPeriodEnd] = useState(true)

    const router = useRouter()
    const pathname = usePathname()
    const searchParams = useSearchParams()

    // Editar una suscripción abre su pestaña (ADR-0215); el panel de página solo crea.
    const { openEntity } = useGlobalModals()
    const formPanel = useCreatePanelRoute()
    // Historial de una suscripción: modal local de la página, no un enlace (ADR-0168).
    const [historyId, setHistoryId] = useState<number | null>(null)

    // stats viene reactivo de useSubscriptionStats (declarado al inicio).
    // pause/resume invalidan SUBSCRIPTIONS + PRODUCTS_KEYS automáticamente.

    const handlePause = useCallback(async (id: number) => {
        try {
            await pauseSubscription(id)
            toast.success("Suscripción pausada")
        } catch (error: unknown) {
            showApiError(error, "Error al pausar suscripción")
        }
    }, [pauseSubscription])

    const handleCancel = useCallback(async () => {
        if (!cancelling) return
        try {
            await cancelSubscription({ id: cancelling.id, atPeriodEnd })
            toast.success(atPeriodEnd ? "La suscripción terminará al cierre del período" : "Suscripción cancelada")
            setCancelling(null)
        } catch (error: unknown) {
            showApiError(error, "Error al cancelar la suscripción")
        }
    }, [cancelling, atPeriodEnd, cancelSubscription])

    const handleResume = useCallback(async (id: number) => {
        try {
            await resumeSubscription(id)
            toast.success("Suscripción reactivada")
        } catch (error: unknown) {
            showApiError(error, "Error al reactivar suscripción")
        }
    }, [resumeSubscription])

    const actionsCtx: SubscriptionActionsCtx = useMemo(() => ({
        onEdit: (sub) => openEntity("inventory.subscription", sub.id, sub),
        onPause: (id) => handlePause(id),
        onResume: (id) => handleResume(id),
        onViewHistory: (id) => setHistoryId(id),
        onCancel: (sub) => {
            setAtPeriodEnd(true)
            setCancelling(sub)
        },
    }), [handlePause, handleResume, openEntity])

    const bulkActions = useMemo<BulkAction<Subscription>[]>(() => [
        {
            key: "pause",
            label: "Pausar",
            icon: Pause,
            intent: "warning",
            disabled: (items) => items.length === 0 || !items.every(s => s.status === "ACTIVE"),
            onClick: async (items) => {
                try {
                    await Promise.all(items.map(s => pauseSubscription(s.id)))
                    toast.success(`${items.length} suscripciones pausadas`)
                } catch (error) {
                    showApiError(error, "Error al pausar suscripciones")
                }
            },
        },
        {
            key: "resume",
            label: "Reanudar",
            icon: Play,
            intent: "success",
            disabled: (items) => items.length === 0 || !items.every(s => s.status === "PAUSED"),
            onClick: async (items) => {
                try {
                    await Promise.all(items.map(s => resumeSubscription(s.id)))
                    toast.success(`${items.length} suscripciones reactivadas`)
                } catch (error) {
                    showApiError(error, "Error al reactivar suscripciones")
                }
            },
        },
    ], [pauseSubscription, resumeSubscription])

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            {!hideHeader && (
                <PageHeader
                    title="Suscripciones"
                    description="Servicios recurrentes con proveedores: cada período genera su orden de compra."
                    variant="minimal"
                    iconName="calendar-clock"
                    titleActions={
                        <PageHeaderButton
                            onClick={() => {
                                const params = new URLSearchParams(searchParams.toString())
                                params.set("modal", "new")
                                router.replace(`${pathname}?${params.toString()}`, { scroll: false })
                            }}
                            iconName="plus"
                            circular
                            title="Nueva suscripción"
                        />
                    }
                >

                </PageHeader>
            )}

            {/* Desde el primer dibujo: si apareciera con los datos, empujaría la colección (ADR-0247). */}
            {(stats || loadingStats) && (
                <MetricStrip label="Resumen de suscripciones" className="shrink-0">
                    <Metric label="Suscripciones Activas" value={stats?.active_subscriptions ?? 0} loading={loadingStats} />
                    <Metric label="Costo mensual neto" value={formatMoney(stats?.total_monthly_cost ?? 0)} loading={loadingStats} />
                    <Metric label="Próximas Renovaciones" value={stats?.upcoming_renewals_30_days ?? 0} tone="warning" loading={loadingStats} />
                    <Metric label="Pausadas" value={stats?.paused_subscriptions ?? 0} loading={loadingStats} />
                </MetricStrip>
            )}

            <Collection.Root
                collection={collection}
                selection="bulk"
                view={view}
                onViewChange={onViewChange}
                actions={subscriptionActions.forCollection(actionsCtx)}
                query={query}
            >
                <Collection.Toolbar action={createAction} />
                <Collection.View
                    table={subscriptionViews.table}
                    card={subscriptionViews.card}
                    emptyTitle="Aún no hay suscripciones"
                    emptyDescription="Crea una suscripción para generar cada período su orden de compra."
                    emptyAction={createAction}
                    onResetFilters={query.search.clearAll}
                />
                <Collection.BulkBar actions={bulkActions} />
            </Collection.Root>

            <EntityPanelTab label="inventory.subscription" {...formPanel.tab}>
                {(open) => (
                    <SubscriptionDrawer
                        open={open}
                        onOpenChange={(open) => { if (!open) formPanel.close() }}
                        subscription={null}
                        onSaved={() => {
                            formPanel.close()
                            fetchSubscriptions()
                        }}
                    />
                )}
            </EntityPanelTab>

            <ActionConfirmModal
                open={cancelling !== null}
                onOpenChange={(open) => { if (!open) setCancelling(null) }}
                title="Cancelar suscripción"
                variant="destructive"
                onConfirm={handleCancel}
                confirmText="Cancelar suscripción"
                description={
                    <FormStack>
                        <p>
                            La suscripción de <strong>{cancelling?.product_name}</strong> con {cancelling?.supplier_name} no generará más órdenes de compra.
                            Las ya generadas se mantienen.
                        </p>
                        <LabeledSwitch
                            label="Al cierre del período en curso"
                            description="Sigue vigente hasta el día anterior a su próximo período; si no, termina hoy."
                            checked={atPeriodEnd}
                            onCheckedChange={setAtPeriodEnd}
                        />
                    </FormStack>
                }
            />

            <SubscriptionHistoryModal
                open={historyId !== null}
                onOpenChange={(open) => { if (!open) setHistoryId(null) }}
                subscriptionId={historyId}
            />

        </div>
    )
}
