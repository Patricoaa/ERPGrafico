"use client"

import { useEffect, useRef } from 'react'
import { useGlobalModals } from '@/components/providers/GlobalModalProvider'

/** Runs `onReturn` when the workspace tab of a document stops being the active view. */
export function useOnDocumentReturn(onReturn: () => void) {
    const { tabs } = useGlobalModals()
    const documentActive = tabs.some((tab) => tab.active)
    const wasActive = useRef(documentActive)

    useEffect(() => {
        if (wasActive.current && !documentActive) onReturn()
        wasActive.current = documentActive
    }, [documentActive, onReturn])
}
