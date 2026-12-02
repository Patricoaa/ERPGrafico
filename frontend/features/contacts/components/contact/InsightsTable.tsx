"use client"

import { useMemo, useState } from "react"
import { Banknote, ClipboardList, Receipt, Truck, type LucideIcon } from "lucide-react"
import { Metric, MetricStrip, Section } from "@/components/shared"
import { Collection, useEntityCollection } from "@/components/entity-view"
import { saleOrderEntity, saleOrderViews, type SaleOrder } from "@/features/sales"
import { purchaseOrderEntity, purchaseOrderViews, type PurchaseOrderAPI } from "@/features/purchasing"
import { workOrderEntity, workOrderViews, type WorkOrder } from "@/features/production"
import { getHubStatuses } from "@/features/orders"
import { formatCurrency } from "@/lib/money"

interface InsightsTableProps {
    data: Record<string, unknown>[]
    type: 'sale' | 'purchase' | 'work_order'
    title: string
    icon: LucideIcon
}

export function InsightsTable({ data, type, title, icon: Icon }: InsightsTableProps) {
    const [activeFilter, setActiveFilter] = useState<'all' | 'financial' | 'logistics' | 'billing' | 'pending'>('all')

    // Metrics Calculation
    const metrics = useMemo(() => {
        const total = data.length

        // Financial (Pending Payment)
        const pendingPaymentItems = data.filter(item => parseFloat(String((item as Record<string, unknown>).pending_amount ?? "0")) > 0)
        const totalPendingMoney = pendingPaymentItems.reduce((acc, item) => acc + parseFloat(String((item as Record<string, unknown>).pending_amount ?? "0")), 0)

        // Logistics (Pending Delivery/Receipt)
        // Uses simplified check: not fully delivered/received if items exist
        const pendingLogisticsItems = data.filter(item => {
            const status = getHubStatuses(item)
            return status.logistics === 'active' || status.logistics === 'neutral'
        })

        // Billing (Pending Invoice)
        const pendingBillingItems = data.filter(item => {
            const status = getHubStatuses(item)
            return status.billing !== 'success'
        })

        // Work Orders (Pending Completion)
        const pendingWorkOrders = data.filter(item => String((item as Record<string, unknown>).status) !== 'COMPLETED')

        return {
            total,
            pendingPaymentCount: pendingPaymentItems.length,
            totalPendingMoney,
            pendingLogisticsCount: pendingLogisticsItems.length,
            pendingBillingCount: pendingBillingItems.length,
            pendingWOCount: pendingWorkOrders.length
        }
    }, [data])

    // Filter Data
    const filteredData = useMemo(() => {
        switch (activeFilter) {
            case 'financial':
                return data.filter(item => parseFloat(String((item as Record<string, unknown>).pending_amount ?? "0")) > 0)
            case 'logistics':
                return data.filter(item => {
                    const status = getHubStatuses(item)
                    return status.logistics === 'active' || status.logistics === 'neutral'
                })
            case 'billing':
                return data.filter(item => {
                    const status = getHubStatuses(item)
                    return status.billing !== 'success'
                })
            case 'pending': // For Work Orders
                return data.filter(item => String((item as Record<string, unknown>).status) !== 'COMPLETED')
            case 'all':
            default:
                return data
        }
    }, [data, activeFilter])

    const saleCollection = useEntityCollection(saleOrderEntity, { rows: type === 'sale' ? filteredData as unknown as SaleOrder[] : [] }, { pagination: { mode: "none" } })
    const purchaseCollection = useEntityCollection(purchaseOrderEntity, { rows: type === 'purchase' ? filteredData as unknown as PurchaseOrderAPI[] : [] }, { pagination: { mode: "none" } })
    const workOrderCollection = useEntityCollection(workOrderEntity, { rows: type === 'work_order' ? filteredData as unknown as WorkOrder[] : [] }, { pagination: { mode: "none" } })

    return (
        <div className="flex flex-col gap-4 p-6">
            {/* Summary Cards Grid */}
            <MetricStrip label="Filtros por estado de documentos" singleRow>
                <Metric label="Total" value={metrics.total} lead={Icon} onPress={() => setActiveFilter('all')} pressed={activeFilter === 'all'} />
                {type !== 'work_order' && (
                    <Metric label={type === 'sale' ? 'Por Cobrar' : 'Por Pagar'} value={formatCurrency(metrics.totalPendingMoney)} context={`${metrics.pendingPaymentCount} documentos`} lead={Banknote} tone="destructive" onPress={() => setActiveFilter('financial')} pressed={activeFilter === 'financial'} />
                )}
                {type !== 'work_order' && (
                    <Metric label={type === 'sale' ? 'Despacho Pdte.' : 'Recepción Pdte.'} value={metrics.pendingLogisticsCount} lead={Truck} tone="warning" onPress={() => setActiveFilter('logistics')} pressed={activeFilter === 'logistics'} />
                )}
                {type !== 'work_order' && (
                    <Metric label="Facturación Pdte." value={metrics.pendingBillingCount} lead={Receipt} onPress={() => setActiveFilter('billing')} pressed={activeFilter === 'billing'} />
                )}
                {type === 'work_order' && (
                    <Metric label="En Proceso / Pdte" value={metrics.pendingWOCount} lead={ClipboardList} onPress={() => setActiveFilter('pending')} pressed={activeFilter === 'pending'} />
                )}
            </MetricStrip>

            <Section.Header spaced title={title} icon={Icon} />
            <div>
                {type === 'sale' && (
                    <Collection.Root collection={saleCollection} label={title}>
                        <Collection.View stickyHeader={false} table={saleOrderViews.table.without("channel", "customer")} emptyTitle="Sin historial" emptyDescription="No hay órdenes de venta para este contacto." />
                    </Collection.Root>
                )}
                {type === 'purchase' && (
                    <Collection.Root collection={purchaseCollection} label={title}>
                        <Collection.View stickyHeader={false} table={purchaseOrderViews.table.without("supplier")} emptyTitle="Sin historial" emptyDescription="No hay órdenes de compra para este contacto." />
                    </Collection.Root>
                )}
                {type === 'work_order' && (
                    <Collection.Root collection={workOrderCollection} label={title}>
                        <Collection.View stickyHeader={false} table={workOrderViews.table} emptyTitle="Sin historial" emptyDescription="No hay órdenes de trabajo para este contacto." />
                    </Collection.Root>
                )}
            </div>
        </div>
    )
}

