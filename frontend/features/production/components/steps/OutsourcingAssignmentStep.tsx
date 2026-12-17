"use client"

import type { ReactNode } from 'react'
import { useState } from 'react'
import { Truck } from 'lucide-react'
import { ActionConfirmModal, Chip, StepHeader } from '@/components/shared'
import { showApiError } from '@/lib/errors'
import { useWorkOrderMutations } from '../../hooks'
import { ProductionLinesTable, type ProductionLineRow, type ProductionLineValues } from '../shared/ProductionLinesTable'
import { lineValuesOf } from '../../lib/productionLines'
import type { WorkOrder, WorkOrderMaterial } from '../../types'
import { getDomainConceptTitle } from "@/lib/entity-registry"

interface OutsourcingAssignmentStepProps {
  order: WorkOrder
  isViewingCurrentStage: boolean
  onMaterialSaved: () => void
  onMaterialDeleted: () => void
  headerActions?: ReactNode
}

export function OutsourcingAssignmentStep({
  order, isViewingCurrentStage, onMaterialSaved, onMaterialDeleted, headerActions,
}: OutsourcingAssignmentStepProps) {
  const { addMaterial, updateMaterial, removeMaterial, isAddingMaterial } = useWorkOrderMutations(
    order.id,
    { onSuccess: onMaterialSaved }
  )
  const [serviceToDelete, setServiceToDelete] = useState<WorkOrderMaterial | null>(null)

  const handleSave = async (values: ProductionLineValues, key: string | null) => {
    const line = {
      quantity: values.qty, uomId: values.uomId, isOutsourced: true,
      supplierId: values.supplierId, unitPrice: values.netPrice, documentType: values.documentType,
    }
    try {
      if (key) await updateMaterial({ materialId: Number(key), ...line })
      else await addMaterial({ productId: values.productId, ...line })
    } catch (err) {
      showApiError(err, 'Error al guardar servicio')
      throw err
    }
  }

  const handleDelete = async (materialId: number) => {
    try {
      await removeMaterial(materialId)
      onMaterialDeleted()
    } catch (err) {
      showApiError(err, 'Error al eliminar servicio')
    }
  }

  const outsourced = order.materials?.filter((m: WorkOrderMaterial) => m.is_outsourced) ?? []
  const rows = outsourced.map((m): ProductionLineRow => ({
    ...lineValuesOf(m),
    canEdit: !m.purchase_order_number,
    canDelete: !m.purchase_order_number && m.source === 'MANUAL',
    note: m.purchase_order_number ? <Chip size="xs">OC {m.purchase_order_number}</Chip> : undefined,
  }))

  return (
    <div className="flex flex-1 flex-col gap-4">
      <StepHeader
        title="Asignación de Tercerizados"
        description="Servicios externos contratados para esta orden de producción. Al avanzar se genera la orden de compra."
        icon={Truck}
        rightContent={headerActions}
      />
      <div className="overflow-x-auto">
        <ProductionLinesTable
          kind="outsourced"
          rows={rows}
          editable={isViewingCurrentStage}
          saving={isAddingMaterial}
          repeatedWarning={(productId) => outsourced.some((m) => String(m.component) === productId)
            ? 'Ya hay una línea de este servicio: con el mismo proveedor y unidad se sumará.'
            : undefined}
          onSave={handleSave}
          onDelete={(key) => setServiceToDelete(outsourced.find((m) => String(m.id) === key) ?? null)}
        />
      </div>

      <ActionConfirmModal
        open={serviceToDelete !== null}
        onOpenChange={(open) => { if (!open) setServiceToDelete(null) }}
        onConfirm={async () => {
          if (serviceToDelete) await handleDelete(serviceToDelete.id)
        }}
        title="Eliminar servicio tercerizado"
        description={
          <>
            ¿Eliminar <strong>{serviceToDelete?.component_name}</strong> de la {getDomainConceptTitle('ot').toLowerCase()}?
            Esta acción no se puede deshacer.
          </>
        }
        variant="destructive"
        confirmText="Eliminar"
      />
    </div>
  )
}
