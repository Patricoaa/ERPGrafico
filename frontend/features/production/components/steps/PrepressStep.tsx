"use client"

import { useState } from 'react'
import type { ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import * as z from 'zod'
import { Cloud, ExternalLink, FileText, Hash, Layers, Link2, Lock, Package, Pencil, Sparkles, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AttachmentField, AttachmentList, FormStack, LabeledInput, LabeledSwitch, StepHeader, uploadedFiles, type AttachmentValue } from '@/components/shared'
import { EntityReferencePicker, NextcloudFilePickerModal } from '@/components/selectors'
import { useNextcloudStatus } from '@/hooks/useNextcloud'
import { nextcloudFileUrl } from '@/hooks/nextcloudApi'
import { DocumentRefLink } from '@/features/documents'
import { cn, formatBytes } from '@/lib/utils'
import { productionApi } from '../../api/productionApi'
import { useWizardStore } from '../WorkOrderWizardStore'
import { toast } from 'sonner'
import type { WorkOrder, ProductionAttachment, WorkOrderTask } from '../../types'
import { ApprovalTaskListPanel } from './ApprovalTaskListPanel'

const schema = z.object({})

interface PrepressStepProps {
  order: WorkOrder
  stageData: WorkOrder['stage_data']
  actionable?: boolean
  onRefresh?: () => void
  headerActions?: ReactNode
  canComplete?: (task: WorkOrderTask) => boolean
  taskNotes?: Record<string | number, string>
  taskFiles?: Record<string | number, File | null>
  onNoteChange?: (taskId: string | number, note: string) => void
  onFileChange?: (taskId: string | number, file: File | null) => void
}

/** Fila de una referencia (entidad del ERP o archivo de Nextcloud): se abre por su destino, no por `file`. */
function ReferenceRow({ att, nextcloudBaseUrl }: { att: ProductionAttachment; nextcloudBaseUrl: string }) {
  const target = att.target
  const rowClass = 'flex items-center gap-2 surface-item px-3 py-2 text-xs'
  if (att.kind === 'NEXTCLOUD' && target && 'file_id' in target) {
    const url = nextcloudFileUrl(nextcloudBaseUrl, target.file_id)
    const name = <span className="flex-1 truncate font-medium" title={att.original_filename}>{att.original_filename}</span>
    const body = (<><Cloud className="h-3.5 w-3.5 shrink-0 text-primary" />{name}{url && <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}</>)
    return url
      ? <a href={url} target="_blank" rel="noopener noreferrer" className={cn(rowClass, 'pointer-events-auto transition-colors hover:border-primary/40')}>{body}</a>
      : <div className={rowClass}>{body}</div>
  }
  if (att.kind === 'ENTITY' && target && 'label' in target) {
    return (
      <div className={rowClass}>
        <Link2 className="h-3.5 w-3.5 shrink-0 text-primary" />
        <span className="flex-1 truncate"><DocumentRefLink label={target.label} id={target.id} display={att.original_filename} /></span>
      </div>
    )
  }
  return null
}

function FileGroup({ icon: Icon, title, files }: { icon: LucideIcon; title: string; files: ProductionAttachment[] }) {
  const { baseUrl } = useNextcloudStatus()
  if (files.length === 0) return null
  return (
    <section className="space-y-2">
      <h4 className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {title}
        <span className="tabular-nums">({files.length})</span>
      </h4>
      <div className="grid grid-cols-1 sm:grid-cols-1 gap-2">
        {files.map((att) => att.kind === 'NEXTCLOUD' || att.kind === 'ENTITY' ? (
          <ReferenceRow key={att.id} att={att} nextcloudBaseUrl={baseUrl} />
        ) : (
          <a
            key={att.id}
            href={att.file}
            target="_blank"
            rel="noopener noreferrer"
            className="pointer-events-auto flex items-center gap-2 surface-item px-3 py-2 text-xs transition-colors hover:border-primary/40"
          >
            <FileText className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="flex-1 truncate font-medium" title={att.original_filename}>{att.original_filename}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">{formatBytes(Number(att.file_size ?? 0))}</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          </a>
        ))}
      </div>
    </section>
  )
}

/** The approval lives in the step's bottom panel; the body shows the design files and instructions. */
export function PrepressStep({ order, stageData, actionable, onRefresh, headerActions, canComplete, taskNotes, taskFiles, onNoteChange, onFileChange }: PrepressStepProps) {
  const { stepMode, setStepMode } = useWizardStore()
  const editing = stepMode === 'edit-in-place'
  const form = useForm({ resolver: zodResolver(schema) })
  const [saving, setSaving] = useState(false)

  // edit form state
  const [designNeeded, setDesignNeeded] = useState(stageData?.design_needed ?? false)
  const [folioEnabled, setFolioEnabled] = useState(stageData?.folio_enabled ?? false)
  const [folioStart, setFolioStart] = useState(stageData?.folio_start ?? '')
  const [specs, setSpecs] = useState(stageData?.prepress_specs ?? '')
  const [newItems, setNewItems] = useState<AttachmentValue[]>([])
  const { enabled: nextcloudEnabled } = useNextcloudStatus()
  const [deletedIds, setDeletedIds] = useState<number[]>([])

  // Re-init form state when entering edit mode
  const [prevEditing, setPrevEditing] = useState(editing)
  if (editing !== prevEditing) {
    setPrevEditing(editing)
    if (editing) {
      setDesignNeeded(stageData?.design_needed ?? false)
      setFolioEnabled(stageData?.folio_enabled ?? false)
      setFolioStart(stageData?.folio_start ?? '')
      setSpecs(stageData?.prepress_specs ?? '')
      setNewItems([])
      setDeletedIds([])
    }
  }

  const currentOtFiles = (order.attachments ?? []).filter(
    (a) => !deletedIds.includes(a.id)
  )
  const checkoutFiles = order.checkout_files ?? []

  const openEdit = () => {
    setDesignNeeded(stageData?.design_needed ?? false)
    setFolioEnabled(stageData?.folio_enabled ?? false)
    setFolioStart(stageData?.folio_start ?? '')
    setSpecs(stageData?.prepress_specs ?? '')
    setNewItems([])
    setDeletedIds([])
    setStepMode('edit-in-place')
  }

  const handleSave = async () => {
    if (saving) return
    setSaving(true)
    try {
      await productionApi.updateSection(order.id, 'prepress', {
        design_needed: designNeeded,
        folio_enabled: folioEnabled,
        folio_start: folioStart,
        prepress_specs: specs,
      })
      const newFiles = uploadedFiles(newItems)
      if (newFiles.length > 0) {
        await productionApi.addDesignFiles(order.id, newFiles)
      }
      const entityRefs = newItems.flatMap((item) => (item.kind === 'entity' ? [{ label: item.label, id: item.id }] : []))
      const nextcloudRefs = newItems.flatMap((item) => (item.kind === 'nextcloud' ? [{ fileId: item.fileId, path: item.path }] : []))
      if (entityRefs.length > 0 || nextcloudRefs.length > 0) {
        await productionApi.addReferences(order.id, { entityRefs, nextcloudRefs })
      }
      for (const id of deletedIds) {
        await productionApi.removeAttachment(order.id, id)
      }
      toast.success('Pre-prensa actualizada')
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
    headerActions ?? <Lock className="h-4 w-4 text-muted-foreground" />
  )

  if (editing) {
    return (
      <div className="flex flex-1 flex-col">
        <FormStack>
          <StepHeader
            title="Pre-Impresión"
            description="Diseño, folios y archivos para esta orden."
            icon={FileText}
          />

          <form id="wizard-edit-form" onSubmit={form.handleSubmit(handleSave)}>
            <FormStack>
              <LabeledSwitch
                label="Diseño requerido"
                description="El cliente debe aprobar el diseño antes de avanzar."
                checked={designNeeded}
                onCheckedChange={setDesignNeeded}
                color="info"
              />

              <LabeledSwitch
                label="Numeración (folios)"
                description="El trabajo lleva numeración correlativa."
                checked={folioEnabled}
                onCheckedChange={setFolioEnabled}
                color="info"
              />

              {folioEnabled && (
                <LabeledInput
                  label="Folio inicial"
                  type="number"
                  placeholder="Ej. 1"
                  value={folioStart}
                  onChange={(e) => setFolioStart(e.target.value)}
                />
              )}

              <LabeledInput
                label="Indicaciones de pre-prensa"
                as="textarea"
                rows={3}
                placeholder="Instrucciones técnicas para el operador…"
                value={specs}
                onChange={(e) => setSpecs(e.target.value)}
              />

              {/* Existing OT attachments — can be removed */}
              {currentOtFiles.length > 0 && (
                <section className="space-y-2">
                  <h4 className="text-xs font-medium text-muted-foreground">Adjuntos de la OT</h4>
                  <AttachmentList
                    attachments={currentOtFiles.map((att) => ({ id: att.id, name: att.original_filename }))}
                    density="compact"
                    label="Adjuntos de la OT"
                    onRemove={(row) => setDeletedIds((prev) => [...prev, Number(row.id)])}
                  />
                </section>
              )}

              {/* New file uploads */}
              <AttachmentField
                label="Agregar archivo"
                multiple
                sources={["upload", "nextcloud", "entity"]}
                accept=".pdf,image/*,.ai,.eps,.indd,.cdr"
                value={newItems}
                onChange={setNewItems}
                nextcloudEnabled={nextcloudEnabled}
                renderNextcloudPicker={(args) => <NextcloudFilePickerModal {...args} />}
                renderEntityPicker={({ onPick, trigger }) => <EntityReferencePicker onPick={onPick} trigger={trigger} />}
              />
            </FormStack>
          </form>
        </FormStack>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      <StepHeader
        title="Pre-Impresión"
        description="Diseño, folios y archivos para esta orden."
        icon={FileText}
        rightContent={headerRight}
      />

      <section className="space-y-2">
        <dl className="grid grid-cols-1 gap-3 surface-panel px-4 py-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Sparkles className="h-3.5 w-3.5" /> Diseño</dt>
            <dd className={cn('mt-0.5', stageData?.design_needed && 'font-medium text-warning-text')}>
              {stageData?.design_needed ? 'Requerido · el cliente debe aprobarlo' : 'No requerido'}
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Hash className="h-3.5 w-3.5" /> Folios</dt>
            <dd className="mt-0.5 tabular-nums">
              {stageData?.folio_enabled ? (stageData.folio_start ? `Numerados desde ${stageData.folio_start}` : 'Numerados') : 'Sin folios'}
            </dd>
          </div>
          <div className="sm:col-span-3">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><FileText className="h-3.5 w-3.5" /> Indicaciones</dt>
            <dd className={cn('mt-0.5 whitespace-pre-line', !stageData?.prepress_specs && 'text-muted-foreground')}>
              {stageData?.prepress_specs || 'Sin indicaciones adicionales'}
            </dd>
          </div>
        </dl>
      </section>

      <FileGroup icon={Package} title="Archivos del checkout (compra)" files={checkoutFiles} />
      <FileGroup icon={Layers} title="Archivos de diseño y adjuntos de la OT" files={(order.attachments ?? [])} />

      <ApprovalTaskListPanel
        tasks={order.workflow_tasks ?? []}
        taskType="OT_PREPRESS_APPROVAL"
        canComplete={canComplete ?? (() => false)}
        taskNotes={taskNotes ?? {}}
        taskFiles={taskFiles ?? {}}
        onNoteChange={onNoteChange ?? (() => {})}
        onFileChange={onFileChange ?? (() => {})}
      />
    </div>
  )
}
