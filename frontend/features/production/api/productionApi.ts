import api from '@/lib/api'
import type { BOM, ProductionMetrics, WorkOrder, WorkOrderAnnulImpact, WorkOrderMaterialOption } from '../types'

export const productionApi = {
    // ── Work Orders ──
    getWorkOrders: (params?: Record<string, unknown>) =>
        api.get<unknown>('/production/orders/', { params }).then(r => r.data),
    getWorkOrder: (id: number) =>
        api.get<WorkOrder>(`/production/orders/${id}/`).then(r => r.data),
    createWorkOrder: (formData: FormData, headers?: Record<string, string>) =>
        api.post<WorkOrder>('/production/orders/', formData, { headers }).then(r => r.data),
    updateWorkOrder: (id: number, formData: FormData) =>
        api.put<WorkOrder>(`/production/orders/${id}/`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        }).then(r => r.data),
    patchWorkOrder: (id: number, formData: FormData) =>
        api.patch<WorkOrder>(`/production/orders/${id}/`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        }).then(r => r.data),
    transitionWorkOrder: (id: number, data: Record<string, unknown>) =>
        api.post<WorkOrder>(`/production/orders/${id}/transition/`, data).then(r => r.data),
    rectifyWorkOrder: (id: number, data: Record<string, unknown>) =>
        api.post<WorkOrder>(`/production/orders/${id}/rectify/`, data).then(r => r.data),
    addMaterial: (id: number, data: Record<string, unknown>) =>
        api.post<WorkOrder>(`/production/orders/${id}/add_material/`, data).then(r => r.data),
    updateMaterial: (id: number, data: Record<string, unknown>) =>
        api.post<WorkOrder>(`/production/orders/${id}/update_material/`, data).then(r => r.data),
    getMaterialOptions: (id: number) =>
        api.get<Record<string, WorkOrderMaterialOption[]>>(`/production/orders/${id}/material-options/`).then(r => r.data),
    changeMaterial: (id: number, data: { material_id: number; component_id: number }) =>
        api.post<WorkOrder>(`/production/orders/${id}/change_material/`, data).then(r => r.data),
    removeMaterial: (id: number, data: Record<string, unknown>) =>
        api.post<WorkOrder>(`/production/orders/${id}/remove_material/`, data).then(r => r.data),
    getAnnulImpact: (id: number) =>
        api.get<WorkOrderAnnulImpact>(`/production/orders/${id}/annul_impact/`).then(r => r.data),
    annulWorkOrder: (id: number) =>
        api.post<WorkOrder>(`/production/orders/${id}/annul/`).then(r => r.data),
    duplicateWorkOrder: (id: number) =>
        api.post<WorkOrder>(`/production/orders/${id}/duplicate/`).then(r => r.data),
    uploadFinalPhoto: (id: number, formData: FormData) =>
        api.patch<WorkOrder>(`/production/orders/${id}/`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        }).then(r => r.data),
    bulkTransition: (data: Record<string, unknown>) =>
        api.post<unknown>('/production/orders/bulk_transition/', data).then(r => r.data),
    getProductionMetrics: () =>
        api.get<ProductionMetrics>('/production/orders/metrics/').then(r => r.data),
    restartWorkOrder: (id: number) =>
        api.post<unknown>(`/production/orders/${id}/restart/`).then(r => r.data),
    updateSection: (id: number, section: string, payload: Record<string, unknown>) =>
        api.patch<WorkOrder>(`/production/orders/${id}/update_section/`, { section, payload }).then(r => r.data),
    addDesignFiles: (id: number, files: File[]) => {
        const formData = new FormData()
        files.forEach((f, i) => formData.append(`design_file_${i}`, f))
        return api.patch<WorkOrder>(`/production/orders/${id}/`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        }).then(r => r.data)
    },
    /** Adjunta entidades del ERP y archivos de Nextcloud por referencia (ADR-0226/0227). */
    addReferences: (id: number, refs: { entityRefs?: { label: string; id: number }[]; nextcloudRefs?: { fileId: number; path: string }[] }) =>
        api.post<WorkOrder>(`/production/orders/${id}/add_references/`, {
            entity_refs: (refs.entityRefs ?? []).map((r) => `${r.label}:${r.id}`),
            nextcloud_refs: (refs.nextcloudRefs ?? []).map((r) => `${r.fileId}:${r.path}`),
        }).then(r => r.data),
    removeAttachment: (orderId: number, attachmentId: number) =>
        api.post<WorkOrder>(`/production/orders/${orderId}/remove_attachment/`, { attachment_id: attachmentId }).then(r => r.data),

    // ── BOMs ──
    getBOMs: (params?: Record<string, unknown>) =>
        api.get<unknown>('/production/boms/', { params }).then(r => r.data),
    getActiveBom: (productId: string | number) =>
        api.get<{ results: Array<{ active?: boolean }> }>('/production/boms/', { params: { product_id: productId } }).then(r => {
            const list = r.data.results
            return list.find((b) => b.active) ?? null
        }),
    createBom: (payload: Record<string, unknown>) =>
        api.post<BOM>('/production/boms/', payload).then(r => r.data),
    updateBom: (id: number, payload: Record<string, unknown>) =>
        api.patch<BOM>(`/production/boms/${id}/`, payload).then(r => r.data),
    getBOM: (id: number) =>
        api.get<BOM>(`/production/boms/${id}/`).then(r => r.data),
    deleteBom: (id: number) =>
        api.delete<unknown>(`/production/boms/${id}/`).then(r => r.data),
    toggleBomActive: (id: number) =>
        api.patch<BOM>(`/production/boms/${id}/`, { active: true } as Record<string, unknown>).then(r => r.data),

    // ── Inventory (cross-feature) ──
    getUoms: () =>
        api.get<unknown>('/inventory/uoms/').then(r => r.data),
    getProduct: (id: string | number) =>
        api.get<unknown>(`/inventory/products/${id}/`).then(r => r.data),
    getProductVariants: (parentId: string | number) =>
        api.get<unknown>('/inventory/products/', {
            params: { parent_template: parentId, show_technical_variants: true }
        }).then(r => r.data),

    // ── Accounting / Core (cross-feature) ──
    getAccountingSettings: () =>
        api.get<unknown>('/accounting/settings/current/').then(r => r.data),
}
