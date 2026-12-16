"use client"

import { createContext, useContext } from 'react'
import { createStore, useStore, type StoreApi } from 'zustand'
import { stageTaskType } from '../lib/stageTask'
import type { WorkOrder, WorkOrderMaterial, WorkOrderTask, WizardStepMode } from '../types'
import type { AttachmentValue, ManufacturingData } from '@/components/shared'
import type { Contact } from '@/features/contacts'

interface WizardState {
  // ── data ─────────────────────────────────────────────────────────────────
  order: WorkOrder | null
  loading: boolean
  viewingStepIndex: number
  stepMode: WizardStepMode

  // ── creation flow state ───────────────────────────────────────────────
  chosenOtType: "LINKED" | "NONE" | null
  selectedSaleOrder: string | null
  selectedSaleLine: string | null
  selectedProduct: string | null
  productDescription: string
  mfgConfig: ManufacturingData | null
  /** Product whose manufacturing defaults are already in `mfgConfig`: re-mounting must not wipe the draft. */
  mfgDefaultsFor: string | null
  selectedContact: Contact | null
  quantity: string
  uomId: string
  startDate: Date | null
  dueDate: Date | null
  internalNotes: string

  // ── implicit task approvals (shared across all approval tabs) ─────────
  taskNotes: Record<string | number, string>
  taskAttachments: Record<string | number, AttachmentValue[]>
  /** Confirmations ticked per approval task, e.g. { design_approved: true }. */
  taskConfirmations: Record<string | number, Record<string, boolean>>

  // ── modals ────────────────────────────────────────────────────────────────
  isAnnulModalOpen: boolean
  isBackwardModalOpen: boolean
  pendingPrevStage: string | null
  showPOPreview: boolean
  outsourcedPending: WorkOrderMaterial[]

  // ── rectification ─────────────────────────────────────────────────────────
  rectificationAdjustments: { material_id: number; actual_quantity: number }[]
  rectificationOutsourcedAdjustments: { material_id: number; actual_quantity?: number; actual_unit_price?: number }[]
  rectificationProducedQty: number | null

  // ── actions ───────────────────────────────────────────────────────────────
  setOrder: (order: WorkOrder | null) => void
  setLoading: (loading: boolean) => void
  setViewingStepIndex: (index: number | ((prev: number) => number)) => void
  setStepMode: (mode: WizardStepMode) => void
  /** Atomic: sets index + mode in one render cycle. */
  navigateToStep: (index: number, mode?: WizardStepMode) => void

  setTaskNote: (taskId: string | number, note: string) => void
  setTaskAttachments: (taskId: string | number, value: AttachmentValue[]) => void
  setTaskConfirmation: (taskId: string | number, key: string, value: boolean) => void

  setIsAnnulModalOpen: (open: boolean) => void
  setIsBackwardModalOpen: (open: boolean) => void
  setPendingPrevStage: (stage: string | null) => void
  setShowPOPreview: (show: boolean) => void
  setOutsourcedPending: (materials: WorkOrderMaterial[]) => void

  setRectificationAdjustments: (
    adjustments: { material_id: number; actual_quantity: number }[]
  ) => void
  setRectificationOutsourcedAdjustments: (
    adjustments: { material_id: number; actual_quantity?: number; actual_unit_price?: number }[]
  ) => void
  setRectificationProducedQty: (qty: number | null) => void

  // ── creation flow actions ───────────────────────────────────────────────
  setChosenOtType: (otType: "LINKED" | "NONE" | null) => void
  setSelectedSaleOrder: (saleOrderId: string | null) => void
  setSelectedSaleLine: (saleLineId: string | null) => void
  setSelectedProduct: (productId: string | null) => void
  setProductDescription: (desc: string) => void
  setMfgConfig: (config: ManufacturingData | null) => void
  setSelectedContact: (contact: Contact | null) => void
  setMfgDefaultsFor: (productId: string | null) => void
  setQuantity: (quantity: string) => void
  setUomId: (uomId: string) => void
  setStartDate: (date: Date | null) => void
  setDueDate: (date: Date | null) => void
  setInternalNotes: (notes: string) => void

  /** Reset all state (call when wizard closes) */
  reset: () => void
}

type WizardStateData = Omit<WizardState,
  | 'setOrder' | 'setLoading' | 'setViewingStepIndex' | 'setStepMode' | 'navigateToStep'
  | 'setTaskNote' | 'setTaskAttachments' | 'setTaskConfirmation'
  | 'setIsAnnulModalOpen' | 'setIsBackwardModalOpen'
  | 'setPendingPrevStage' | 'setShowPOPreview' | 'setOutsourcedPending'
  | 'setRectificationAdjustments' | 'setRectificationOutsourcedAdjustments' | 'setRectificationProducedQty'
  | 'setChosenOtType' | 'setSelectedSaleOrder' | 'setSelectedSaleLine' | 'setSelectedProduct'
  | 'setProductDescription' | 'setMfgConfig' | 'setSelectedContact' | 'setQuantity' | 'setUomId'
  | 'setStartDate' | 'setDueDate' | 'setInternalNotes' | 'setMfgDefaultsFor'
  | 'reset'
>

const INITIAL: WizardStateData = {
  order: null,
  loading: true,
  viewingStepIndex: 0,
  stepMode: 'view',
  // Creation flow state
  chosenOtType: null,
  selectedSaleOrder: null,
  selectedSaleLine: null,
  selectedProduct: null,
  productDescription: "",
  mfgConfig: null,
  mfgDefaultsFor: null,
  selectedContact: null,
  quantity: "",
  uomId: "",
  startDate: null,
  dueDate: null,
  internalNotes: "",
  // Other state
  taskNotes: {},
  taskAttachments: {},
  taskConfirmations: {},
  isAnnulModalOpen: false,
  isBackwardModalOpen: false,
  pendingPrevStage: null,
  showPOPreview: false,
  outsourcedPending: [],
  rectificationAdjustments: [],
  rectificationOutsourcedAdjustments: [],
  rectificationProducedQty: null,
}

/** One store per mounted wizard: several surfaces can host one at the same time. */
export const createWizardStore = () => createStore<WizardState>((set) => ({
  ...INITIAL,

  setOrder: (order) => set({ order }),
  setLoading: (loading) => set({ loading }),
  // Navigating to a different step always resets the mode to 'view'.
  // Callers that need 'edit-in-place' or 'rewind' must call setStepMode afterwards.
  setViewingStepIndex: (index) =>
    set((s) => ({
      viewingStepIndex: typeof index === 'function' ? index(s.viewingStepIndex) : index,
      stepMode: 'view',
    })),
  setStepMode: (mode) => set({ stepMode: mode }),
  navigateToStep: (index, mode = 'view') => set({ viewingStepIndex: index, stepMode: mode }),

  setTaskNote: (taskId, note) =>
    set((s) => ({ taskNotes: { ...s.taskNotes, [taskId]: note } })),
  setTaskAttachments: (taskId, value) =>
    set((s) => ({ taskAttachments: { ...s.taskAttachments, [taskId]: value } })),
  setTaskConfirmation: (taskId, key, value) =>
    set((s) => ({ taskConfirmations: { ...s.taskConfirmations, [taskId]: { ...s.taskConfirmations[taskId], [key]: value } } })),

  setIsAnnulModalOpen: (open) => set({ isAnnulModalOpen: open }),
  setIsBackwardModalOpen: (open) => set({ isBackwardModalOpen: open }),
  setPendingPrevStage: (stage) => set({ pendingPrevStage: stage }),
  setShowPOPreview: (show) => set({ showPOPreview: show }),
  setOutsourcedPending: (materials) => set({ outsourcedPending: materials }),

  setRectificationAdjustments: (adjustments) => set({ rectificationAdjustments: adjustments }),
  setRectificationOutsourcedAdjustments: (adjustments) => set({ rectificationOutsourcedAdjustments: adjustments }),
  setRectificationProducedQty: (qty) => set({ rectificationProducedQty: qty }),

  // ── creation flow actions ───────────────────────────────────────────────
  setChosenOtType: (otType) => set({ chosenOtType: otType }),
  setSelectedSaleOrder: (saleOrderId) => set({ selectedSaleOrder: saleOrderId }),
  setSelectedSaleLine: (saleLineId) => set({ selectedSaleLine: saleLineId }),
  setSelectedProduct: (productId) => set({ selectedProduct: productId }),
  setProductDescription: (desc) => set({ productDescription: desc }),
  setMfgConfig: (config) => set(config ? { mfgConfig: config } : { mfgConfig: null, mfgDefaultsFor: null }),
  setMfgDefaultsFor: (productId) => set({ mfgDefaultsFor: productId }),
  setSelectedContact: (contact) => set({ selectedContact: contact }),
  setQuantity: (quantity) => set({ quantity }),
  setUomId: (uomId) => set({ uomId }),
  setStartDate: (date) => set({ startDate: date }),
  setDueDate: (date) => set({ dueDate: date }),
  setInternalNotes: (notes) => set({ internalNotes: notes }),

  reset: () => set(INITIAL),
}))

export type WizardStore = StoreApi<WizardState>

export const WizardStoreContext = createContext<WizardStore | null>(null)

export function useWizardStoreApi(): WizardStore {
  const store = useContext(WizardStoreContext)
  if (!store) throw new Error('useWizardStore must be used inside WorkOrderWizard')
  return store
}

export function useWizardStore(): WizardState {
  return useStore(useWizardStoreApi())
}

// ── Derived selectors (avoid re-render if only unrelated slice changes) ────────

/** Pending approval of the stage the order is in (what "Aprobar y siguiente" completes).
 *  Other open tasks of the OT (operational ones, other stages) don't gate the transition. */
/** Requirement keys of an approval task still unmet by what the user entered (comment, evidence, confirmations). */
export const unmetRequirements = (
  task: WorkOrderTask,
  notes: Record<string | number, string>,
  attachments: Record<string | number, AttachmentValue[]>,
  confirmations: Record<string | number, Record<string, boolean>>,
): string[] =>
  Object.keys(task.requirements ?? {}).filter((key) => {
    if (key === 'comment') return !notes[task.id]?.trim()
    if (key === 'evidence') return !attachments[task.id]?.length && !(task.attachments_data?.length)
    return !confirmations[task.id]?.[key]
  })

/** An approval that needs a new cycle before anybody can decide on it. */
export const isBlockedApproval = (task: WorkOrderTask) => task.status === 'REJECTED' || task.status === 'CANCELLED'

export const selectPendingTasks = (order: WorkOrder | null): WorkOrderTask[] => {
  if (!order?.current_stage) return []
  const type = stageTaskType(order.current_stage)
  return order.workflow_tasks?.filter(
    (t: WorkOrderTask) => t.task_type === type && ['PENDING', 'IN_PROGRESS', 'REJECTED', 'CANCELLED'].includes(t.status)
  ) ?? []
}
