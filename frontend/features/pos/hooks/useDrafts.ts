"use client"

import { showApiError } from "@/lib/errors"
// useDrafts Hook
// Manages draft carts (save/load/delete) with lock integration

import { useState, useEffect, useCallback, useEffectEvent } from 'react'
import { usePOS } from '../contexts/POSProvider'
import { useRealtime } from '@/features/realtime'
import type { CartItem, DraftCart, WizardState } from '../types'
import { posApi } from '../api/posApi'
import { toast } from 'sonner'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { POS_KEYS } from './queryKeys'
import { formatPlainDate, formatTimeWith } from '@/lib/utils'
import { useOperatorGate } from '../operator'
import { useVatRate } from '@/hooks/useVatRate'
import { PricingUtils } from '@/lib/pricing-utils'
import { businessToday, businessNow } from '@/lib/business-date'

const DRAFT_TARGET_TYPE = 'sales.draftcart'

interface DraftResponse {
    id: number
    name: string
    items: Array<{
        product_id: number
        quantity: number
        uom_id: number
        unit_price_net: number
        unit_price_gross: number
        manufacturing_data?: unknown
        discount_percentage?: number
        discount_amount?: number
    }>
    total_discount_amount?: string | number
    wizard_state: WizardState | null
    customer: number | { id: number } | null
}

interface UseDraftsOptions {
    /** Browser session key for lock operations */
    browserSessionKey?: string
    /** Callback to acquire lock before loading a draft */
    acquireLock?: (draftId: number) => Promise<{ acquired: boolean, error?: string, locked_by_name?: string }>
    /** Callback to release lock when done with a draft */
    releaseLock?: (draftId?: number) => Promise<void>
    /** Force sync after mutations */
    forceSync?: () => void
}

/** Design files can't be stored in a draft (JSON): they must be attached again on restore. */
function withoutFiles(mfgData: unknown): unknown {
    if (!mfgData || typeof mfgData !== 'object') return mfgData
    const { design_files: _files, ...rest } = mfgData as Record<string, unknown>
    return rest
}

export interface DraftSaveState {
    status: 'idle' | 'saving' | 'saved' | 'error'
    /** Momento del último guardado: distingue uno de otro. */
    savedAt?: number
}

export function useDrafts(options: UseDraftsOptions = {}) {
    const { browserSessionKey, acquireLock, releaseLock, forceSync } = options
    const {
        items,
        setItems,
        totalDiscountAmount,
        setTotalDiscountAmount,
        selectedCustomerId,
        setSelectedCustomerId,
        currentSession,
        currentDraftId,
        setCurrentDraftId,
        wizardState,
        setWizardState
    } = usePOS()

    const { ensureOperator, release, bindTarget } = useOperatorGate()
    const { rate } = useVatRate()
    const taxRate = rate / 100
    const [drafts, setDrafts] = useState<DraftCart[]>([])
    const [lastSaved, setLastSaved] = useState<Date | null>(null)
    const [isSaving, setIsSaving] = useState(false)
    const [saveFailed, setSaveFailed] = useState(false)
    const [isLoading, setIsLoading] = useState(false)

    const sessionId = currentSession?.id

    // Fetch all drafts
    const fetchDrafts = useCallback(async () => {
        if (!sessionId) return
        setIsLoading(true)
        try {
            const data = await posApi.getDrafts({ pos_session_id: sessionId })
            const raw = data as { results?: DraftCart[] } | DraftCart[]
            const list = Array.isArray(raw) ? raw : (raw?.results ?? [])
            setDrafts(list)

            // Sync currentDraftId: if it's set but not in the list, it's stale
            if (currentDraftId && !list.find((d: DraftCart) => d.id === currentDraftId)) {
                console.warn(`Current draft ${currentDraftId} not found in list, clearing state`)
                setCurrentDraftId(null)
                setWizardState(null)
            }
        } catch (error) {
            console.error("Error fetching drafts:", error)
            toast.error("Error al cargar borradores")
        } finally {
            setIsLoading(false)
        }
    }, [sessionId, currentDraftId, setCurrentDraftId, setWizardState])

    // Mutation hooks for draft operations
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const updateDraftMutation = useMutation({
        mutationFn: ({ draftId, draftData }: { draftId: number; draftData: Partial<DraftCart> }) =>
            posApi.updateDraft(draftId, draftData),
        onSuccess: (_data, variables) => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [POS_KEYS.drafts.lists(), POS_KEYS.drafts.detail(), POS_KEYS.drafts.detailById(variables.draftId)])
        },
        onError: (error: Error) => {
            showApiError(error, 'Error al actualizar borrador')
        }
    })

    const createDraftMutation = useMutation({
        mutationFn: (draftData: Partial<DraftCart>) => posApi.createDraft(draftData),
        onSuccess: () => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [POS_KEYS.drafts.lists()])
        },
        onError: (error: Error) => {
            showApiError(error, 'Error al crear borrador')
        }
    })

    const deleteDraftMutation = useMutation({
        mutationFn: ({ draftId, posSessionId }: { draftId: number; posSessionId: number }) => posApi.deleteDraft(draftId, { pos_session_id: posSessionId }),
        onSuccess: () => {
            markLocalMutation()
            invalidateCrossFeature(queryClient, [POS_KEYS.drafts.lists(), POS_KEYS.drafts.detail()])
            toast.success('Borrador eliminado')
        },
        onError: (error: Error) => {
            showApiError(error, 'Error al eliminar borrador')
        }
    })

    // Save current cart as draft
    const saveDraft = useCallback(async (name?: string, silent = false, manualWizardState?: Record<string, unknown>) => {
        if (items.length === 0 || isLoading || isSaving) {
            return
        }

        // Caja multiusuario: crear un borrador es una transacción inicializadora.
        if (!currentDraftId && !(await ensureOperator('DRAFT'))) {
            return
        }

        setIsSaving(true)
        try {
            const draftData: Record<string, unknown> = {
                pos_session_id: currentSession?.id,
                name: name || (currentDraftId ? undefined : `Borrador ${formatPlainDate(businessToday())} ${formatTimeWith(businessNow())}`),
                    items: items.map(item => ({
                    product_id: item.id,
                    quantity: item.qty,
                    uom_id: item.uom,
                    unit_price_net: item.unit_price_net,
                    unit_price_gross: item.unit_price_gross,
                    total_net: (item.qty || 0) * (item.unit_price_net || 0),
                    total_gross: (item.qty || 0) * (item.unit_price_gross || 0),
                    manufacturing_data: withoutFiles(item.manufacturing_data),
                    // Solo si lo hay: así los ítems de un borrador en aprobación siguen iguales.
                    ...(item.discount_amount ? { discount_percentage: item.discount_percentage, discount_amount: item.discount_amount } : {}),
                })),
                total_discount_amount: totalDiscountAmount,
                customer_id: selectedCustomerId,
                wizard_state: manualWizardState || wizardState,
                session_key: browserSessionKey || '',
            }

            if (currentDraftId) {
                // Update existing
                await updateDraftMutation.mutateAsync({
                    draftId: currentDraftId,
                    draftData
                });
                if (!silent) {
                    toast.success("Borrador guardado")
                }
            } else {
                // Create new
                const res = await createDraftMutation.mutateAsync(draftData) as Record<string, unknown>;
                setCurrentDraftId(res.id as number)
                bindTarget(res.id as number)
                if (acquireLock) await acquireLock(res.id as number)
                if (!silent) {
                    toast.success("Borrador guardado")
                }
            }

            setLastSaved(new Date())
            setSaveFailed(false)

            // Notify sync to pick up changes
            forceSync?.()
        } catch (error: unknown) {
            // La mutación ya avisó del fallo; el borrador queda marcado hasta que se guarde.
            setSaveFailed(true)
            console.error("Error saving draft:", error)
        } finally {
            setIsSaving(false)
        }
    }, [items, totalDiscountAmount, selectedCustomerId, wizardState, currentSession, currentDraftId, setCurrentDraftId, isLoading, isSaving, ensureOperator, bindTarget, browserSessionKey, forceSync, updateDraftMutation, createDraftMutation, acquireLock])

    // Load a draft into cart (with lock acquisition)
    const loadDraft = useCallback(async (draftId: number): Promise<boolean> => {
        if (!currentSession?.id) return false

        // Caja multiusuario: retomar un borrador exige identificar al operador antes del bloqueo.
        if (!(await ensureOperator('DRAFT', { type: DRAFT_TARGET_TYPE, id: draftId }))) return false

        // Try to acquire lock before loading
        if (acquireLock) {
            const lockResult = await acquireLock(draftId)
            if (!lockResult.acquired) {
                const errorMsg = lockResult.locked_by_name 
                    ? `Este borrador está siendo editado por ${lockResult.locked_by_name}`
                    : (lockResult.error || 'No se pudo bloquear el borrador')
                toast.error(errorMsg, {
                    description: 'Espere a que el otro usuario termine de editarlo.',
                    duration: 5000,
                })
                throw new Error(errorMsg)
            }
        }

        setIsLoading(true)
        try {
            // Release lock on previous draft if any
            if (currentDraftId && currentDraftId !== draftId && releaseLock) {
                await releaseLock(currentDraftId)
            }

            const draft = await posApi.getDraft(draftId, { pos_session_id: currentSession?.id }) as unknown as DraftResponse

            // Reconstruct cart items from draft
            const itemPromises = draft.items.map(async (draftItem) => {
                try {
                    const product = await posApi.getProduct(draftItem.product_id)
                    const discount = draftItem.discount_amount ?? 0
                    const pricing = PricingUtils.calculateLineFromGross(draftItem.quantity, draftItem.unit_price_gross, discount, taxRate)

                    return {
                        ...product,
                        cartItemId: Math.random().toString(36).substring(2, 9),
                        qty: draftItem.quantity,
                        uom: draftItem.uom_id,
                        base_uom: product.uom,
                        unit_price_net: draftItem.unit_price_net,
                        unit_price_gross: draftItem.unit_price_gross,
                        discount_percentage: draftItem.discount_percentage ?? 0,
                        discount_amount: discount,
                        total_net: discount ? pricing.net : draftItem.quantity * draftItem.unit_price_net,
                        total_gross: pricing.gross,
                        manufacturing_data: draftItem.manufacturing_data
                    } as CartItem
                } catch (error) {
                    console.error(`Error loading product ${draftItem.product_id}:`, error)
                    return null
                }
            })

            const loadedItems = (await Promise.all(itemPromises)).filter(Boolean) as CartItem[]

            setItems(loadedItems)
            setTotalDiscountAmount(Number(draft.total_discount_amount ?? 0))
            setCurrentDraftId(draft.id)
            setWizardState(draft.wizard_state)
            setLastSaved(null)
            setSaveFailed(false)

            // Set or clear customer - Robustly handle ID or Object
            const rawCustomer = draft.customer
            const targetCustomerId = (typeof rawCustomer === 'object' && rawCustomer !== null) 
                ? (rawCustomer as { id: number }).id 
                : rawCustomer
            setSelectedCustomerId(targetCustomerId)

            toast.success(`Borrador cargado: ${draft.name}`)
            return true
        } catch (error: unknown) {
            console.error("Error loading draft:", error)
            const draftError = error as { response?: { status?: number }; message?: string }
            if (draftError.response?.status === 404) {
                toast.error("El borrador ya no existe en el servidor o no pertenece a esta sesión")
                setCurrentDraftId(null)
                setWizardState(null)
                fetchDrafts() // Refresh list
            } else if (!draftError.message?.includes('siendo editado')) {
                toast.error("Error al cargar borrador")
            }
            // Release the lock we acquired if loading failed
            if (releaseLock) {
                await releaseLock(draftId)
            }
            throw error
        } finally {
            setIsLoading(false)
        }
    }, [setItems, setTotalDiscountAmount, taxRate, setSelectedCustomerId, setCurrentDraftId, setWizardState, currentSession, currentDraftId, fetchDrafts, ensureOperator, acquireLock, releaseLock])

    // Delete a draft
    const deleteDraft = useCallback(async (draftId: number) => {
        if (!sessionId) return
        try {
            await deleteDraftMutation.mutateAsync({ draftId, posSessionId: sessionId })
            // Sin soltarlo, el heartbeat seguiría pidiendo un borrador que ya no existe.
            if (draftId === currentDraftId) {
                await releaseLock?.(draftId)
                await release('DRAFT')
            }
            await fetchDrafts()
            forceSync?.()
        } catch (error) {
            console.error("Error deleting draft:", error)
        }
    }, [fetchDrafts, sessionId, forceSync, deleteDraftMutation, currentDraftId, releaseLock, release])

    // Release lock on current draft (used when clearing cart or completing sale)
    const releaseCurrentLock = useCallback(async () => {
        setSaveFailed(false)
        setLastSaved(null)
        if (currentDraftId && releaseLock) {
            await releaseLock(currentDraftId)
        }
        await release('DRAFT')
    }, [currentDraftId, releaseLock, release])

    // Auto-save (optional, can be triggered manually)
    const autoSave = useCallback(async () => {
        if (items.length === 0) return
        await saveDraft(`Auto-guardado ${formatTimeWith(businessNow())}`)
    }, [items, saveDraft])

    // Fetch drafts when session becomes available (and on mount)
    const loadSessionDrafts = useEffectEvent(() => fetchDrafts())

    useEffect(() => {
        const timer = setTimeout(() => loadSessionDrafts(), 0)
        return () => clearTimeout(timer)
    }, [sessionId])

    const saveState: DraftSaveState = {
        status: isSaving ? 'saving' : saveFailed ? 'error' : lastSaved ? 'saved' : 'idle',
        savedAt: lastSaved?.getTime(),
    }

    return {
        drafts,
        lastSaved,
        /** Guardado del borrador que está en el carrito. */
        saveState,
        isSaving,
        isLoading,
        saveDraft,
        loadDraft,
        deleteDraft,
        fetchDrafts,
        autoSave,
        releaseCurrentLock,
    }
}
