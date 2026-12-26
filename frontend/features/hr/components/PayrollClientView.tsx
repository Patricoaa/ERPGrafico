"use client"

import { EntityPanelTab, useGlobalModals } from "@/components/providers"
import { useCreatePanelRoute } from "@/hooks/useCreatePanelRoute"
import React, { useState, useMemo, useCallback } from "react"
import { toast } from "sonner"
import { CreatePayrollDrawer } from './CreatePayrollDrawer'
import { deletePayroll, paySalary, payPrevired, triggerDraftPayrolls } from '../api/hrApi'
import { usePayrollAnalyticsData } from '../hooks/usePayrollAnalyticsData'
import type { Payroll } from "@/types/hr"
import { ActionConfirmModal, AnalyticsPanelContent, ToolbarCreateButton, type Granularity } from '@/components/shared'
import { Collection, useCollectionAnalytics, useCollectionQuery, useCollectionViewMode, useEntityCollection } from "@/components/entity-view"
import { FileText } from "lucide-react"
import { payrollActions, type PayrollActionsCtx } from '@/features/hr/payrollActions'
import { PaymentModal } from "@/features/treasury"
import { usePayrolls } from "../hooks/usePayrolls"
import { payrollEntity, payrollViews } from "../entity-view/payroll.entity"
import { buildPayrollAnalyticsScreen } from "./payrollAnalyticsScreen"


export function PayrollClientView() {

    const createAction = <ToolbarCreateButton label="Generar Liquidaciones" href="/hr/payrolls?modal=new" />

    const query = useCollectionQuery(payrollEntity, { sorting: "client" })
    const { search, groupBy } = query
    const { payrolls, isLoading: loading, isRefetching, isError, refetch: fetchPayrolls } = usePayrolls(query.params)
    const { view, onViewChange } = useCollectionViewMode("hr.payroll")

    const [granularity, setGranularity] = useState<Granularity>("month")
    const analyticsUi = useCollectionAnalytics("resumen")
    // ADR-0158 §5.7: the analytics follow the list's filters unless the scope is "all".
    const unfiltered = analyticsUi.open && analyticsUi.scope === "all"
    const all = usePayrolls(undefined, { enabled: unfiltered })
    const analyticsData = usePayrollAnalyticsData(unfiltered && !all.isLoading ? all.payrolls : payrolls, granularity)
    const analyticsScreen = useMemo(
        () => buildPayrollAnalyticsScreen(analyticsData, { activeTab: analyticsUi.tab, onTabChange: analyticsUi.onTabChange, granularity, onGranularityChange: setGranularity }),
        [analyticsData, analyticsUi.tab, analyticsUi.onTabChange, granularity],
    )

    const [pendingConfirm, setPendingConfirm] = useState<{ type: "generate" } | { type: "delete"; id: number } | null>(null)

    const handleGenerateDrafts = useCallback(async () => {
        try {
            const res = await triggerDraftPayrolls()
            toast.success(res.detail)
            fetchPayrolls()
        } catch (err) {
            console.error('[PayrollClientView] Error al generar borradores:', err)
            const apiMsg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
            toast.error(apiMsg || "Error al iniciar tarea")
        }
    }, [fetchPayrolls])

    // `?modal=new` crea una nómina; `?selected` abre el detalle (dos paneles sobre la misma ruta).
    const createPanel = useCreatePanelRoute()
    const { openEntity } = useGlobalModals()

    const [selectedPayroll, setSelectedPayroll] = useState<Payroll | null>(null)
    const [paymentMode, setPaymentMode] = useState<'SALARY' | 'PREVIRED' | null>(null)

    const openDetail = (id: number) => openEntity("hr.payroll", id)

    const handleConfirmPayment = async (data: Record<string, unknown>) => {
        if (!selectedPayroll || !paymentMode) return

        try {
            if (paymentMode === 'SALARY') {
                await paySalary(selectedPayroll.id, data)
                toast.success("Pago de remuneración registrado")
            } else if (paymentMode === 'PREVIRED') {
                await payPrevired(selectedPayroll.id, data)
                toast.success("Pago Previred registrado")
            }
            setPaymentMode(null)
            setSelectedPayroll(null)
            fetchPayrolls()
        } catch (err: unknown) {
            toast.error((err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Error al procesar")
        }
    }

    const actionsCtx: PayrollActionsCtx = {
        onViewDetail: openDetail,
        onAssignDeductions: (p) => openDetail(p.id),
        onPaySalary: (p) => { setSelectedPayroll(p); setPaymentMode('SALARY') },
        onPayPrevired: (p) => { setSelectedPayroll(p); setPaymentMode('PREVIRED') },
        onDeleteDraft: (id) => setPendingConfirm({ type: "delete", id }),
    }

    const handleDeleteDraft = async (id: number) => {
        try {
            await deletePayroll(id)
            toast.success("Borrador eliminado")
            fetchPayrolls()
        } catch {
            toast.error("Error al eliminar")
        }
    }

    const collection = useEntityCollection(
        payrollEntity,
        { rows: payrolls, isLoading: loading, isRefetching, error: isError, refetch: fetchPayrolls, isFiltered: search.isFiltered },
        { pagination: groupBy ? { mode: "none" } : { mode: "client", pageSize: 20 }, groupBy, sorting: query.sorting },
    )

    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <EntityPanelTab label="hr.payroll" {...createPanel.tab}>
                {(open) => (
                    <CreatePayrollDrawer
                        open={open}
                        onOpenChange={(open) => { if (!open) createPanel.close() }}
                        onSaved={(id) => { createPanel.close(); openDetail(id) }}
                    />
                )}
            </EntityPanelTab>

            <ActionConfirmModal
                open={pendingConfirm?.type === "generate"}
                onOpenChange={(open) => { if (!open) setPendingConfirm(null) }}
                title="Generar borradores"
                description="¿Generar automáticamente liquidaciones borrador para todos los empleados activos este mes?"
                confirmText="Generar"
                onConfirm={handleGenerateDrafts}
            />
            <ActionConfirmModal
                open={pendingConfirm?.type === "delete"}
                onOpenChange={(open) => { if (!open) setPendingConfirm(null) }}
                variant="destructive"
                title="Eliminar borrador"
                description="¿Eliminar este borrador de liquidación? Esta acción no se puede deshacer."
                confirmText="Eliminar"
                onConfirm={() => (pendingConfirm?.type === "delete" ? handleDeleteDraft(pendingConfirm.id) : undefined)}
            />

            <Collection.Root
                analytics={analyticsUi}
                query={query}
                collection={collection}
                view={view}
                onViewChange={onViewChange}
                actions={payrollActions.forCollection(actionsCtx)}
            >
                <Collection.Toolbar
                    action={createAction}
                    extraActions={[{ id: "generate-drafts", icon: FileText, label: "Generar borradores", onClick: () => setPendingConfirm({ type: "generate" }) }]}
                />
                <Collection.View
                    table={payrollViews.table}
                    card={payrollViews.card}
                    emptyTitle="Aún no hay nóminas"
                    emptyDescription="Genera una nómina para liquidar los sueldos del período."
                    emptyAction={createAction}
                    onResetFilters={search.clearAll}
                />
                <Collection.Analytics>
                    <AnalyticsPanelContent {...analyticsScreen} />
                </Collection.Analytics>
            </Collection.Root>


            <PaymentModal
                open={!!paymentMode}
                onOpenChange={(o) => !o && setPaymentMode(null)}
                isPurchase={true}
                title={
                    paymentMode === 'SALARY' ? `Pagar Remuneración: ${selectedPayroll?.employee_name}` :
                        `Pagar Previred: ${selectedPayroll?.employee_name}`
                }
                total={
                    paymentMode === 'SALARY' ? (selectedPayroll ? (Number(selectedPayroll.net_salary) - Number(selectedPayroll.advances_total || 0)) : 0) :
                        Number(selectedPayroll?.total_previred || 0)
                }
                pendingAmount={
                    paymentMode === 'SALARY' ? (selectedPayroll ? (Number(selectedPayroll.net_salary) - Number(selectedPayroll.advances_total || 0)) : 0) :
                        Number(selectedPayroll?.total_previred || 0)
                }
                onConfirm={handleConfirmPayment}
            />
        </div>
    )
}
