"use client"

import { Wrench } from "lucide-react"
import { defineEntity, registerValueKind } from "@/components/entity-view"
import { DataCell, Chip } from "@/components/shared"
import { DocumentRefLink } from "@/features/documents"
import { formatQuantity } from "@/lib/money"
import { translateProductionStage } from "@/lib/utils"
import { isWorkOrderOverdue } from "../utils"
import type { WorkOrder } from "../types"

export type { WorkOrder }

// ─── Value kind: workOrderStatus ───────────────────────────────────────────

interface WorkOrderStatusValue {
    status: string
    label: string | null
    isOverdue: boolean
}

declare module "@/components/entity-view/core/value-kinds" {
    interface ValueKinds {
        workOrderStatus: { value: WorkOrderStatusValue | null; options: Record<never, never> }
        workOrderSaleRef: { value: { documentRef: unknown | null } | null; options: Record<never, never> }
    }
}

registerValueKind("workOrderStatus", {
    format: (v) => v?.status ?? "",
    sortValue: (v) => v?.status ?? null,
    render: ({ value: v }) => {
        if (!v) return <DataCell.Empty />
        return (
            <div className="flex justify-center gap-1.5 items-center flex-wrap">
                <DataCell.Status status={v.status} />
                {v.isOverdue && <Chip size="sm" intent="destructive">Atrasada</Chip>}
            </div>
        )
    },
    inline: ({ value: v }) =>
        v ? <DataCell.Text inline><span>{v.label ?? v.status}</span></DataCell.Text> : <DataCell.Empty inline />,
})

registerValueKind("workOrderSaleRef", {
    format: () => "",
    sortValue: () => null,
    render: ({ value: v }) => {
        if (!v || !v.documentRef) return <DataCell.Empty />
        return <DocumentRefLink documentRef={v.documentRef} />
    },
    inline: () => <DataCell.Empty inline />,
})

function stageLabel(workOrder: WorkOrder): string | undefined {
    const label = translateProductionStage(workOrder.current_stage)
    return label || undefined
}

function quantityLabel(workOrder: WorkOrder): string {
    if (workOrder.quantity == null) return ""
    const quantity = formatQuantity(workOrder.quantity)
    return workOrder.uom_name ? `${quantity} ${workOrder.uom_name}` : quantity
}

/** Title of the job without the `- OV-xx` suffix: the sale order has its own column (table) and meta (card). */
export function jobTitle(w: Pick<WorkOrder, "product_description" | "description" | "product_name">): string {
    // `product_name` closes the gap: an OT without description used to show «—» in the table while the
    // kanban (which reads the product) showed its name (P1-9).
    return (w.product_description || w.description || w.product_name || "").replace(/\s*-\s*OV-\d+\s*$/, "")
}

// ─── Entity definition ──────────────────────────────────────────────────────

export const workOrderEntity = defineEntity<WorkOrder>()((f) => ({
    label: "production.workorder",
    fields: {
        number: f.code((w) => w.display_id || w.number || "", { label: "Folio", orderBy: "number_sort" }),
        saleOrderNumber: f.value(
            "workOrderSaleRef",
            (w) => ({ documentRef: w.sale_order_document ?? null }),
            { label: "OV Asociada" },
        ),
        startDate: f.date("start_date", { label: "Fecha Inicio", orderBy: "start_date" }),
        // stage_data.product_description is only set by the manufacturing dialog; `description` is the work order's own title.
        productDescription: f.text(jobTitle, { label: "Descripción del Trabajo" }),
        // One identity per row: the title (without the `- OV-xx` suffix the sale order column already shows),
        // then who it is for and how much. Replaces the Descripción + Cliente + Cantidad trio.
        job: f.stack(
            (w) => ({
                primary: jobTitle(w),
                secondary: w.sale_customer_name,
                meta: quantityLabel(w) || null,
            }),
            { label: "Trabajo", orderBy: "job_sort" },
        ),
        status: f.value(
            "workOrderStatus",
            (w) => ({ status: w.status, label: null, isOverdue: isWorkOrderOverdue(w) }),
            { label: "Estado", orderBy: "status", groupKey: "status" },
        ),
        currentStage: f.text(
            (w) => translateProductionStage(w.current_stage),
            { label: "Etapa", orderBy: "current_stage", groupKey: "current_stage" },
        ),
        // Grouped on the server by the same precedence as `sale_customer_name` (`work_order_customer_name`).
        customer: f.text((w) => w.sale_customer_name ?? "", { label: "Cliente", groupKey: "customer" }),
        quantityLabel: f.text(quantityLabel, { label: "Cantidad" }),
        dueDate: f.date("due_date", { label: "Fecha Entrega", orderBy: "estimated_completion_date" }),
    },
    query: {
        sort: { fields: ["number", "startDate", "job", "status", "currentStage", "dueDate"] },
        search: { placeholder: "Buscar por descripción o folio…" },
        filters: {
            status: {
                field: "status",
                control: "single",
                options: [
                    { value: "DRAFT", label: "Borrador" },
                    { value: "IN_PROGRESS", label: "En Proceso" },
                    { value: "FINISHED", label: "Finalizada" },
                    { value: "CANCELLED", label: "Anulada" },
                ],
            },
            my_tasks: { label: "Mis OTs", control: "toggle" },
            // Server filters of «Hoy» (ADR-0246): in progress and past / on the estimated date.
            overdue: { label: "Atrasadas", control: "toggle" },
            due_today: { label: "Para hoy", control: "toggle" },
            due_date: { field: "dueDate", control: "date" },
        },
        groupBy: { fields: ["status", "currentStage", "customer"] },
        views: [
            { id: "all", label: "Todas" },
            { id: "in_progress", label: "En proceso", filters: { status: "IN_PROGRESS" } },
            { id: "mine", label: "Mis OTs", filters: { my_tasks: "true" } },
            { id: "overdue", label: "Atrasadas", filters: { overdue: "true" } },
            { id: "due_today", label: "Para hoy", filters: { due_today: "true" } },
        ],
    },
}))

export const workOrderViews = workOrderEntity.views({
    table: {
        columns: ["number", "saleOrderNumber", "startDate", "job", "status", "currentStage", "dueDate"],
        primary: "job",
    },
    card: {
        code: "number",
        title: "productDescription",
        subtitle: ["customer"],
        meta: ["saleOrderNumber"],
        footer: {
            value: "dueDate",
            visible: (w) => Boolean(w.due_date),
            fallback: { caption: "Fecha Entrega", value: () => "Sin fecha" },
        },
        muted: (w) => w.status?.toUpperCase() === "CANCELLED",
        media: {
            placement: "top",
            icon: Wrench,
            badge: stageLabel,
            footnote: quantityLabel,
        },
    },
})
