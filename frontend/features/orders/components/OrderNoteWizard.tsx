"use client"

import { Suspense, useMemo } from "react"
import dynamic from "next/dynamic"
import { useInvalidateDocuments } from "@/features/documents"
import { UnifiedNoteWizard, type NoteLineItem, type NoteType } from "@/features/notes"
import { applyStepLines, toStepLines, type NoteMfgStepLine } from "../utils/noteManufacturingLines"
import { useSalesNoteWizardAdapter } from "@/features/billing"

const Step2_ManufacturingDetails = dynamic(
    () => import("@/features/sales").then(m => m.Step2_ManufacturingDetails),
    { ssr: false },
)

/** Sales-owned manufacturing step injected into the notes wizard (notes must not import sales). */
function SalesManufacturingStep({ lines, setLines }: { lines: NoteLineItem[]; setLines: (lines: NoteLineItem[]) => void }) {
    const stepLines = useMemo(() => toStepLines(lines), [lines])
    return (
        <Suspense fallback={<div />}>
            <Step2_ManufacturingDetails
                orderLines={stepLines}
                setOrderLines={(edited) => setLines(applyStepLines(lines, edited as NoteMfgStepLine[]))}
            />
        </Suspense>
    )
}

interface OrderNoteWizardProps {
    noteType: NoteType
    /** Factura POSTED (no nota) sobre la que se emite la NC/ND */
    invoiceId: number | null
    onOpenChange: (open: boolean) => void
}

/**
 * Cableado del wizard de notas (venta o compra, según la factura origen): factura vía adaptador de
 * billing + paso de fabricación inyectado desde sales.
 */
export function OrderNoteWizard({ noteType, invoiceId, onOpenChange }: OrderNoteWizardProps) {
    const invalidateDocuments = useInvalidateDocuments()
    const { fetchSource, onSubmit } = useSalesNoteWizardAdapter(invoiceId)

    return (
        <UnifiedNoteWizard
            open
            onOpenChange={onOpenChange}
            initialType={noteType}
            features={{ logistics: true, manufacturing: true }}
            renderManufacturingStep={({ lines, setLines }) => (
                <SalesManufacturingStep lines={lines} setLines={setLines} />
            )}
            fetchSource={fetchSource}
            onSubmit={onSubmit}
            // La ficha de origen muestra la nota nueva.
            onSuccess={() => { void invalidateDocuments() }}
        />
    )
}
