"use client"

import { useState } from 'react'
import type { ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import * as z from 'zod'
import { Pencil, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FormStack, ManufacturingSpecsEditor, StepHeader, type ManufacturingData } from '@/components/shared'
import { StageInstructionsPanel } from './StageInstructionsPanel'
import { productionApi } from '../../api/productionApi'
import { mfgDataFromStage } from '../../lib/mfgDataFromStage'
import { useWizardStore } from '../WorkOrderWizardStore'
import { StageEditActions } from '../StageEditActions'
import { toast } from 'sonner'
import type { WorkOrder } from '../../types'

const schema = z.object({})

interface PressStepProps {
  order: WorkOrder
  actionable?: boolean
  onRefresh?: () => void
  headerActions?: ReactNode
}

/** The approval lives in the step's bottom panel; the body shows what to print. */
export function PressStep({ order, actionable, onRefresh, headerActions }: PressStepProps) {
  const { stepMode, setStepMode } = useWizardStore()
  const editing = stepMode === 'edit-in-place'
  const form = useForm({ resolver: zodResolver(schema) })
  const [saving, setSaving] = useState(false)
  const [draft, setDraft] = useState<ManufacturingData>(() => mfgDataFromStage(order.stage_data))

  // Re-init form state when entering edit mode
  const [prevEditing, setPrevEditing] = useState(editing)
  if (editing !== prevEditing) {
    setPrevEditing(editing)
    if (editing) {
      setDraft(mfgDataFromStage(order.stage_data))
    }
  }

  const openEdit = () => {
    setDraft(mfgDataFromStage(order.stage_data))
    setStepMode('edit-in-place')
  }

  const handleSave = async () => {
    if (saving) return
    setSaving(true)
    try {
      await productionApi.updateSection(order.id, 'press', { press_specs: draft.specifications.press, ...(draft.print_type ? { print_type: draft.print_type } : {}) })
      toast.success('Impresión actualizada')
      setStepMode('view')
      onRefresh?.()
    } catch (err) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error
      toast.error(msg ?? 'Error al guardar los cambios')
    } finally {
      setSaving(false)
    }
  }

  const headerRight = actionable ? (
    <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={openEdit}>
      <Pencil className="h-3.5 w-3.5" /> Editar
    </Button>
  ) : (
    headerActions ?? null
  )

  return (
    <div className="flex flex-1 flex-col">
      <FormStack>
        <StepHeader
          title="Impresión"
          description="Indicaciones técnicas para el operador de prensa."
          icon={Printer}
          rightContent={editing ? <StageEditActions saving={saving} onCancel={() => setStepMode('view')} /> : headerRight}
        />
        {editing ? (
          <form id="wizard-edit-form" onSubmit={form.handleSubmit(handleSave)}>
            <ManufacturingSpecsEditor onlyPhase="press" value={draft} onChange={setDraft} />
          </form>
        ) : (
          <StageInstructionsPanel title="Indicaciones de impresión" text={order.stage_data?.press_specs} />
        )}
      </FormStack>
    </div>
  )
}
