"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'

import { ClipboardCheck, Eye, Factory, FileText, Plus, Keyboard, Printer, Link2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

import {
  ActionConfirmModal,
  BaseModal,
  CancelButton,
  FormFooter,
  StatusBadge,
  DocumentActionsMenu,
  DrawerLayout,
  type DocumentActionItem,
  Banner,
  fadeInClass,
} from '@/components/shared'
import { formatQuantity } from '@/lib/money'
import { cn } from '@/lib/utils'
import { formatEntityDisplay, getDomainConceptTitle, getDomainConceptCode } from '@/lib/entity-registry'
import { showApiError } from '@/lib/errors'
import { useVatRate } from '@/hooks/useVatRate'
import { Collection, useEntityCollection } from '@/components/entity-view'
import { outsourcedPurchaseEntity, outsourcedPurchaseViews, toOutsourcedPurchaseLines } from '../entity-view/outsourcedPurchase.entity'
import { useAuth } from '@/contexts/AuthContext'
import { useOnEntityStackClose } from '@/hooks/useOnEntityStackClose'
import { DocumentPreviewModal, DocumentRelationsTab, useDocumentOutput, useDocumentRelations, relationsTotal } from '@/features/documents'
import { useWorkOrderMutations, productionApi } from '../hooks'
import { completeTask } from '@/features/workflow'

import { WizardProcessSidebar } from './WizardProcessSidebar'
import { WizardStageActions } from './WizardStageActions'
import { MobileStageDrawer } from './MobileStageDrawer'
import { WizardStickyFooter } from './WizardStickyFooter'
import { WizardRightSidebar, WizardDraftSidebar, ApprovalContent } from './WizardRightSidebar'
import {
  MaterialAssignmentStep,
  MaterialApprovalStep,
  OutsourcingAssignmentStep,
  OutsourcingVerificationStep,
  PrepressStep,
  PressStep,
  PostpressStep,
  RectificationStep,
  FinishedStep,
} from './steps'
import {
  useWizardStore, useWizardStoreApi, createWizardStore, WizardStoreContext,
  selectPendingTasks, unmetRequirements, isBlockedApproval,
} from './WorkOrderWizardStore'
import type { WorkOrder, WorkOrderMaterial, WorkOrderStage, WorkOrderTask, WizardMode } from '../types'
import type { WorkOrderInitialData } from '@/types/forms'
import type { Contact } from '@/features/contacts'
import { STAGES_ORDERED } from '../constants/stages'
import { getStepCapabilities } from '../lib/stepGovernance'
import { stageTaskType } from '../lib/stageTask'

import { OriginSelectionStep } from './steps/OriginSelectionStep'
import { SaleOrderProductStep } from './steps/SaleOrderProductStep'
import { ProductSelectionStep } from './steps/ProductSelectionStep'
import { ManufacturingConfigStep } from './steps/ManufacturingConfigStep'
import { configFromSaleLine } from '../lib/saleLineConfig'

// ── Constants ─────────────────────────────────────────────────────────────────

const RAIL_COLLAPSED_STORAGE_KEY = 'erpgrafico.production.railCollapsed'
const RIGHT_RAIL_COLLAPSED_STORAGE_KEY = 'erpgrafico.production.rightRailCollapsed'

const STEP_ORIGIN: WorkOrderStage = {
  id: 'ORIGIN_SELECTION',
  label: 'Origen de Fabricación',
  icon: Factory,
  alwaysShow: true,
  isCreationStep: true,
}

function getProductSelectionStage(otType: 'LINKED' | 'NONE' | null): WorkOrderStage {
  if (otType === 'LINKED') {
    return {
      id: 'SALE_ORDER_PRODUCT',
      label: `Selección de ${getDomainConceptTitle('ov')} y Producto`,
      icon: FileText,
      alwaysShow: true,
      isCreationStep: true,
    }
  }
  return {
    id: 'PRODUCT_SELECTION',
    label: otType === 'NONE' ? 'Selección de Producto (Stock)' : 'Selección de Producto',
    icon: Plus,
    alwaysShow: true,
    isCreationStep: true,
  }
}

const STEP_MFG_CONFIG: WorkOrderStage = {
  id: 'MFG_CONFIG',
  label: 'Configurar Fabricación',
  icon: Printer,
  alwaysShow: true,
  isCreationStep: true,
}

const BASE_STAGES: WorkOrderStage[] = STAGES_ORDERED.filter(s => s.id !== 'CANCELLED')

function getCreateStages(otType: 'LINKED' | 'NONE' | null): WorkOrderStage[] {
  if (otType === null) return [STEP_ORIGIN]

  const virtualSteps: WorkOrderStage[] = [
    STEP_ORIGIN,
    getProductSelectionStage(otType),
    STEP_MFG_CONFIG,
  ]
  return [...virtualSteps, ...BASE_STAGES.filter((s) => s.alwaysShow)]
}

function getUnifiedStages(
  chosenOtType: 'LINKED' | 'NONE' | null,
  order: WorkOrder | null
): WorkOrderStage[] {
  const effectiveType = chosenOtType ?? (order?.sale_order ? 'LINKED' : 'NONE')
  const creationSteps: WorkOrderStage[] = [
    { ...STEP_ORIGIN, alwaysShow: true },
    { ...getProductSelectionStage(effectiveType), alwaysShow: true },
    { ...STEP_MFG_CONFIG, alwaysShow: true },
  ]

  // Build workflow steps (filtered if order is available, otherwise alwaysShow)
  const workflowStages = order
    ? [...getFilteredStages(order)]
    : [...BASE_STAGES.filter((s) => s.alwaysShow)]

  return [...creationSteps, ...workflowStages]
}

function getFilteredStages(order: WorkOrder): WorkOrderStage[] {
  // The server owns the stage graph; its plan is what transitions accept.
  if (order.stage_plan?.length) {
    return BASE_STAGES.filter((stage) => order.stage_plan?.some((id) => id === stage.id))
  }
  return BASE_STAGES.filter((stage) => {
    if (stage.alwaysShow) return true
    if (stage.id === 'MATERIAL_APPROVAL') {
      return (order.materials ?? []).some((m: WorkOrderMaterial) => !m.is_outsourced) ||
        order.current_stage === 'MATERIAL_APPROVAL'
    }
    if (stage.id === 'PREPRESS') return order.current_stage === 'PREPRESS' || order.requires_prepress
    if (stage.id === 'PRESS') return order.current_stage === 'PRESS' || order.requires_press
    if (stage.id === 'POSTPRESS') return order.current_stage === 'POSTPRESS' || order.requires_postpress
    if (stage.id === 'OUTSOURCING_VERIFICATION') {
      return order.current_stage === 'OUTSOURCING_VERIFICATION' ||
        (order.materials ?? []).some((m: WorkOrderMaterial) => m.is_outsourced)
    }
    // Always part of the flow: FINISHED is only reachable from RECTIFICATION
    if (stage.id === 'RECTIFICATION') return true
    return false
  })
}

const EDITABLE_STAGES = ['MATERIAL_ASSIGNMENT', 'MATERIAL_APPROVAL', 'PREPRESS']

type RefValue = string | number | { id: string | number } | null | undefined

/** Id of a reference that may come expanded ({ id }) or as a plain id. */
function refId(value: RefValue): string | undefined {
  if (value === null || value === undefined || value === '') return undefined
  return String(typeof value === 'object' ? value.id : value)
}

const APPROVAL_PERMISSION_BLOCKED_MESSAGE =
  'Hay aprobaciones pendientes que tu usuario no puede completar. Solicita que las apruebe la persona o grupo responsable.'

function getStockShortfallMessage(materials: WorkOrderMaterial[]): string {
  const names = materials.slice(0, 3).map((material) => material.component_name)
  const remaining = materials.length - names.length
  const listedNames = names.length > 0
    ? ` (${names.join(', ')}${remaining > 0 ? ` y ${remaining} más` : ''})`
    : ''

  return `Stock insuficiente para ${materials.length} ${materials.length === 1 ? 'componente' : 'componentes'}${listedNames}. Repón existencias en la bodega asignada a la OT y vuelve a comprobar.`
}

// ── Props ─────────────────────────────────────────────────────────────────────

interface WorkOrderWizardProps {
  mode: WizardMode
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (workOrderId?: number) => void
  /** La OT acaba de crearse (modo `create`). Quien monta el wizard decide si sigue aquí o abre su pestaña (ADR-0168). */
  onCreated?: (workOrderId: number) => void
}

// ── Component ─────────────────────────────────────────────────────────────────

export function WorkOrderWizard(props: WorkOrderWizardProps) {
  const [store] = useState(createWizardStore)
  return (
    <WizardStoreContext.Provider value={store}>
      <WorkOrderWizardContent {...props} />
    </WizardStoreContext.Provider>
  )
}

/** What identifies the wizard's subject. Hosts pass `mode` as a literal, so its identity means nothing. */
function getModeKey(mode: WizardMode): string {
  return mode.kind === 'manage'
    ? `manage:${mode.orderId}`
    : ['create', mode.defaultOtType, mode.defaultProductId, refId(mode.initialData?.sale_order), refId(mode.initialData?.sale_line)].join(':')
}

function WorkOrderWizardContent({ mode, open, onOpenChange, onSuccess, onCreated }: WorkOrderWizardProps) {
  const storeApi = useWizardStoreApi()
  const { user } = useAuth()
  const { multiplier: vatMultiplier } = useVatRate()
  const [isDuplicateModalOpen, setIsDuplicateModalOpen] = useState(false)
  // localOrderId: null = create mode, number = manage mode
  const [localOrderId, setLocalOrderId] = useState<number | null>(
    mode.kind === 'manage' ? mode.orderId : null
  )
  const isCreating = localOrderId === null

  // ── mutations (all write ops via hook) ─────────────────────────────────────
  const mutations = useWorkOrderMutations(localOrderId ?? 0, { onSuccess: () => { fetchOrder(); onSuccess?.() } })

  // ── store ──────────────────────────────────────────────────────────────────
  const {
    order, loading, viewingStepIndex, stepMode,
    taskNotes, taskAttachments, taskConfirmations,
    isAnnulModalOpen, isBackwardModalOpen, pendingPrevStage,
    showPOPreview, outsourcedPending,
    rectificationAdjustments, rectificationProducedQty, rectificationOutsourcedAdjustments,
    // Creation flow state
    chosenOtType, mfgConfig, selectedProduct, selectedSaleOrder, selectedSaleLine,
    setOrder, setLoading, setViewingStepIndex, navigateToStep,
    setTaskNote, setTaskAttachments,
    setIsAnnulModalOpen, setIsBackwardModalOpen, setPendingPrevStage,
    setShowPOPreview, setOutsourcedPending,
    setRectificationAdjustments, setRectificationProducedQty, setRectificationOutsourcedAdjustments,
    // Creation flow actions
    setChosenOtType, setSelectedSaleOrder, setSelectedSaleLine, setSelectedProduct, setProductDescription, setMfgConfig,
    setSelectedContact, setQuantity, setUomId, setStartDate, setDueDate, setInternalNotes, setMfgDefaultsFor,
    setTaskConfirmation,
  } = useWizardStore()

  // ADR-0169: PDF de la OT desde la salida documental (reemplaza a /production/orders/{id}/print_pdf/)
  const orderId = order?.id
  const outputRef = useMemo(() => (orderId ? { label: 'production.workorder', id: orderId } : null), [orderId])
  const output = useDocumentOutput(outputRef)
  // Preview of the outsourced purchase orders (entity-view, read only).
  const outsourcedLines = useMemo(() => toOutsourcedPurchaseLines(outsourcedPending, vatMultiplier), [outsourcedPending, vatMultiplier])
  const outsourcedCollection = useEntityCollection(outsourcedPurchaseEntity, { rows: outsourcedLines, rowCount: outsourcedLines.length }, { pagination: { mode: 'none' } })

  const [showCheatsheet, setShowCheatsheet] = useState(false)
  const [wizardTab, setWizardTab] = useState('stages')
  const [railCollapsed, setRailCollapsed] = useState(false)
  const [rightRailCollapsed, setRightRailCollapsed] = useState(false)
  const { data: relationsData } = useDocumentRelations('production.workorder', order?.id ?? null)

  // Restore the left rail preference after mount (avoids SSR/client hydration mismatch).
  useEffect(() => {
    try {
      if (window.localStorage.getItem(RAIL_COLLAPSED_STORAGE_KEY) === '1') {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- restore a browser preference after mount to avoid an SSR/client hydration mismatch
        setRailCollapsed(true)
      }
    } catch {
      // Storage can be unavailable (private mode); keep the expanded default.
    }
  }, [])

  const toggleRail = useCallback(() => {
    setRailCollapsed((previous) => {
      const next = !previous
      try {
        window.localStorage.setItem(RAIL_COLLAPSED_STORAGE_KEY, next ? '1' : '0')
      } catch {
        // Ignore storage failures; the in-memory preference still works.
      }
      return next
    })
  }, [])

  const toggleRightRail = useCallback(() => {
    setRightRailCollapsed((previous) => {
      const next = !previous
      try {
        window.localStorage.setItem(RIGHT_RAIL_COLLAPSED_STORAGE_KEY, next ? '1' : '0')
      } catch {
        // Ignore storage failures; the in-memory preference still works.
      }
      return next
    })
  }, [])

  // ── derived ────────────────────────────────────────────────────────────────
  const STAGES = useMemo(
    () => isCreating
      ? getCreateStages(chosenOtType)
      : getUnifiedStages(chosenOtType, order),
    [isCreating, chosenOtType, order]
  )
  const actualStepIndex = isCreating
    ? viewingStepIndex
    : STAGES.findIndex((s) => s.id === order?.current_stage)
  const isViewingCurrentStage = viewingStepIndex === actualStepIndex
  const pendingTasks = selectPendingTasks(order)
  const stockShortfallMaterials = order?.materials?.filter((material) =>
    !material.is_outsourced && !material.is_available,
  ) ?? []
  const materialApprovalBlockedReason = stockShortfallMaterials.length > 0
    ? getStockShortfallMessage(stockShortfallMaterials)
    : undefined
  const currentStageId = STAGES[viewingStepIndex]?.id
  const isTerminalOrder = order?.status === 'FINISHED' || order?.status === 'CANCELLED'
  // A closed stage is read-only; its only action is "Reabrir etapa". Materials and services
  // stay adjustable in place while the server still allows it.
  const showStageNotice = !isCreating && !!order && !isViewingCurrentStage
  const viewedCaps = showStageNotice && order ? getStepCapabilities(currentStageId as string, order) : null
  const editableInline = !!viewedCaps?.canEdit
  const isBasicInfoEditable = !isCreating && EDITABLE_STAGES.includes(order?.current_stage ?? '')

  const canUserCompleteTask = (task: WorkOrderTask): boolean => {
    if (!user) return false
    if (isBlockedApproval(task)) return false
    const latestReopenId = (task.events_data ?? [])
      .filter((event) => event.action === 'REOPENED')
      .reduce((latest, event) => Math.max(latest, event.id), 0)
    if ((task.events_data ?? []).some(
      (event) => event.action === 'COMPLETED' && event.user === user.id && event.id > latestReopenId
    )) return false
    if (user.is_superuser) return true
    if (task.assigned_to === user.id) return true
    const userGroups = user.groups ?? []
    return userGroups.some((group) => group.id === task.assigned_group)
  }

  const canApproveAll = pendingTasks.every(canUserCompleteTask)

  // Approval tasks belonging specifically to the stage currently being viewed.
  // When viewing stages that have no approval tasks (or non-approval stages), this will be empty,
  // ensuring the approval collapsible only visualizes on its own stage.
  const viewedStageTasks = useMemo(() => {
    if (!currentStageId) return []
    const type = stageTaskType(currentStageId)
    return (order?.workflow_tasks ?? []).filter((t: WorkOrderTask) => t.task_type === type)
  }, [order, currentStageId])

  // All stage history entries of the order — for the segmented history timeline.
  const allStageHistory = useMemo(
    () => order?.stage_history ?? [],
    [order]
  )

  // Blocking reason shown next to "Siguiente" when mandatory approval fields are unfilled.
  const approvalBlockedReason = useMemo(() => {
    if (!isViewingCurrentStage) return undefined
    return pendingTasks
      .flatMap((t) => unmetRequirements(t, taskNotes, taskAttachments, taskConfirmations).map((key) => t.requirements?.[key]))
      .find(Boolean) as string | undefined
  }, [isViewingCurrentStage, pendingTasks, taskNotes, taskAttachments, taskConfirmations])

  // The current stage is waiting for an approval: the panel shows up on its own.
  const needsApproval = isViewingCurrentStage && !isTerminalOrder && pendingTasks.length > 0
  const [approvalRailDismissedStage, setApprovalRailDismissedStage] = useState<string | null>(null)
  const forceRailOpen = needsApproval && approvalRailDismissedStage !== currentStageId
  const [isApprovalModalOpen, setIsApprovalModalOpen] = useState(false)
  const [isRestartApprovalOpen, setIsRestartApprovalOpen] = useState(false)

  // Actions rendered inside each step's StepHeader.rightContent — view/edit toggle and reopen.
  const stageHeaderActions = useMemo((): ReactNode => {
    if (isCreating || !order || isViewingCurrentStage || !viewedCaps) return null
    const reopenStage = () => { setPendingPrevStage(currentStageId as string); setIsBackwardModalOpen(true) }
    const toggleEdit = (editing: boolean) => navigateToStep(viewingStepIndex, editing ? 'edit-in-place' : 'view')

    // While editing, ManufacturingConfigSummary renders its own Cancel+Save in the header
    // (it ignores headerActions when editing=true). For other editable stages the toggle
    // stays; suppress "Volver" to avoid navigating away mid-edit.
    if (stepMode === 'edit-in-place') {
      return (
        <WizardStageActions
          isTerminal={isTerminalOrder}
          capabilities={viewedCaps}
          editing
          onEditingChange={toggleEdit}
          onReopen={reopenStage}
        />
      )
    }

    return (
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setViewingStepIndex(actualStepIndex)}
          className="gap-1.5 h-control-sm text-xs"
        >
          <Eye className="h-3.5 w-3.5" />Etapa actual
        </Button>
        <WizardStageActions
          isTerminal={isTerminalOrder}
          capabilities={viewedCaps}
          editing={false}
          onEditingChange={toggleEdit}
          onReopen={reopenStage}
        />
      </div>
    )
  }, [isCreating, order, isViewingCurrentStage, viewedCaps, isTerminalOrder, stepMode, viewingStepIndex, actualStepIndex, currentStageId, setPendingPrevStage, setIsBackwardModalOpen, navigateToStep, setViewingStepIndex])

  // ── data fetching ──────────────────────────────────────────────────────────
  const fetchOrder = async () => {
    if (!localOrderId) return
    setLoading(true)
    try {
      const orderData = await productionApi.getWorkOrder(localOrderId)
      const orderRecord = orderData as unknown as Record<string, unknown>
      setOrder(orderData as unknown as WorkOrder)

      // Infer order type from data so STAGES stays consistent
      const inferredType = orderRecord.sale_order ? "LINKED" as const : "NONE" as const
      setChosenOtType(inferredType)

      // Resolve index using the same STAGES the component uses
      const stages = getUnifiedStages(inferredType, orderData as unknown as WorkOrder)
      // Every load follows the order to its current stage.
      const resolvedIndex = stages.findIndex((s) => s.id === (orderData as unknown as WorkOrder).current_stage)
      setViewingStepIndex(resolvedIndex >= 0 ? resolvedIndex : 1)
    } catch {
      toast.error('No se pudo cargar la información de la OT')
    } finally {
      setLoading(false)
    }
  }
  // Al volver de la ficha de la orden (ADR-0083) se recarga la OT
  useOnEntityStackClose(() => { void fetchOrder() })

  // Local state follows the props during render (no effect needed). Only a change of subject
  // restarts the wizard: closing it, switching tabs or a host re-render keep the work.
  const modeKey = getModeKey(mode)
  const [prevModeKey, setPrevModeKey] = useState(modeKey)
  if (modeKey !== prevModeKey) {
    setPrevModeKey(modeKey)
    setLocalOrderId(mode.kind === 'manage' ? mode.orderId : null)
  }

  const initializedKeyRef = useRef<string | null>(null)
  useEffect(() => {
    // chosenOtType of a managed OT is set by fetchOrder once the order loads
    if (!open || mode.kind !== 'create' || initializedKeyRef.current === modeKey) return
    initializedKeyRef.current = modeKey
    // Opened from a sale order ("Crear OT") or a product ("Fabricar"): start on the
    // selection step of that origin instead of asking for it again.
    const fromSaleOrder = !!refId(mode.initialData?.sale_order)
    const otType = fromSaleOrder ? 'LINKED' : (mode.defaultOtType || null)
    setChosenOtType(otType)
    setSelectedSaleOrder(null)
    setSelectedSaleLine(null)
    setSelectedProduct(null)
    setMfgConfig(null)
    setSelectedContact(null)
    setQuantity("")
    setUomId("")
    setStartDate(null)
    setDueDate(null)
    setInternalNotes("")
    setViewingStepIndex(fromSaleOrder || (otType === 'NONE' && mode.defaultProductId) ? 1 : 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modeKey, open])

  useEffect(() => {
    if (open) {
      if (localOrderId) {
        fetchOrder()
      } else {
        setLoading(false)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, localOrderId])

  // ── handlers ───────────────────────────────────────────────────────────────
  const [approving, setApproving] = useState(false)
  const transitioning = loading || approving || mutations.isTransitioning || mutations.isRectifying

  // Moving forward requires the current stage's approvals (the server enforces it too).
  // Returns false when they could not be completed, after telling the user why.
  const approvePendingTasks = async (): Promise<boolean> => {
    const toApprove = pendingTasks.filter(canUserCompleteTask)
    if (toApprove.length === 0) return true

    // Read fresh state to avoid stale closure capturing the values at mount time.
    const { taskAttachments: freshAttachments, taskConfirmations: freshConfs, taskNotes: freshNotes } = storeApi.getState()

    // Pre-flight: reject immediately if any mandatory field is still empty.
    for (const t of toApprove) {
      const unmet = unmetRequirements(t, freshNotes, freshAttachments, freshConfs)
      if (unmet.length > 0) {
        toast.error(t.requirements?.[unmet[0]] ?? 'Complete todos los campos requeridos de aprobación.')
        return false
      }
    }

    setApproving(true)
    try {
      const results = await Promise.all(toApprove.map((t) => {
        const attachments = freshAttachments[t.id]
        return completeTask(
          t.id as number,
          freshNotes[t.id],
          attachments,
          freshConfs[t.id],
        )
      }))
      if (results.some((result) => result.status === 'pending')) {
        await fetchOrder()
        toast.info('Aprobación registrada. Se requiere otra persona del grupo para avanzar.')
        return false
      }
      return true
    } catch (err) {
      showApiError(err, 'No se pudieron completar las aprobaciones de la etapa')
      return false
    } finally {
      setApproving(false)
    }
  }

  const handleTransition = async (nextStageId: string, data: Record<string, unknown> = {}, notes?: string) => {
    if (!order) return

    const nextIndex = STAGES.findIndex((s) => s.id === nextStageId)
    const currentIndex = STAGES.findIndex((s) => s.id === order.current_stage)
    const isMovingForward = nextIndex > currentIndex

    if (isMovingForward) {
      const unapprovable = pendingTasks.filter((t) => !canUserCompleteTask(t))
      if (unapprovable.length > 0) { toast.error(APPROVAL_PERMISSION_BLOCKED_MESSAGE); return }
    }

    if (order.current_stage === 'MATERIAL_APPROVAL' && isMovingForward) {
      const missing = order.materials?.filter((m: WorkOrderMaterial) => !m.is_outsourced && !m.is_available) ?? []
      if (missing.length > 0) { toast.error(getStockShortfallMessage(missing)); return }
    }

    if (order.current_stage === 'OUTSOURCING_ASSIGNMENT' && isMovingForward) {
      const pending = order.materials?.filter((m: WorkOrderMaterial) => m.is_outsourced && !m.purchase_order_number) ?? []
      if (pending.length > 0 && !showPOPreview) { setOutsourcedPending(pending); setShowPOPreview(true); return }
    }

    if (transitioning) return
    if (isMovingForward && !(await approvePendingTasks())) return
    try {
      const res: unknown = await mutations.transition({ nextStageId, data, notes })
      const targetStage = (res as { current_stage?: string })?.current_stage || nextStageId
      const targetIdx = STAGES.findIndex((s) => s.id === targetStage)
      if (targetIdx >= 0) {
        setViewingStepIndex(targetIdx)
      }
    } catch {
      // The mutation already showed the error
    }
  }

  // Closing never throws work away silently: Esc / the close button first leave an in-progress
  // edit, then ask before discarding a work order that is still being created.
  const [discardOpen, setDiscardOpen] = useState(false)
  const hasCreationDraft = isCreating && !!(selectedProduct || mfgConfig)
  const handleOpenChange = (next: boolean) => {
    if (next) { onOpenChange(true); return }
    if (stepMode === 'edit-in-place') { navigateToStep(viewingStepIndex, 'view'); return }
    if (hasCreationDraft) { setDiscardOpen(true); return }
    onOpenChange(false)
  }

  // ── keyboard navigation ────────────────────────────────────────────────────
  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === '?' && !e.ctrlKey && !e.altKey && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
        setShowCheatsheet((v) => !v); return
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'b') {
        e.preventDefault()
        toggleRail()
        return
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'i') {
        e.preventDefault()
        toggleRightRail()
        return
      }
      if (!e.ctrlKey) return
      if (e.key === 'ArrowRight' && isViewingCurrentStage && order?.status !== 'FINISHED' && order?.status !== 'CANCELLED') {
        // Same path as the footer button: it knows what is blocked and asks for confirmation.
        if (!order) return
        e.preventDefault()
        document.getElementById('wizard-next')?.click()
      }
      if (e.key === 'ArrowLeft' && viewingStepIndex > 0) {
        setViewingStepIndex((v) => v - 1)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, viewingStepIndex, isViewingCurrentStage, order, pendingTasks, toggleRail, toggleRightRail, setViewingStepIndex])

  const handleRectifyAndFinish = async () => {
    if (!order || transitioning) return
    const unapprovable = pendingTasks.filter((t) => !canUserCompleteTask(t))
    if (unapprovable.length > 0) { toast.error(APPROVAL_PERMISSION_BLOCKED_MESSAGE); return }
    try {
      await mutations.rectify({
        materialAdjustments: rectificationAdjustments,
        outsourcedAdjustments: rectificationOutsourcedAdjustments,
        producedQuantity: rectificationProducedQty,
        notes: 'Rectificación desde wizard',
      })
      if (!(await approvePendingTasks())) return
      await mutations.transition({ nextStageId: 'FINISHED' })
    } catch {
      // The mutation already showed the error
    }
  }

  // Errors are shown by the mutations themselves; the handlers only keep the modal open.
  const handleAnnul = async (reason?: string) => {
    try {
      await mutations.annul(reason ?? '')
      setIsAnnulModalOpen(false)
    } catch { /* shown by the mutation */ }
  }

  const handleDuplicate = async () => {
    try {
      await mutations.duplicateOrder()
      setIsDuplicateModalOpen(false)
    } catch { /* shown by the mutation */ }
  }



  // ── render ─────────────────────────────────────────────────────────────────
  // An OT that exists but is not loaded yet (right after creating it, or while fetching)
  // has no data for the workflow steps, which all assume `order`.
  if (!order && (loading || !isCreating)) return null

  const stageData = order?.stage_data ?? {}
  const productName = order?.product_name ?? order?.sale_line?.product?.name ?? 'Producto'
  const orderHasMaterials = (order?.materials ?? []).length > 0

  return (
    <>
      <BaseModal
        open={open}
        onOpenChange={handleOpenChange}
        asDialog
        // Un clic en el fondo no la cierra: se sale con ✕ o Esc (ADR-0234).
        onInteractOutside={(event) => event.preventDefault()}
        size="3xl"
        footerClassName="border-t border-border"
        // Altura fija: el modal no salta entre pasos y la grilla de productos tiene con qué medirse.
        className="h-[90vh]"
        variant="wizard"
        hideScrollArea
        contentClassName="p-0 overflow-hidden"
        icon={Factory}
        title={
          order
            ? formatEntityDisplay('production.workorder', order as unknown as Record<string, unknown>)
            : `Nueva ${getDomainConceptTitle('ot')}`
        }
        description={
          order
            ? [
              getDomainConceptTitle('ot'),
              order.sale_customer_name || 'Manual',
              order.quantity != null && `${formatQuantity(order.quantity, Number.isInteger(order.quantity) ? 0 : 2)} ${order.uom_name ?? ''}`.trim(),
            ].filter(Boolean).join(' · ')
            : 'Planificación de Producción'
        }
        headerActions={
          order ? (
            <div className="flex items-center gap-2">
              <StatusBadge status={order.status} variant="badge" />
              {/* Sin «Ver OV»: la OV y el resto de documentos se abren desde la pestaña Relaciones. */}
              <DocumentActionsMenu
                actions={(() => {
                  const items: DocumentActionItem[] = []

                  items.push({
                    id: 'duplicate',
                    label: 'Duplicar',
                    onClick: () => setIsDuplicateModalOpen(true),
                    disabled: mutations.isDuplicating,
                  })

                  // Same rule the server applies (limit stage, no consumptions)
                  if (order.status !== 'FINISHED' && order.status !== 'CANCELLED' && order.is_cancellable !== false && !order.has_consumptions) {
                    items.push({
                      id: 'annul',
                      label: 'Anular',
                      onClick: () => setIsAnnulModalOpen(true),
                      disabled: mutations.isAnnuling,
                      destructive: true,
                    })
                  }

                  return items
                })()}
                output={{ onPreview: output.preview, onDownload: output.download, onPrint: output.print }}
              />
            </div>
          ) : undefined
        }
        footer={
          <WizardStickyFooter
            isViewingCurrentStage={isViewingCurrentStage}
            pendingTasks={pendingTasks}
            approvalBlockedReason={approvalBlockedReason}
            materialApprovalBlockedReason={materialApprovalBlockedReason}
            canApproveAll={canApproveAll}
            order={order}
            viewingStepIndex={viewingStepIndex}
            actualStepIndex={actualStepIndex}
            stages={STAGES}
            transitioning={transitioning}
            onTransition={handleTransition}
            onBack={() => setViewingStepIndex(Math.max(0, viewingStepIndex - 1))}
            isMaterialApprovalIncomplete={currentStageId === 'MATERIAL_APPROVAL' && stockShortfallMaterials.length > 0}
            hasMaterials={orderHasMaterials}
            isRectificationStep={currentStageId === 'RECTIFICATION'}
            onRectifyAndFinish={handleRectifyAndFinish}
            isCreating={isCreating}
            isBasicInfoEditable={isBasicInfoEditable}
            chosenOtType={chosenOtType}
            onStepChange={setViewingStepIndex}
            tabDisabled={wizardTab !== 'stages'}
          />
        }
      >
        <DrawerLayout
          leftRail={
            <WizardProcessSidebar
              stages={STAGES}
              viewingStepIndex={viewingStepIndex}
              actualStepIndex={actualStepIndex}
              stepMode={stepMode}
              onStepClick={(index) => navigateToStep(index, 'view')}
              order={order}
              collapsed={railCollapsed}
              onToggleCollapsed={toggleRail}
            />
          }
          leftRailRaw
          leftRailWidth={railCollapsed ? "w-14" : "w-64"}
          activeTab={wizardTab}
          onTabChange={setWizardTab}
          noPadding
          tabs={[
            {
              value: 'stages',
              label: 'Producción',
              icon: Factory,
              noPadding: true,
              className: 'overflow-hidden',
              content: (
                <>
                {/* Center content */}
          <div className="flex-1 flex flex-col overflow-hidden relative">
            <div className="flex flex-1 flex-col min-h-0 px-6 relative">
              {/* Mobile navigation */}
              <div className="md:hidden sticky top-0 z-10 bg-background/95 backdrop-blur p-3 mb-4">
                <MobileStageDrawer
                  stages={STAGES}
                  viewingStepIndex={viewingStepIndex}
                  actualStepIndex={actualStepIndex}
                  stepMode={stepMode}
                  order={order}
                  isCreating={isCreating}
                  chosenOtType={chosenOtType}
                  onStepClick={(index) => navigateToStep(index, 'view')}
                />
              </div>

              {/* Below lg there is no right rail: the approval opens from here */}
              {needsApproval && (
                <div className="flex justify-end pt-1 lg:hidden">
                  <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setIsApprovalModalOpen(true)}>
                    <ClipboardCheck className="h-3.5 w-3.5" />Aprobación pendiente
                  </Button>
                </div>
              )}

              {/* Header actions for workflow stages — rendered OUTSIDE the masked zone so
                  pointer-events-none on the content div never blocks these buttons. */}
              {stageHeaderActions
                && currentStageId !== 'ORIGIN_SELECTION'
                && currentStageId !== 'SALE_ORDER_PRODUCT'
                && currentStageId !== 'PRODUCT_SELECTION'
                && currentStageId !== 'MFG_CONFIG'
                && (
                  <div className="flex justify-end pb-1 pt-1">
                    {stageHeaderActions}
                  </div>
                )}

              <div
                  key={viewingStepIndex}
                  className={cn(
                    'flex flex-col flex-1 min-h-0 overflow-y-auto space-y-6 pb-6',
                    fadeInClass({ from: "right", duration: 200, ease: "premium" }),
                    // Lock creation steps (other than MFG_CONFIG which has its own summary)
                    // once the OT has been created — they become read-only history.
                    !isCreating && (
                      currentStageId === 'ORIGIN_SELECTION'
                      || currentStageId === 'SALE_ORDER_PRODUCT'
                      || currentStageId === 'PRODUCT_SELECTION'
                    ) && 'pointer-events-none opacity-70',
                    // Disable interaction in view mode for closed workflow steps; edit-in-place lifts this.
                    stepMode === 'view' && !isViewingCurrentStage
                      && currentStageId !== 'ORIGIN_SELECTION'
                      && currentStageId !== 'SALE_ORDER_PRODUCT'
                      && currentStageId !== 'PRODUCT_SELECTION'
                      && currentStageId !== 'MFG_CONFIG'
                      && 'pointer-events-none opacity-70'
                  )}
                >
                  {currentStageId === 'ORIGIN_SELECTION' && (
                    <OriginSelectionStep
                      selected={chosenOtType}
                      locked={!isCreating}
                      onChoose={(type) => {
                        if (type !== chosenOtType) {
                          // Switching origin invalidates everything chosen for the previous one
                          setSelectedSaleOrder(null)
                          setSelectedSaleLine(null)
                          setSelectedProduct(null)
                          setProductDescription('')
                          setMfgConfig(null)
                          setSelectedContact(null)
                          setQuantity('')
                          setUomId('')
                        }
                        setChosenOtType(type)
                        const idx = getCreateStages(type).findIndex(s => s.id === (type === "LINKED" ? 'SALE_ORDER_PRODUCT' : 'PRODUCT_SELECTION'))
                        setViewingStepIndex(idx >= 0 ? idx : 1)
                      }}
                    />
                  )}
                  {currentStageId === 'SALE_ORDER_PRODUCT' && chosenOtType === "LINKED" && (
                    <SaleOrderProductStep
                      headerActions={stageHeaderActions}
                      onChooseProduct={(otType, productId, quantity, uomId, productDescription, saleOrderId, saleLineId, manufacturingData) => {
                        // Another line starts from its own configuration; the same one keeps the draft.
                        if ((saleLineId ?? null) !== selectedSaleLine) {
                          const saved = configFromSaleLine(manufacturingData)
                          setMfgConfig(saved?.mfgData ?? null)
                          setMfgDefaultsFor(saved ? productId : null)
                          setSelectedContact(saved?.contact ? (saved.contact as unknown as Contact) : null)
                        }
                        setChosenOtType(otType)
                        setSelectedSaleOrder(saleOrderId ?? null)
                        setSelectedSaleLine(saleLineId ?? null)
                        setSelectedProduct(productId)
                        setQuantity(quantity)
                        setUomId(uomId)
                        setProductDescription(productDescription)
                        const idx = getCreateStages("LINKED").findIndex(s => s.id === 'MFG_CONFIG')
                        setViewingStepIndex(idx >= 0 ? idx : 1)
                      }}
                      initialOtType={chosenOtType}
                      initialSaleOrderId={mode.kind === 'create' ? (selectedSaleOrder ?? refId(mode.initialData?.sale_order)) : (order?.sale_order ? String(typeof order.sale_order === 'object' ? order.sale_order?.id : order.sale_order) : undefined)}
                      // Preselected lines advance once: coming back to this step must stay here
                      initialSaleLineId={mode.kind === 'create' ? (selectedSaleLine ? undefined : refId(mode.initialData?.sale_line)) : (order?.sale_line ? String(order.sale_line.id) : undefined)}
                      readOnly={!isCreating}
                      readOnlyOrderInfo={!isCreating && order ? {
                        number: order.sale_order_number ?? (typeof order.sale_order === 'object' ? order.sale_order?.number : undefined),
                        customer_name: order.sale_customer_name,
                        date: order.sale_order_date,
                      } : undefined}
                      readOnlyLineInfo={!isCreating && order?.sale_line ? {
                        product_name: order.sale_line.product?.name ?? order.product_name,
                        description: order.sale_line.description,
                        quantity: order.sale_line.quantity,
                        uom_name: order.sale_line.uom?.name,
                      } : undefined}
                    />
                  )}
                  {currentStageId === 'PRODUCT_SELECTION' && chosenOtType === "NONE" && (
                    <ProductSelectionStep
                      headerActions={stageHeaderActions}
                      onChooseProduct={(otType, productId, quantity, uomId, productDescription) => {
                        setChosenOtType(otType)
                        // Picking the same product again keeps the volume already typed.
                        if (productId !== selectedProduct) {
                          setSelectedProduct(productId)
                          setQuantity(quantity)
                          setUomId(uomId)
                        }
                        setProductDescription(productDescription)
                        const idx = getCreateStages("NONE").findIndex(s => s.id === 'MFG_CONFIG')
                        setViewingStepIndex(idx >= 0 ? idx : 1)
                      }}
                      initialOtType={chosenOtType}
                      initialProductId={mode.kind === 'create' ? mode.defaultProductId : (order?.main_product_id ? String(order.main_product_id) : undefined)}
                    />
                  )}
                  {currentStageId === 'MFG_CONFIG' && (
                    <ManufacturingConfigStep
                      formId="wizard-basic-form"
                      initialData={isCreating ? undefined : (order as unknown as WorkOrderInitialData)}
                      headerActions={stageHeaderActions}
                      onSuccess={(workOrderId) => {
                        if (isCreating) {
                          // Loading the order moves the wizard to its stage; no step
                          // is shown ahead of the data it needs.
                          setLocalOrderId(workOrderId)
                          onSuccess?.(workOrderId)
                          onCreated?.(workOrderId)
                        } else {
                          fetchOrder()
                          onSuccess?.(workOrderId)
                        }
                      }}
                    />
                  )}
                  {order && (
                    <>
                      {currentStageId === 'MATERIAL_ASSIGNMENT' && (
                        <MaterialAssignmentStep
                          order={order}
                          isViewingCurrentStage={isViewingCurrentStage || (editableInline && stepMode === 'edit-in-place')}
                          onMaterialSaved={fetchOrder}
                          onMaterialDeleted={fetchOrder}
                        />
                      )}
                      {currentStageId === 'MATERIAL_APPROVAL' && (
                        <MaterialApprovalStep order={order} />
                      )}
                      {currentStageId === 'OUTSOURCING_ASSIGNMENT' && (
                        <OutsourcingAssignmentStep
                          order={order}
                          isViewingCurrentStage={isViewingCurrentStage || (editableInline && stepMode === 'edit-in-place')}
                          onMaterialSaved={fetchOrder}
                          onMaterialDeleted={fetchOrder}
                        />
                      )}
                      {currentStageId === 'PREPRESS' && (
                        <PrepressStep
                          order={order}
                          stageData={stageData}
                          actionable={isViewingCurrentStage && !isTerminalOrder}
                          onRefresh={fetchOrder}
                        />
                      )}
                      {currentStageId === 'PRESS' && (
                        <PressStep
                          order={order}
                          actionable={isViewingCurrentStage && !isTerminalOrder}
                          onRefresh={fetchOrder}
                        />
                      )}
                      {currentStageId === 'POSTPRESS' && (
                        <PostpressStep
                          order={order}
                          actionable={isViewingCurrentStage && !isTerminalOrder}
                          onRefresh={fetchOrder}
                        />
                      )}
                      {currentStageId === 'OUTSOURCING_VERIFICATION' && (
                        <OutsourcingVerificationStep order={order} />
                      )}
                      {currentStageId === 'RECTIFICATION' && (
                        <div className="space-y-6">
                          <RectificationStep
                            order={order}
                            onChange={(adjustments, producedQty, outsourcedAdj) => {
                              setRectificationAdjustments(adjustments)
                              setRectificationProducedQty(producedQty)
                              if (outsourcedAdj) setRectificationOutsourcedAdjustments(outsourcedAdj)
                            }}
                          />
                        </div>
                      )}
                      {currentStageId === 'FINISHED' && (
                        <FinishedStep
                          order={order}
                          onUploadPhoto={async (file) => { await mutations.uploadFinalPhoto(file) }}
                          isUploadingPhoto={mutations.isUploadingPhoto}
                          onPrintCopy={async () => setIsDuplicateModalOpen(true)}
                          isDuplicating={mutations.isDuplicating}
                        />
                      )}
                    </>
                  )}
                </div>
            </div>

          </div>
                </>
              ),
            },
            ...(order ? [{
              value: 'relations',
              label: 'Relaciones',
              icon: Link2,
              badge: relationsTotal(relationsData),
              noPadding: true,
              className: 'mt-0 px-6 pt-4 pb-8',
              content: <DocumentRelationsTab label="production.workorder" id={order.id} />,
            }] : []),
          ]}
          rightRail={
            order ? (
              <WizardRightSidebar
                order={order}
                productName={productName}
                stageData={stageData}
                currentStageId={currentStageId as string}
                tasks={viewedStageTasks}
                allTasks={order.workflow_tasks}
                stageEntries={allStageHistory}
                canComplete={canUserCompleteTask}
                actionable={isViewingCurrentStage && !isTerminalOrder}
                taskNotes={taskNotes}
                taskAttachments={taskAttachments}
                taskConfirmations={taskConfirmations}
                onNoteChange={setTaskNote}
                onAttachmentsChange={setTaskAttachments}
                onConfirmationChange={setTaskConfirmation}
                collapsed={rightRailCollapsed && !forceRailOpen}
                onToggleCollapse={() => {
                  if (!forceRailOpen) { toggleRightRail(); return }
                  setApprovalRailDismissedStage(currentStageId as string)
                  if (!rightRailCollapsed) toggleRightRail()
                }}
                onRestart={() => setIsRestartApprovalOpen(true)}
              />
            ) : currentStageId === 'MFG_CONFIG' ? (
              <WizardDraftSidebar />
            ) : undefined
          }
          rightRailRaw
        />
      </BaseModal>

      <BaseModal
        asDialog
        open={isApprovalModalOpen && needsApproval}
        onOpenChange={setIsApprovalModalOpen}
        icon={ClipboardCheck}
        title="Aprobación"
        description="Completa lo que pide la etapa y avanza con «Siguiente»."
        size="sm"
      >
        <ApprovalContent
          pending={pendingTasks}
          actionable
          canComplete={canUserCompleteTask}
          taskNotes={taskNotes}
          taskAttachments={taskAttachments}
          taskConfirmations={taskConfirmations}
          onNoteChange={setTaskNote}
          onAttachmentsChange={setTaskAttachments}
          onConfirmationChange={setTaskConfirmation}
          onRestart={() => { setIsApprovalModalOpen(false); setIsRestartApprovalOpen(true) }}
        />
      </BaseModal>

      <ActionConfirmModal
        open={isRestartApprovalOpen}
        onOpenChange={setIsRestartApprovalOpen}
        title="Reiniciar aprobación"
        variant="warning"
        requireReason
        reasonLabel="Motivo"
        reasonPlaceholder="Ej.: se corrigió lo observado"
        confirmText="Reiniciar"
        description="La aprobación de esta etapa vuelve a quedar pendiente. El rechazo anterior se conserva en el historial."
        onConfirm={async (reason) => { await mutations.restartApproval(reason ?? '') }}
      />

      {/* PO Preview */}
      <BaseModal
        asDialog
        open={showPOPreview}
        onOpenChange={setShowPOPreview}
        icon={Factory}
        title="Confirmar compras de servicios tercerizados"
        description="Al avanzar se crearán Órdenes de Compra confirmadas, agrupadas por proveedor y tipo de documento, y sus facturas quedarán en borrador. Después no podrás reabrir la etapa de Asignación de Tercerizados. Revisa los proveedores, cantidades y precios antes de confirmar."
        size="md"
        footer={
          <FormFooter
            actions={
              <>
                <CancelButton onClick={() => setShowPOPreview(false)}>Cancelar y Revisar</CancelButton>
                <Button disabled={transitioning} onClick={() => {
                  setShowPOPreview(false)
                  const nextStage = STAGES[actualStepIndex + 1]?.id
                  if (nextStage) void handleTransition(nextStage)
                }}>
                  {transitioning ? 'Generando y avanzando…' : 'Crear OC y avanzar'}
                </Button>
              </>
            }
          />
        }
      >
        <div className="space-y-4 py-4">
          <Collection.Root collection={outsourcedCollection} label="Órdenes de compra a generar">
            <Collection.View table={outsourcedPurchaseViews.table} />
          </Collection.Root>
        </div>
      </BaseModal>

      {/* Confirm modals */}
      <ActionConfirmModal
        open={isAnnulModalOpen}
        onOpenChange={setIsAnnulModalOpen}
        title={`Anular ${getDomainConceptTitle('ot')}`}
        variant="warning"
        onConfirm={handleAnnul}
        confirmText={`Anular ${getDomainConceptCode('ot')}`}
        requireReason
        reasonLabel="Motivo de anulación"
        reasonPlaceholder="Explique por qué se anula esta OT..."
        description={
          <div className="space-y-3">
            <p>¿Está seguro de que desea <strong>ANULAR</strong> esta {getDomainConceptTitle('ot')}?</p>
            <Banner tone="warning" live="none">
              <ul className="list-disc pl-4 space-y-1">
                <li>Se anularán las Órdenes de Compra vinculadas que aún no se hayan recibido.</li>
                <li>Las aprobaciones pendientes de la OT se cancelarán.</li>
                <li>La OT quedará en estado ANULADA y no podrá procesarse más.</li>
              </ul>
            </Banner>
          </div>
        }
      />


      <ActionConfirmModal
        open={isDuplicateModalOpen}
        onOpenChange={setIsDuplicateModalOpen}
        title={`Duplicar ${getDomainConceptTitle('ot')}`}
        variant="default"
        onConfirm={handleDuplicate}
        confirmText="Duplicar"
        description={`Se creará una nueva ${getDomainConceptCode('ot')} en Borrador con los mismos materiales y configuración. No se vinculará a la ${getDomainConceptTitle('ov')} original.`}
      />

      <ActionConfirmModal
        open={isBackwardModalOpen}
        onOpenChange={setIsBackwardModalOpen}
        title="Reabrir etapa"
        variant="warning"
        requireReason
        reasonLabel="Motivo para reabrir"
        reasonPlaceholder="Ej.: el cliente cambió el diseño"
        onConfirm={async (reason) => {
          if (pendingPrevStage) await mutations.transition({ nextStageId: pendingPrevStage, notes: reason })
        }}
        confirmText="Reabrir etapa"
        description={
          <div className="space-y-3">
            <p>La orden volverá a la etapa <strong>{STAGES.find((s) => s.id === pendingPrevStage)?.label}</strong> para que puedas modificarla.</p>
            <Banner tone="warning" live="none">
              <div className="space-y-1">
                <p>Se reiniciará la aprobación de la etapa reabierta. Las aprobaciones de etapas posteriores se solicitarán de nuevo al volver a esas etapas.</p>
                {order?.current_stage === 'RECTIFICATION' ? (
                  <p>Al salir de Rectificación se restaurarán las cantidades planificadas y se descartarán los ajustes reales declarados.</p>
                ) : (
                  <p>Los materiales, servicios y especificaciones se conservarán.</p>
                )}
              </div>
            </Banner>
          </div>
        }
      />

      <ActionConfirmModal
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        title="Descartar la OT en creación"
        variant="warning"
        confirmText="Descartar"
        description="Aún no se ha creado la OT. Si cierras ahora, se perderá lo que cargaste."
        onConfirm={() => { setDiscardOpen(false); onOpenChange(false) }}
      />

      <BaseModal
        asDialog
        open={showCheatsheet}
        onOpenChange={setShowCheatsheet}
        icon={Keyboard}
        title="Atajos de teclado"
        description="Combinaciones rápidas para optimizar su flujo de trabajo."
        size="sm"
      >
        <div className="space-y-2 text-sm">
          {[
            { keys: ['Ctrl', '→'], desc: 'Avanzar a la siguiente etapa' },
            { keys: ['Ctrl', '←'], desc: 'Ver etapa anterior (sin transicionar)' },
            { keys: ['Alt', 'B'], desc: 'Colapsar/expandir etapas' },
            { keys: ['Alt', 'I'], desc: 'Colapsar/expandir panel de información' },
            { keys: ['Esc'], desc: 'Cerrar el wizard' },
            { keys: ['?'], desc: 'Mostrar/ocultar esta ayuda' },
          ].map(({ keys, desc }) => (
            <div key={desc} className="flex items-center justify-between gap-4 py-1.5 border-b border-border/40 last:border-0">
              <span className="text-muted-foreground text-xs">{desc}</span>
              <div className="flex gap-1 shrink-0">
                {keys.map((k) => (
                  <kbd key={k} className="px-2 py-0.5 text-3xs font-mono font-bold bg-muted border border-border rounded">
                    {k}
                  </kbd>
                ))}
              </div>
            </div>
          ))}
        </div>
      </BaseModal>
      {outputRef && order && (
        <DocumentPreviewModal {...output.previewState} title={formatEntityDisplay('production.workorder', order as unknown as Record<string, unknown>)} />
      )}
    </>
  )
}
