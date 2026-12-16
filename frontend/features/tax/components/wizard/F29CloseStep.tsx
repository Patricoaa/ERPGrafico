"use client"

import { useState } from "react"
import { Eye, FileText, RefreshCw, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { AttachmentField, firstUploadedFile, Section, uploadValues } from "@/components/shared"
import type { F29CloseController } from "../../hooks/useF29Close"
import type { TaxDeclaration } from "../../types"

interface F29CloseStepProps {
    declaration: TaxDeclaration
    /** Estado del cierre (`useF29Close`); la acción "Confirmar Cierre" vive en el footer del wizard. */
    close: Pick<F29CloseController, "file" | "setFile" | "hasDocument">
}

/**
 * Paso "Cierre" del wizard F29: adjuntar el comprobante PDF. El botón que cierra el período está en
 * el footer del wizard, igual que el resto de las acciones de avance.
 */
export function F29CloseStep({ declaration, close }: F29CloseStepProps) {
    const [replacing, setReplacing] = useState(false)
    const showDropzone = !close.hasDocument || replacing || close.file !== null

    return (
        <div className="space-y-6">
            <div className="flex items-start gap-3">
                <FileText className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                <p className="text-sm text-muted-foreground">
                    Para cerrar el período {declaration.tax_period_display}, adjunta el comprobante o formulario F29 en PDF. (Obligatorio)
                </p>
            </div>
            <Section.Header
                as="h3"
                title="Comprobante F29"
                actions={close.hasDocument && declaration.document && (
                    <>
                        <Button variant="outline" size="sm" className="h-control-xs shrink-0 gap-1 text-xs" asChild>
                            <a href={declaration.document} target="_blank" rel="noopener noreferrer">
                                <Eye className="h-3.5 w-3.5" aria-hidden />
                                Ver adjunto
                            </a>
                        </Button>
                        {showDropzone
                            ? <Section.Action text="Mantener el actual" icon={X} onClick={() => { close.setFile(null); setReplacing(false) }} />
                            : <Section.Action text="Reemplazar" icon={RefreshCw} variant="outline" onClick={() => setReplacing(true)} />}
                    </>
                )}
            />
            {showDropzone
                ? <AttachmentField value={uploadValues(close.file)} onChange={(value) => close.setFile(firstUploadedFile(value))} sources={["upload"]} accept="application/pdf,.pdf" />
                : <p className="text-xs text-muted-foreground">Ya hay un comprobante adjunto; el período se cerrará con él.</p>}
        </div>
    )
}
