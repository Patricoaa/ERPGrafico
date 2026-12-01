"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useMutation } from "@tanstack/react-query"
import { showApiError } from "@/lib/errors"
import { documentsApi, type DocumentPdf } from "../api/documentsApi"

/** Documento imprimible: el mismo `label` que usa el registro documental (ADR-0080 / ADR-0169). */
export interface DocumentOutputRef {
    label: string
    id: number
    /** Parámetros del documento, p. ej. el rango del libro mayor (`start_date`, `end_date`). */
    params?: Record<string, string>
}

interface LoadedPdf extends DocumentPdf {
    key: string
    url: string
}

export interface DocumentPreviewState {
    open: boolean
    onOpenChange: (open: boolean) => void
    url: string | null
    filename: string
    isLoading: boolean
    onDownload: () => void
    onPrint: () => void
}

export interface DocumentOutput {
    preview: () => void
    download: () => void
    print: () => void
    isLoading: boolean
    previewState: DocumentPreviewState
}

const keyOf = (ref: DocumentOutputRef) => `${ref.label}:${ref.id}${ref.params ? `?${new URLSearchParams(ref.params).toString()}` : ""}`

function saveFile(pdf: { url: string; filename: string }) {
    const link = document.createElement("a")
    link.href = pdf.url
    link.download = pdf.filename
    link.style.display = "none"
    document.body.appendChild(link)
    link.click()
    link.remove()
}

/** Imprime desde un iframe oculto: el navegador abre su diálogo con el PDF, sin pestaña nueva. */
function printFile(pdf: LoadedPdf, frameRef: { current: HTMLIFrameElement | null }) {
    frameRef.current?.remove()
    const frame = document.createElement("iframe")
    frame.style.position = "fixed"
    frame.style.width = "0"
    frame.style.height = "0"
    frame.style.border = "0"
    frame.setAttribute("aria-hidden", "true")
    frame.onload = () => frame.contentWindow?.print()
    frame.src = pdf.url
    document.body.appendChild(frame)
    frameRef.current = frame
}

/**
 * Vista previa, descarga e impresión del PDF de un documento (ADR-0169 §7). Es el único lugar
 * que pide el PDF y maneja el blob: las fichas solo conectan sus acciones y `DocumentPreviewModal`.
 * El PDF se pide una vez por documento y se reutiliza entre acciones mientras la ficha está abierta.
 */
export function useDocumentOutput(ref: DocumentOutputRef | null): DocumentOutput {
    const [pdf, setPdf] = useState<LoadedPdf | null>(null)
    const [previewOpen, setPreviewOpen] = useState(false)
    const frameRef = useRef<HTMLIFrameElement | null>(null)
    const key = ref ? keyOf(ref) : null
    const current = pdf && pdf.key === key ? pdf : null

    const mutation = useMutation({
        mutationFn: async (target: DocumentOutputRef): Promise<LoadedPdf> => {
            const file = await documentsApi.getPdf(target.label, target.id, target.params)
            return { ...file, key: keyOf(target), url: URL.createObjectURL(file.blob) }
        },
        // eslint-disable-next-line mutation/must-mark-local -- solo lee un PDF: no cambia datos ni hay eco realtime
        onSuccess: (loaded) => setPdf(loaded),
        onError: (error) => {
            setPreviewOpen(false)
            showApiError(error, "No se pudo generar el PDF")
        },
    })
    const { mutateAsync } = mutation

    // Libera el blob del documento anterior y el iframe de impresión al cambiar de documento o cerrar.
    useEffect(() => () => {
        if (pdf) URL.revokeObjectURL(pdf.url)
    }, [pdf])
    useEffect(() => () => frameRef.current?.remove(), [])

    const load = useCallback(async (): Promise<LoadedPdf | null> => {
        if (!ref) return null
        if (current) return current
        try {
            return await mutateAsync(ref)
        } catch {
            return null // onError ya avisó
        }
    }, [ref, current, mutateAsync])

    const preview = useCallback(() => {
        setPreviewOpen(true)
        void load()
    }, [load])

    const download = useCallback(() => {
        void load().then((loaded) => loaded && saveFile(loaded))
    }, [load])

    const print = useCallback(() => {
        void load().then((loaded) => loaded && printFile(loaded, frameRef))
    }, [load])

    return {
        preview,
        download,
        print,
        isLoading: mutation.isPending,
        previewState: {
            open: previewOpen,
            onOpenChange: setPreviewOpen,
            url: current?.url ?? null,
            filename: current?.filename ?? "",
            isLoading: mutation.isPending,
            onDownload: download,
            onPrint: print,
        },
    }
}

/**
 * Descarga directa del PDF de un documento sin ficha abierta (acciones de lista). Mismo endpoint
 * y manejo de errores que `useDocumentOutput`; el blob se libera apenas se descarga.
 */
export function useDocumentDownload(): (ref: DocumentOutputRef) => Promise<void> {
    return useCallback(async (ref: DocumentOutputRef) => {
        try {
            const file = await documentsApi.getPdf(ref.label, ref.id, ref.params)
            const url = URL.createObjectURL(file.blob)
            saveFile({ url, filename: file.filename })
            URL.revokeObjectURL(url)
        } catch (error: unknown) {
            showApiError(error, "No se pudo generar el PDF")
        }
    }, [])
}
