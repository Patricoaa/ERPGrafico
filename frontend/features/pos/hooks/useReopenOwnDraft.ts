"use client"

import { useEffect, useRef } from "react"

type PosMode = "SHOPPING" | "CHECKOUT"

interface StoredDraft {
    id: number
    mode: PosMode
}

const keyFor = (sessionId: number) => `pos_open_draft:${sessionId}`

export function readStoredDraft(sessionId: number): StoredDraft | null {
    try {
        const raw = sessionStorage.getItem(keyFor(sessionId))
        const parsed: unknown = raw ? JSON.parse(raw) : null
        if (parsed && typeof parsed === "object" && "id" in parsed && "mode" in parsed) {
            const { id, mode } = parsed as { id: unknown; mode: unknown }
            if (typeof id === "number" && (mode === "SHOPPING" || mode === "CHECKOUT")) return { id, mode }
        }
    } catch {
        // A corrupt entry is the same as none.
    }
    return null
}

interface UseReopenOwnDraftOptions {
    sessionId: number | undefined
    /** The POS finished loading (session and products). */
    ready: boolean
    currentDraftId: number | null
    itemsCount: number
    posMode: PosMode
    /** A `?draftId=` in the URL already says which draft to open (hand-off between devices). */
    hasUrlDraft: boolean
    loadDraft: (draftId: number) => Promise<boolean>
    setPosMode: (mode: PosMode) => void
}

/**
 * Reloading the page used to empty the cart: the sale came back only as a numbered chip in the drafts
 * list (P2-21). The tab remembers the draft it had open (and whether it was paying) and reopens it once
 * per load. The server already hands the lock back to the same person (`acquire_lock`, #901).
 * When the draft is gone, locked by someone else or fails to load, the cart stays empty and the entry is dropped.
 */
export function useReopenOwnDraft({ sessionId, ready, currentDraftId, itemsCount, posMode, hasUrlDraft, loadDraft, setPosMode }: UseReopenOwnDraftOptions) {
    const attempted = useRef(false)
    const hadDraft = useRef(false)

    useEffect(() => {
        if (!sessionId || !ready || attempted.current) return
        attempted.current = true
        if (hasUrlDraft || currentDraftId !== null || itemsCount > 0) return
        const stored = readStoredDraft(sessionId)
        if (!stored) return
        loadDraft(stored.id)
            .then((loaded) => {
                if (loaded) setPosMode(stored.mode)
                else sessionStorage.removeItem(keyFor(sessionId))
            })
            .catch(() => sessionStorage.removeItem(keyFor(sessionId)))
    }, [sessionId, ready, hasUrlDraft, currentDraftId, itemsCount, loadDraft, setPosMode])

    // Remember the open draft; forget it when the sale ends (the draft is gone from the cart after a restore attempt).
    useEffect(() => {
        if (!sessionId || !attempted.current) return
        if (currentDraftId !== null) {
            hadDraft.current = true
            sessionStorage.setItem(keyFor(sessionId), JSON.stringify({ id: currentDraftId, mode: posMode } satisfies StoredDraft))
        } else if (hadDraft.current) {
            hadDraft.current = false
            sessionStorage.removeItem(keyFor(sessionId))
        }
    }, [sessionId, currentDraftId, posMode])
}
