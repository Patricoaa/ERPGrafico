"use client"

/**
 * NoteStep_Registration
 *
 * Unified DTE registration step for both sales and purchase note wizards.
 * Uses DteRegistrationPanel to offer assignment from RCV pending candidates
 * as primary option, and manual registration as fallback.
 */

import { useMemo } from "react"
import { Banner, DteEmitLaterSwitch, DteRegistrationPanel } from "@/components/shared"
import { type DteClass, type DteDirection, type FiscalMatchContext, getDteSiiCode, isDteClassAutoIssued } from "@/lib/dte"
import type { NoteType, RegistrationData } from "@/features/notes"

interface NoteStep_RegistrationProps {
    noteType: NoteType
    data: RegistrationData
    setData: (data: RegistrationData | ((prev: RegistrationData) => RegistrationData)) => void
    onPeriodValidityChange?: (isValid: boolean) => void
    onFolioValidityChange?: (isValid: boolean) => void
    direction?: DteDirection
    counterpartyRut?: string | null
    total?: number
}

export function NoteRegistrationStep({
    noteType,
    data,
    setData,
    onPeriodValidityChange,
    onFolioValidityChange,
    direction = "sale",
    counterpartyRut,
    total,
}: NoteStep_RegistrationProps) {
    // Se busca por el tipo de la nota: la factura origen traería facturas y se vincularía ella.
    const fiscalContext = useMemo<FiscalMatchContext>(() => {
        return {
            sii_code: getDteSiiCode(noteType as DteClass),
            counterparty_rut: counterpartyRut || undefined,
            amount: total && total > 0 ? total : undefined,
        }
    }, [noteType, counterpartyRut, total])

    return (
        <div className="w-full h-full flex flex-col space-y-6">
            {data.isPending && (
                <Banner tone="warning" bleed="lg">
                    Ha seleccionado diferir la {direction === "sale" ? "emisión" : "recepción"} del documento. El registro del folio y cuadre queda pospuesto.
                </Banner>
            )}

            {!isDteClassAutoIssued(noteType as DteClass, direction) && (
                <DteEmitLaterSwitch
                    isPending={!!data.isPending}
                    onChange={(pending) => {
                        setData((prev) => ({
                            ...prev,
                            isPending: pending,
                            documentNumber: pending ? "" : prev.documentNumber,
                            attachment: pending ? null : prev.attachment,
                            pickedFiscalMatchId: null,
                        }))
                        if (pending) {
                            onFolioValidityChange?.(true)
                            onPeriodValidityChange?.(true)
                        }
                    }}
                    direction={direction}
                />
            )}

            <DteRegistrationPanel
                data={{
                    dteClass: noteType as DteClass,
                    isPending: !!data.isPending,
                    folio: data.documentNumber || "",
                    issueDate: data.documentDate || "",
                    attachment: data.attachment || null,
                    pickedFiscalMatchId: data.pickedFiscalMatchId ?? null,
                    pickedFiscalMatchDate: data.pickedFiscalMatchDate ?? null,
                }}
                onChange={(next) => {
                    setData((prev) => ({
                        ...prev,
                        isPending: next.isPending,
                        documentNumber: next.folio,
                        documentDate: next.issueDate,
                        attachment: next.attachment,
                        pickedFiscalMatchId: next.pickedFiscalMatchId ?? null,
                        pickedFiscalMatchDate: next.pickedFiscalMatchDate ?? null,
                    }))
                }}
                direction={direction}
                fiscalMatchContext={fiscalContext}
                onFolioValidityChange={onFolioValidityChange}
                onPeriodValidityChange={onPeriodValidityChange}
            />
        </div>
    )
}
