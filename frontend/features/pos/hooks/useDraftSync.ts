import { useState, useEffect, useCallback, useRef, useEffectEvent } from 'react'
import { posApi } from '../api/posApi'
import type { SyncDraft, SyncDraftWizardState, SyncResponse } from '../types'
import { toast } from 'sonner'
import { useAuth } from '@/contexts/AuthContext'
import { getClientToken } from '@/lib/client-token'
import { useRealtime } from '@/features/realtime'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { invalidateCrossFeature } from '@/lib/invalidation'
import { POS_KEYS } from './queryKeys'
import { generateUuidV4 } from '@/lib/uuid'
import { useOperatorGate } from '../operator/useOperatorGate'

// ── Types ────────────────────────────────────────────────────────

export type { SyncDraftWizardState, SyncDraft }

interface UseDraftSyncOptions {
    posSessionId: number | null
    enabled?: boolean
    pollInterval?: number       // ms, default 30000 (relaxed as we have WS)
    heartbeatInterval?: number  // ms, default 5000
    onNewDraft?: (draft: SyncDraft) => void
    onDraftDeleted?: (draftId: number) => void
    onDraftUpdated?: (draft: SyncDraft) => void
    onLockChanged?: (draft: SyncDraft) => void
    onSessionStateChange?: (status: 'OPEN' | 'CLOSED', closedByName: string | null) => void
    /** El cobro en curso, o sin respuesta, consume el borrador: perder su bloqueo no es un conflicto. */
    lockLossExpected?: boolean
}

export function getBrowserSessionKey(): string {
    if (typeof window === 'undefined') return ''
    const KEY = 'pos_browser_session_key'
    let key = sessionStorage.getItem(KEY)
    if (!key) {
        key = generateUuidV4()
        sessionStorage.setItem(KEY, key)
    }
    return key
}

const RECONNECT_BASE_MS = 3000
const RECONNECT_MAX_MS = 30_000

// ── Hook ─────────────────────────────────────────────────────────

export function useDraftSync({
    posSessionId,
    enabled = true,
    pollInterval = 30000, // Fallback relaxed
    heartbeatInterval = 5000,
    onNewDraft,
    onDraftDeleted,
    onDraftUpdated,
    onLockChanged,
    onSessionStateChange,
    lockLossExpected = false,
}: UseDraftSyncOptions) {
    const { user } = useAuth()
    const { release: releaseOperator } = useOperatorGate()
    const [syncDrafts, setSyncDrafts] = useState<SyncDraft[]>([])
    const [isSocketConnected, setIsSocketConnected] = useState(false)
    const [activeLockDraftId, setActiveLockDraftId] = useState<number | null>(null)
    
    const [browserSessionKey] = useState(() => getBrowserSessionKey())
    const prevDraftsRef = useRef<SyncDraft[]>([])
    const socketRef = useRef<WebSocket | null>(null)
    const callbacksRef = useRef({ onNewDraft, onDraftDeleted, onDraftUpdated, onLockChanged, onSessionStateChange })
    
    useEffect(() => {
        callbacksRef.current = { onNewDraft, onDraftDeleted, onDraftUpdated, onLockChanged, onSessionStateChange }
    }, [onNewDraft, onDraftDeleted, onDraftUpdated, onLockChanged, onSessionStateChange])

    const handleSocketEvent = useCallback((data: Record<string, unknown>) => {
        const event = data.event as string
        const draft = data.draft as SyncDraft
        const draft_id = data.draft_id as number
        const error = data.error as string | undefined
        const currentUserId = user?.id

        if (event === 'LOCK_LOST') {
            if (draft_id === activeLockDraftId) {
                setActiveLockDraftId(null)
                void releaseOperator('DRAFT') // sin bloqueo el pase de borrador ya no sirve
                if (!lockLossExpected) toast.warning('Bloqueo perdido', { description: error })
            }
            return
        }

        setSyncDrafts(prev => {
            let next = [...prev]

            if (event === 'CREATED') {
                if (!next.find(d => d.id === draft.id)) {
                    next.push(draft)
                    if (draft.locked_by_id !== currentUserId) {
                        callbacksRef.current.onNewDraft?.(draft)
                    }
                }
            } else if (event === 'UPDATED') {
                const index = next.findIndex(d => d.id === draft.id)
                if (index !== -1) {
                    const old = next[index]
                    next[index] = draft

                    // Detect lock changes
                    if (old.is_locked !== draft.is_locked || old.locked_by_id !== draft.locked_by_id) {
                        callbacksRef.current.onLockChanged?.(draft)
                    }

                    // Detect content updates
                    if (old.updated_at !== draft.updated_at && draft.locked_by_id !== currentUserId) {
                        callbacksRef.current.onDraftUpdated?.(draft)
                    }
                } else {
                    // It's an update for something we didn't have? Add it.
                    next.push(draft)
                }
            } else if (event === 'DELETED') {
                next = next.filter(d => d.id !== draft_id)
                callbacksRef.current.onDraftDeleted?.(draft_id)
            }

            // Sort by updated_at desc
            return next.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
        })
    }, [user?.id, activeLockDraftId, releaseOperator, lockLossExpected])

    // ── Mutation hooks for draft sync operations ────────────────
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const syncDraftsMutation = useMutation({
        mutationFn: (posSessionId: number) => posApi.syncDrafts({ pos_session_id: posSessionId }),
        onSuccess: (data) => {
            setSyncDrafts(data.drafts)
            prevDraftsRef.current = data.drafts
            invalidateCrossFeature(queryClient, [POS_KEYS.drafts.lists()])
            markLocalMutation()
        },
        onError: (error: Error) => {
            console.debug('[DraftSync] Sync failed:', error)
        }
    })

    // Al cambiar de borrador se bloquea el nuevo antes de liberar el anterior.
    const forgetLock = useCallback((draftId: number) => {
        setActiveLockDraftId(current => current === draftId ? null : current)
    }, [])

    const lockDraftMutation = useMutation({
        mutationFn: ({ draftId, sessionKey }: { draftId: number; sessionKey: string }) =>
            posApi.lockDraft(draftId, { pos_session_id: posSessionId, session_key: sessionKey }),
        onSuccess: (data, variables) => {
            setActiveLockDraftId(variables.draftId)
            invalidateCrossFeature(queryClient, [POS_KEYS.drafts.detailById(variables.draftId)])
            markLocalMutation()
        },
        onError: () => {}
    })

    const unlockDraftMutation = useMutation({
        mutationFn: (draftId: number) => posApi.unlockDraft(draftId, { pos_session_id: posSessionId, session_key: browserSessionKey }),
        onSuccess: (_data, unlockDraftId) => {
            forgetLock(unlockDraftId)
            invalidateCrossFeature(queryClient, [POS_KEYS.drafts.detailById(unlockDraftId)])
            markLocalMutation()
        },
        onError: () => {}
    })

    // ── Initial Fetch & Fallback ────────────────────────────────
    const initialFetch = useCallback(async () => {
        if (!posSessionId) return
        try {
            const data: SyncResponse = await syncDraftsMutation.mutateAsync(posSessionId)
            setSyncDrafts(data.drafts)
            prevDraftsRef.current = data.drafts
            
            if (data.session_status === 'CLOSED') {
                callbacksRef.current.onSessionStateChange?.('CLOSED', data.closed_by_name)
            }
        } catch (error) {
            console.debug('[DraftSync] Initial fetch failed:', error)
        }
    }, [posSessionId, syncDraftsMutation])

    // ── WebSocket Logic ──────────────────────────────────────────

    // El socket vive mientras dure la sesión: sus callbacks leen el estado vigente.
    const onSocketOpen = useEffectEvent(() => { initialFetch() })
    const onSocketData = useEffectEvent((data: Record<string, unknown>) => handleSocketEvent(data))

    useEffect(() => {
        if (!enabled || !posSessionId) return

        const baseUrl = process.env.NEXT_PUBLIC_API_URL || ''
        const wsProtocol = baseUrl.startsWith('https') ? 'wss' : 'ws'
        const wsHost = baseUrl.replace(/^https?:\/\//, '').replace(/\/api\/?$/, '')
        const wsUrl = `${wsProtocol}://${wsHost}/ws/sales/pos/${posSessionId}/`

        // Cerrar el socket dispara onclose: sin esta marca se reconectaría tras desmontar.
        let disposed = false
        let retry: ReturnType<typeof setTimeout> | undefined

        let failures = 0

        const connect = () => {
            // El token se lee en cada intento: el de acceso vence (60 min) con la caja abierta y el
            // respaldo por consultas lo renueva mientras el socket está caído.
            const socket = new WebSocket(`${wsUrl}?token=${encodeURIComponent(getClientToken() ?? '')}`)
            socketRef.current = socket

            socket.onopen = () => {
                failures = 0
                console.log('[DraftSync] WebSocket Connected')
                setIsSocketConnected(true)
                // Fetch initial state once connected
                onSocketOpen()
            }

            socket.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data) as Record<string, unknown>
                    onSocketData(data)
                } catch (e) {
                    console.error('[DraftSync] Error parsing WS message', e)
                }
            }

            socket.onclose = () => {
                console.log('[DraftSync] WebSocket Disconnected')
                setIsSocketConnected(false)
                if (disposed) return
                retry = setTimeout(connect, Math.min(RECONNECT_BASE_MS * 2 ** failures, RECONNECT_MAX_MS))
                failures += 1
            }

            socket.onerror = (err) => {
                console.error('[DraftSync] WebSocket Error', err)
                socket.close()
            }
        }

        connect()

        return () => {
            disposed = true
            clearTimeout(retry)
            if (socketRef.current) {
                socketRef.current.close()
            }
        }
    }, [enabled, posSessionId])

    // Use a slow polling fallback ONLY if socket is disconnected for a long time
    useEffect(() => {
        if (!enabled || !posSessionId || isSocketConnected) return
        
        const interval = setInterval(initialFetch, pollInterval)
        return () => clearInterval(interval)
    }, [enabled, posSessionId, isSocketConnected, pollInterval, initialFetch])

    // ── Heartbeat (Efficient via WebSocket) ─────────────────────

    useEffect(() => {
        if (!activeLockDraftId || !posSessionId || !isSocketConnected) return

        const sendHeartbeat = () => {
            if (socketRef.current?.readyState === WebSocket.OPEN) {
                socketRef.current.send(JSON.stringify({
                    event: 'HEARTBEAT',
                    draft_id: activeLockDraftId,
                    session_key: browserSessionKey
                }))
            }
        }

        const interval = setInterval(sendHeartbeat, heartbeatInterval)
        return () => clearInterval(interval)
    }, [activeLockDraftId, posSessionId, heartbeatInterval, browserSessionKey, isSocketConnected])

    // ── Page Unload ─────────────────────────────────────────────

    useEffect(() => {
        const handleBeforeUnload = () => {
            if (activeLockDraftId && posSessionId) {
                posApi.unlockDraftOnUnload(activeLockDraftId, {
                    pos_session_id: posSessionId,
                    session_key: browserSessionKey,
                })
            }
        }
        window.addEventListener('beforeunload', handleBeforeUnload)
        return () => window.removeEventListener('beforeunload', handleBeforeUnload)
    }, [activeLockDraftId, posSessionId, browserSessionKey])

    // ── Lock API ────────────────────────────────────────────────

    const acquireLock = useCallback(async (draftId: number) => {
        if (!posSessionId) return { acquired: false, error: 'Sin sesión' }
        try {
            await lockDraftMutation.mutateAsync({ draftId, sessionKey: browserSessionKey })
            setActiveLockDraftId(draftId)
            return { acquired: true }
        } catch (error: unknown) {
            const lockError = error as { response?: { data?: { error?: string; locked_by_name?: string } } }
            return {
                acquired: false,
                error: lockError.response?.data?.error || 'Error al bloquear',
                locked_by_name: lockError.response?.data?.locked_by_name
            }
        }
    }, [posSessionId, browserSessionKey, lockDraftMutation])

    const releaseLock = useCallback(async (draftId?: number) => {
        const targetId = draftId || activeLockDraftId
        if (!targetId || !posSessionId) return
        try {
            await unlockDraftMutation.mutateAsync(targetId)
        } catch {}
        forgetLock(targetId)
    }, [activeLockDraftId, posSessionId, unlockDraftMutation, forgetLock])

    const getLockInfo = useCallback((draftId: number) => {
        const draft = syncDrafts.find(d => d.id === draftId)
        if (!draft || !draft.is_locked) return { isLocked: false, lockedByName: null, isOwnLock: false }
        return {
            isLocked: true,
            lockedByName: draft.locked_by_name,
            isOwnLock: draft.lock_session_key === browserSessionKey,
        }
    }, [syncDrafts, browserSessionKey])

    return {
        syncDrafts,
        isPolling: !isSocketConnected, // For UI indicator
        activeLockDraftId,
        browserSessionKey,
        acquireLock,
        releaseLock,
        getLockInfo,
        forceSync: initialFetch,
    }
}
