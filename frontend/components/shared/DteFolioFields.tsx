"use client"

import { AttachmentField } from "./AttachmentField"
import { DTE_ATTACHMENT_ACCEPT, firstUploadedFile, isDteAttachmentRequired, uploadValues } from "./attachment-value"
import { FormGrid } from "./FormGrid"
import { FolioValidationInput } from "./FolioValidationInput"
import { PeriodValidationDateInput } from "./PeriodValidationDateInput"
import {
    ATTACHMENT_REQUIRED_DTE,
    type DteClass,
    type DteDirection,
} from "@/lib/dte"

export interface DteFolioFieldsProps {
    folio: string
    onFolioChange: (value: string) => void
    onFolioValidityChange?: (valid: boolean) => void
    issueDate: string
    onIssueDateChange: (value: string) => void
    onPeriodValidityChange?: (valid: boolean) => void
    attachment: File | null
    onAttachmentChange: (file: File | null) => void
    dteClass: DteClass
    direction?: DteDirection
    contactId?: number | null
    disabled?: boolean
    touchMode?: boolean
}

export function DteFolioFields({
    folio,
    onFolioChange,
    onFolioValidityChange,
    issueDate,
    onIssueDateChange,
    onPeriodValidityChange,
    attachment,
    onAttachmentChange,
    dteClass,
    direction = "sale",
    contactId,
    disabled = false,
    touchMode = false,
}: DteFolioFieldsProps) {
    const isPurchase = direction === "purchase"
    const requiresAttachment = ATTACHMENT_REQUIRED_DTE.has(dteClass)

    return (
        <FormGrid>
            <FormGrid.Item span={2}>
                <FolioValidationInput
                    value={folio}
                    onChange={onFolioChange}
                    onValidityChange={onFolioValidityChange}
                    dteType={dteClass}
                    contactId={contactId ?? undefined}
                    isPurchase={isPurchase}
                    disabled={disabled}
                    enableNumpad={touchMode}
                />
            </FormGrid.Item>

            <FormGrid.Item span={2}>
                <PeriodValidationDateInput
                    label="Fecha de Emisión"
                    date={issueDate ? new Date(`${issueDate}T12:00:00`) : undefined}
                    onDateChange={(d) => {
                        if (d) {
                            const year = d.getFullYear()
                            const month = String(d.getMonth() + 1).padStart(2, "0")
                            const day = String(d.getDate()).padStart(2, "0")
                            onIssueDateChange(`${year}-${month}-${day}`)
                        } else {
                            onIssueDateChange("")
                        }
                    }}
                    validationType="both"
                    onValidityChange={onPeriodValidityChange}
                    disabled={disabled}
                />
            </FormGrid.Item>

            <FormGrid.Item span="full">
                <AttachmentField
                    value={uploadValues(attachment)}
                    onChange={(value) => onAttachmentChange(firstUploadedFile(value))}
                    sources={["upload"]}
                    accept={DTE_ATTACHMENT_ACCEPT}
                    required={isDteAttachmentRequired(dteClass)}
                    disabled={disabled}
                    label={requiresAttachment ? "Adjunto (obligatorio)" : "Adjunto (opcional)"}
                />
            </FormGrid.Item>
        </FormGrid>
    )
}
