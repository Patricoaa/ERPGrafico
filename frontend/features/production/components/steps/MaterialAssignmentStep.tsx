"use client"

import { useState } from 'react'
import type { ReactNode } from 'react'
import { Package } from 'lucide-react'
import { ActionConfirmModal, QuantityDisplay, StepHeader } from '@/components/shared'
import { formatCurrency } from '@/lib/money'
import { useMaterialOptions, useWorkOrderMutations } from '../../hooks'
import { MaterialEquivalentSelector } from './MaterialEquivalentSelector'
import { ProductionLinesTable, type ProductionLineRow, type ProductionLineValues } from '../shared/ProductionLinesTable'
import { lineValuesOf } from '../../lib/productionLines'

import { showApiError } from '@/lib/errors'
import type { WorkOrder, WorkOrderMaterial } from '../../types'
import { getDomainConceptTitle } from "@/lib/entity-registry"

interface MaterialAssignmentStepProps {
  order: WorkOrder
  isViewingCurrentStage: boolean
  onMaterialSaved: () => void
  onMaterialDeleted: () => void
  headerActions?: ReactNode
}

export function MaterialAssignmentStep({
  order, isViewingCurrentStage, onMaterialSaved, onMaterialDeleted, headerActions,
}: MaterialAssignmentStepProps) {
  const { addMaterial, updateMaterial, removeMaterial, changeMaterial } = useWorkOrderMutations(
    order.id,
    { onSuccess: onMaterialSaved }
  )

  const { data: optionsByMaterial } = useMaterialOptions(order.id, { enabled: isViewingCurrentStage })

  const [materialToDelete, setMaterialToDelete] = useState<WorkOrderMaterial | null>(null)

  const handleSave = async (values: ProductionLineValues, key: string | null) => {
    try {
      if (key) {
        await updateMaterial({ materialId: Number(key), quantity: values.qty, uomId: values.uomId })
      } else {
        await addMaterial({ productId: values.productId, quantity: values.qty, uomId: values.uomId })
      }
    } catch (err) {
      showApiError(err, 'Error al guardar material')
      throw err
    }
  }

  const handleDelete = async (materialId: number) => {
    try {
      await removeMaterial(materialId)
      onMaterialDeleted()
    } catch (err) {
      showApiError(err, 'Error al eliminar material')
    }
  }

  const stockMaterials = order.materials?.filter((m: WorkOrderMaterial) => !m.is_outsourced) ?? []
  const noteOf = (m: WorkOrderMaterial): ReactNode => {
    if (m.source !== 'BOM') return undefined
    const sharing = stockMaterials.filter(
      (o) => m.bom_line_group != null && o.bom_line_group === m.bom_line_group,
    ).length
    const origin = `De la ${getDomainConceptTitle('ldm').toLowerCase()}${
      sharing > 1 ? ` · repartida entre ${sharing} materiales` : ''
    }`
    const options = optionsByMaterial?.[String(m.id)]
    if (!options || !isViewingCurrentStage) return origin
    return (
      <span className="block">
        {origin}
        <span className="mt-1 block">
          <MaterialEquivalentSelector
            options={options}
            onChange={(componentId) => { void changeMaterial({ materialId: m.id, componentId }) }}
          />
        </span>
      </span>
    )
  }
  const rows = stockMaterials.map((m): ProductionLineRow => ({
    ...lineValuesOf(m),
    // Lines from the bill of materials are fixed by it.
    canEdit: m.source === 'MANUAL',
    canDelete: m.source === 'MANUAL',
    note: noteOf(m),
    available: (
      <span className={(m.stock_available ?? 0) >= m.quantity_planned ? 'text-success-text' : 'text-destructive'}>
        <QuantityDisplay value={m.stock_available ?? 0} decimals={2} />
      </span>
    ),
    cost: formatCurrency(m.total_cost ?? 0),
  }))

  return (
    <div className="flex flex-1 flex-col gap-4">
      <StepHeader
        title="Asignación de Materiales"
        description="Define los materiales de stock que se consumirán en esta producción."
        icon={Package}
        rightContent={headerActions}
      />
      <div className="overflow-x-auto">
        <ProductionLinesTable
          kind="material"
          rows={rows}
          editable={isViewingCurrentStage}
          showStock
          excludeProductId={order.main_product_id}
          repeatedWarning={(productId) => stockMaterials.some((m) => String(m.component) === productId)
            ? 'Ya está en la OT: la cantidad se sumará a la línea existente.'
            : undefined}
          onSave={handleSave}
          onDelete={(key) => setMaterialToDelete(stockMaterials.find((m) => String(m.id) === key) ?? null)}
        />
      </div>

      <ActionConfirmModal
        open={materialToDelete !== null}
        onOpenChange={(open) => { if (!open) setMaterialToDelete(null) }}
        onConfirm={async () => {
          if (materialToDelete) await handleDelete(materialToDelete.id)
        }}
        title="Eliminar material"
        description={
          <>
            ¿Eliminar <strong>{materialToDelete?.component_name}</strong> de la {getDomainConceptTitle('ot').toLowerCase()}?
            Esta acción no se puede deshacer.
          </>
        }
        variant="destructive"
        confirmText="Eliminar"
      />
    </div>
  )
}
