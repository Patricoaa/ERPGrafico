import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import api from '@/lib/api'
import { showApiError } from '@/lib/errors'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { getDomainConceptTitle } from '@/lib/entity-registry'
import { useRealtime } from '@/features/realtime'
import { rejectTask } from '@/features/workflow'
import type { WorkOrderStageData } from '../schemas'
import { productionApi } from '../api/productionApi'
import type { WorkOrder } from '../types'

export const WORK_ORDER_QUERY_KEY = 'work-order'
export const WORK_ORDERS_LIST_KEY = 'work-orders'

// ─── Payload types ────────────────────────────────────────────────────────────

export interface TransitionPayload {
  nextStageId: string
  data?: WorkOrderStageData
  /** Optional design file to attach (multipart) */
  designFile?: File | null
  /** Recorded in the order history; required by the server when reopening a stage */
  notes?: string
}

export interface RectifyPayload {
  materialAdjustments?: { material_id: number; actual_quantity: number }[]
  outsourcedAdjustments?: { material_id: number; actual_quantity?: number; actual_unit_price?: number }[]
  producedQuantity?: number | string | null
  notes?: string
}

export interface AddMaterialPayload {
  productId: number | string
  quantity: number | string
  uomId: number | string
  isOutsourced?: boolean
  supplierId?: number | string | null
  unitPrice?: number | string
  documentType?: string
}

export interface UpdateMaterialPayload {
  materialId: number
  quantity: number | string
  uomId?: number | string
  isOutsourced?: boolean
  supplierId?: number | string | null
  unitPrice?: number | string
  documentType?: string
}



// ─── Hook ─────────────────────────────────────────────────────────────────────

/**
 * All write operations for a single WorkOrder.
 *
 * Pass `onSuccess` to run a callback (e.g. refetch) after any mutation succeeds.
 * Each mutation also invalidates the list query so the kanban stays fresh.
 */
export function useWorkOrderMutations(
  orderId: number | string,
  { onSuccess }: { onSuccess?: () => void } = {}
) {
  const queryClient = useQueryClient()
  const { markLocalMutation } = useRealtime()

  const invalidate = () => {
    invalidateCrossFeature(queryClient, [[WORK_ORDER_QUERY_KEY, String(orderId)], [WORK_ORDERS_LIST_KEY]])
    onSuccess?.()
  }

  // ── transition ─────────────────────────────────────────────────────────────
  const transitionMutation = useMutation({
    mutationFn: async ({ nextStageId, data = {}, designFile, notes }: TransitionPayload) => {
      const formData = new FormData()
      formData.append('next_stage', nextStageId)
      formData.append('data', JSON.stringify(data))
      if (notes) formData.append('notes', notes)
      if (designFile) {
        formData.append('design_attachment', designFile)
      }
      const res = await api.post<WorkOrder>(
        `/production/orders/${orderId}/transition/`,
        formData
      )
      return res.data
    },
    onSuccess: () => {
      markLocalMutation()
      toast.success('Etapa actualizada')
      invalidate()
    },
    onError: (err) => showApiError(err, 'Error al cambiar de etapa'),
  })

  // ── rectify ────────────────────────────────────────────────────────────────
  const rectifyMutation = useMutation({
    mutationFn: async ({ materialAdjustments = [], outsourcedAdjustments = [], producedQuantity, notes = '' }: RectifyPayload) => {
      const res = await api.post<WorkOrder>(`/production/orders/${orderId}/rectify/`, {
        material_adjustments: materialAdjustments,
        outsourced_adjustments: outsourcedAdjustments,
        produced_quantity: producedQuantity ?? undefined,
        notes,
      })
      return res.data
    },
    onSuccess: () => {
      markLocalMutation()
      toast.success('Rectificación aplicada')
      invalidate()
    },
    onError: (err) => showApiError(err, 'Error al rectificar la OT'),
  })

  // ── addMaterial ────────────────────────────────────────────────────────────
  const addMaterialMutation = useMutation({
    mutationFn: async ({
      productId, quantity, uomId,
      isOutsourced = false, supplierId = null, unitPrice = 0, documentType = 'FACTURA',
    }: AddMaterialPayload) => {
      const res = await api.post<WorkOrder>(`/production/orders/${orderId}/add_material/`, {
        product_id: productId,
        quantity,
        uom_id: uomId,
        is_outsourced: isOutsourced,
        supplier_id: supplierId,
        unit_price: unitPrice,
        document_type: documentType,
      })
      return res.data
    },
    onSuccess: () => {
      markLocalMutation()
      toast.success('Material agregado')
      invalidate()
    },
    onError: (err) => showApiError(err, 'Error al agregar material'),
  })

  // ── updateMaterial ─────────────────────────────────────────────────────────
  const updateMaterialMutation = useMutation({
    mutationFn: async ({
      materialId, quantity, uomId,
      isOutsourced, supplierId, unitPrice, documentType,
    }: UpdateMaterialPayload) => {
      const res = await api.post<WorkOrder>(`/production/orders/${orderId}/update_material/`, {
        material_id: materialId,
        quantity,
        uom_id: uomId,
        is_outsourced: isOutsourced,
        supplier_id: supplierId,
        unit_price: unitPrice,
        document_type: documentType,
      })
      return res.data
    },
    onSuccess: () => {
      markLocalMutation()
      toast.success('Material actualizado')
      invalidate()
    },
    onError: (err) => showApiError(err, 'Error al actualizar material'),
  })

  // ── changeMaterial (equivalent of the same BOM line, ADR-0237) ─────────────
  const changeMaterialMutation = useMutation({
    mutationFn: ({ materialId, componentId }: { materialId: number; componentId: number }) =>
      productionApi.changeMaterial(Number(orderId), { material_id: materialId, component_id: componentId }),
    onSuccess: () => {
      markLocalMutation()
      toast.success('Material cambiado')
      invalidate()
    },
    onError: (err) => showApiError(err, 'Error al cambiar el material'),
  })

  // ── removeMaterial ─────────────────────────────────────────────────────────
  const removeMaterialMutation = useMutation({
    mutationFn: async (materialId: number) => {
      const res = await api.post<WorkOrder>(`/production/orders/${orderId}/remove_material/`, {
        material_id: materialId,
      })
      return res.data
    },
    onSuccess: () => {
      markLocalMutation()
      toast.success('Material eliminado')
      invalidate()
    },
    onError: (err) => showApiError(err, 'Error al eliminar material'),
  })

  // ── reject the stage approval ──────────────────────────────────────────────
  const rejectApprovalMutation = useMutation({
    mutationFn: ({ taskId, reason }: { taskId: number; reason: string }) => rejectTask(taskId, reason),
    onSuccess: () => {
      markLocalMutation()
      toast.success('Aprobación rechazada')
      invalidate()
    },
    onError: (err) => showApiError(err, 'Error al rechazar la aprobación'),
  })

  // ── restart a rejected / cancelled stage approval ──────────────────────────
  const restartApprovalMutation = useMutation({
    mutationFn: async (reason: string) => {
      const res = await api.post<WorkOrder>(`/production/orders/${orderId}/restart_approval/`, { reason })
      return res.data
    },
    onSuccess: () => {
      markLocalMutation()
      toast.success('Aprobación reiniciada')
      invalidate()
    },
    onError: (err) => showApiError(err, 'No se pudo reiniciar la aprobación'),
  })

  // ── annul ──────────────────────────────────────────────────────────────────
  const annulMutation = useMutation({
    mutationFn: async (notes: string = '') => {
      const res = await api.post<WorkOrder>(`/production/orders/${orderId}/annul/`, { notes })
      return res.data
    },
    onSuccess: () => {
      markLocalMutation()
      toast.success(`${getDomainConceptTitle('ot')} anulada exitosamente`)
      invalidate()
    },
    onError: (err) => showApiError(err, 'Error al anular la orden'),
  })

  // ── duplicateOrder ─────────────────────────────────────────────────────────
  const duplicateOrderMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<WorkOrder>(`/production/orders/${orderId}/duplicate/`)
      return res.data
    },
    onSuccess: () => {
      markLocalMutation()
      toast.success(`${getDomainConceptTitle('ot')} duplicada exitosamente`)
      invalidate()
    },
    onError: (err) => showApiError(err, 'Error al duplicar la orden'),
  })

  // ── uploadFinalPhoto ───────────────────────────────────────────────────────
  const uploadFinalPhotoMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData()
      formData.append('final_photo', file)
      const res = await api.patch<WorkOrder>(`/production/orders/${orderId}/`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      return res.data
    },
    onSuccess: () => {
      markLocalMutation()
      toast.success('Foto adjuntada correctamente')
      invalidate()
    },
    onError: (err) => showApiError(err, 'Error al subir la foto'),
  })



  return {
    // mutations
    transition: transitionMutation.mutateAsync,
    rectify: rectifyMutation.mutateAsync,
    addMaterial: addMaterialMutation.mutateAsync,
    updateMaterial: updateMaterialMutation.mutateAsync,
    removeMaterial: removeMaterialMutation.mutateAsync,
    changeMaterial: changeMaterialMutation.mutateAsync,
    annul: annulMutation.mutateAsync,
    rejectApproval: rejectApprovalMutation.mutateAsync,
    restartApproval: restartApprovalMutation.mutateAsync,
    duplicateOrder: duplicateOrderMutation.mutateAsync,

    uploadFinalPhoto: uploadFinalPhotoMutation.mutateAsync,

    // loading states (parallel to the wizard's existing boolean flags)
    isTransitioning: transitionMutation.isPending,
    isRectifying: rectifyMutation.isPending,
    isAddingMaterial: addMaterialMutation.isPending || updateMaterialMutation.isPending,
    isAnnuling: annulMutation.isPending,
    isDuplicating: duplicateOrderMutation.isPending,
    isUploadingPhoto: uploadFinalPhotoMutation.isPending,
  }
}
