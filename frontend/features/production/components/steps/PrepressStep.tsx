"use client"

import { useState } from 'react'
import type { ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import * as z from 'zod'
import { FileText, Lock, Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ManufacturingSpecsEditor, StepHeader, isFolioStartMissing, FOLIO_START_REQUIRED, type ManufacturingData } from '@/components/shared'
import { getErrorMessage } from '@/lib/errors'
import { productionApi } from '../../api/productionApi'
import { mfgDataFromStage } from '../../lib/mfgDataFromStage'
import { useWizardStore } from '../WorkOrderWizardStore'
import { StageEditActions } from '../StageEditActions'
import { DesignFilesSection, keptDesignNames, noDesignFileChanges, saveDesignFiles } from '../shared/DesignFilesSection'
import type { WorkOrder } from '../../types'

const schema = z.object({})

interface PrepressStepProps {
  order: WorkOrder
  stageData: WorkOrder['stage_data']
  actionable?: boolean
  onRefresh?: () => void
  headerActions?: ReactNode
}

/**
 * The Pre-Press card of the configuration, read and edited as there. The approval lives in
 * the side panel.
 */
export function PrepressStep({ order, stageData, actionable, onRefresh, headerActions }: PrepressStepProps) {
  const { stepMode, setStepMode } = useWizardStore()
  const editing = stepMode === 'edit-in-place'
  // The server freezes the design requirement once Pre-Press starts.
  const designLocked = !['MATERIAL_ASSIGNMENT', 'MATERIAL_APPROVAL', 'OUTSOURCING_ASSIGNMENT'].includes(order.current_stage ?? '')
  const form = useForm({ resolver: zodResolver(schema) })
  const [saving, setSaving] = useState(false)
  const [data, setData] = useState<ManufacturingData>(() => mfgDataFromStage(stageData))
  const [files, setFiles] = useState(noDesignFileChanges)

  // Entering edit mode starts from the saved data (adjust state during render, no effect).
  const [prevEditing, setPrevEditing] = useState(editing)
  if (editing !== prevEditing) {
    setPrevEditing(editing)
    if (editing) {
      setData(mfgDataFromStage(stageData))
      setFiles(noDesignFileChanges())
    }
  }

  const handleSave = async () => {
    if (saving) return
    if (isFolioStartMissing(data)) {
      toast.error(FOLIO_START_REQUIRED)
      return
    }
    setSaving(true)
    try {
      await productionApi.updateSection(order.id, 'prepress', {
        design_needed: data.design_needed,
        folio_enabled: data.folio_enabled,
        folio_start: data.folio_start,
        prepress_specs: data.specifications.prepress,
        design_attachments: keptDesignNames(order, files),
      })
      await saveDesignFiles(order, files)
      toast.success('Pre-prensa actualizada')
      setStepMode('view')
      onRefresh?.()
    } catch (err) {
      toast.error(getErrorMessage(err) || 'Error al guardar los cambios')
    } finally {
      setSaving(false)
    }
  }

  const headerRight = editing ? (
    <StageEditActions saving={saving} onCancel={() => setStepMode('view')} />
  ) : actionable ? (
    <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={() => setStepMode('edit-in-place')}>
      <Pencil className="h-3.5 w-3.5" /> Editar
    </Button>
  ) : (
    headerActions ?? <Lock className="h-4 w-4 text-muted-foreground" />
  )

  return (
    <div className="flex flex-1 flex-col gap-6">
      <StepHeader
        title="Pre-Impresión"
        description="Diseño, folios y archivos para esta orden."
        icon={FileText}
        rightContent={headerRight}
      />
      <form id="wizard-edit-form" onSubmit={form.handleSubmit(handleSave)}>
        <ManufacturingSpecsEditor
          onlyPhase="prepress"
          value={editing ? data : mfgDataFromStage(stageData)}
          onChange={setData}
          disabled={!editing}
          folioError={editing && isFolioStartMissing(data) ? FOLIO_START_REQUIRED : undefined}
          designNeededLocked={designLocked ? "Se define antes de iniciar la Pre-Impresión." : undefined}
          designFilesSlot={<DesignFilesSection order={order} removeOnly {...(editing ? { changes: files, onChange: setFiles } : {})} />}
        />
      </form>
    </div>
  )
}
