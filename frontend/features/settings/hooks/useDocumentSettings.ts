"use client"

import { useEffect, useMemo } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { invalidateCrossFeature } from "@/lib/invalidation"
import { staleTime } from "@/lib/query-config"
import { useDebounce } from "@/hooks/useDebounce"
import { useRealtime } from "@/features/realtime"
import { settingsApi } from "../api/settingsApi"
import type { DocumentPreviewPayload, DocumentSettings } from "../types"

export const DOCUMENT_SETTINGS_QUERY_KEY = ["settings-documents"]

/** Empresa → Documentos (ADR-0169 §5): plantilla, papel y pie de los documentos impresos. */
export function useDocumentSettings() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const { data: settings, isLoading } = useQuery({
        queryKey: DOCUMENT_SETTINGS_QUERY_KEY,
        queryFn: settingsApi.getDocumentSettings,
        staleTime: staleTime.slow,
    })

    const updateMutation = useMutation({
        mutationFn: (payload: Partial<DocumentSettings>) => settingsApi.updateDocumentSettings(payload),
        onSuccess: (saved) => {
            markLocalMutation()
            queryClient.setQueryData(DOCUMENT_SETTINGS_QUERY_KEY, saved)
            invalidateCrossFeature(queryClient, [DOCUMENT_SETTINGS_QUERY_KEY])
        },
    })

    return { settings, isLoading, updateSettings: updateMutation.mutateAsync }
}

/**
 * PDF de la OV de ejemplo con los valores del formulario, sin guardarlos. Se pide al dejar de
 * escribir (debounce) y devuelve una URL de blob que se libera al cambiar.
 */
export function useDocumentPreview(payload: DocumentPreviewPayload | null) {
    const debounced = useDebounce(payload, 600)
    const { data: blob, isFetching, isError } = useQuery({
        queryKey: ["settings-documents-preview", debounced],
        queryFn: () => settingsApi.previewDocument(debounced as DocumentPreviewPayload),
        enabled: debounced !== null,
        staleTime: staleTime.static,
        placeholderData: (previous) => previous,
    })
    const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob])
    useEffect(() => () => {
        if (url) URL.revokeObjectURL(url)
    }, [url])

    return { url, isLoading: isFetching, isError }
}
