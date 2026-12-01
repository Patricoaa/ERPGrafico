"use client"

import { Download, FileText, Printer } from "lucide-react"
import { BaseModal, Skeleton } from "@/components/shared"
import { Button } from "@/components/ui/button"
import type { DocumentPreviewState } from "../hooks/useDocumentOutput"

export interface DocumentPreviewModalProps extends DocumentPreviewState {
    /** Nombre del documento para el título (p. ej. «OV-000482»). */
    title: string
}

/** Vista previa del PDF de un documento con Descargar e Imprimir (ADR-0169 §7). */
export function DocumentPreviewModal({ open, onOpenChange, url, filename, isLoading, onDownload, onPrint, title }: DocumentPreviewModalProps) {
    const ready = !!url && !isLoading
    return (
        <BaseModal
            open={open}
            onOpenChange={onOpenChange}
            size="xl"
            icon={FileText}
            title={`Vista previa · ${title}`}
            description={filename || undefined}
            hideScrollArea
            footer={(
                <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={onDownload} disabled={!ready}>
                        <Download className="mr-2 h-4 w-4" />
                        Descargar PDF
                    </Button>
                    <Button onClick={onPrint} disabled={!ready}>
                        <Printer className="mr-2 h-4 w-4" />
                        Imprimir
                    </Button>
                </div>
            )}
        >
            <div className="h-[72vh] w-full">
                {ready ? (
                    <iframe src={url} title={`PDF ${title}`} className="h-full w-full rounded-md border border-border bg-muted" />
                ) : (
                    <Skeleton className="h-full w-full rounded-md" aria-label="Generando PDF" />
                )}
            </div>
        </BaseModal>
    )
}
