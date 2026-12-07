"use client"

import { useState, useEffect } from "react"
import { useServerDate } from "@/hooks/useServerDate"
import { BaseModal } from './BaseModal'
import { FormFooter } from './FormFooter'
import { CancelButton, SubmitButton } from './ActionButtons'
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {FileEdit, CheckCircle2} from "lucide-react"
import { toast } from "sonner"
import { FolioValidationInput } from "./FolioValidationInput"
import { usePeriodValidation } from "@/hooks/usePeriodValidation"

import { PeriodValidationDateInput } from "./PeriodValidationDateInput"
import { FormStack } from "./FormStack"

interface DocumentCompletionModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    invoiceId: number
    invoiceType: string
    /** Callback to execute the completion. Receives a FormData with number, date, and optional document_attachment. */
    onComplete: (invoiceId: number, formData: FormData) => Promise<void>
    onSuccess?: () => void
    contactId?: number
    isPurchase?: boolean
}

export function DocumentCompletionModal({
    open,
    onOpenChange,
    invoiceId,
    invoiceType,
    onComplete,
    onSuccess,
    contactId,
    isPurchase
}: DocumentCompletionModalProps) {
    const { dateString } = useServerDate()
    const { validatePeriodImmediate, isClosed: periodClosed, message: periodMessage } = usePeriodValidation()
    const [reference, setReference] = useState("")
    const [date, setDate] = useState("")
    const [attachment, setAttachment] = useState<File | null>(null)
    const [isFolioValid, setIsFolioValid] = useState(true)
    const [submitting, setSubmitting] = useState(false)

    useEffect(() => {
        if (dateString) {
            requestAnimationFrame(() => setDate((current) => current || dateString))
        }
    }, [dateString])

    useEffect(() => {
        if (date) {
            validatePeriodImmediate(date, 'both')
        }
    }, [date, validatePeriodImmediate])

    const handleSubmit = async () => {
        if (!reference) {
            toast.error("El número de folio es obligatorio para completar el documento")
            return
        }

        if (invoiceType === 'FACTURA' && !attachment) {
            toast.error("El documento adjunto es obligatorio para Facturas")
            return
        }

        if (periodClosed) {
            toast.error(periodMessage || `El periodo para la fecha ${date} se encuentra CERRADO.`)
            return
        }

        if (!isFolioValid) {
            toast.error("El número de folio ya ha sido utilizado. Ingrese uno válido para continuar.")
            return
        }

        setSubmitting(true)
        try {
            const formData = new FormData()
            formData.append('number', reference)
            formData.append('date', date)
            if (attachment) {
                formData.append('document_attachment', attachment)
            }

            await onComplete(invoiceId, formData)

            toast.success("Documento finalizado correctamente")
            onOpenChange(false)
            onSuccess?.()
        } catch (error: unknown) {
            console.error("Error finalizing document:", error)
            const apiError = error as { response?: { data?: { error?: string } } }
            toast.error(apiError.response?.data?.error || "Error al finalizar el documento")
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <BaseModal
            asDialog
            open={open}
            onOpenChange={onOpenChange}
            size="sm"
            icon={FileEdit}
            title="Completar Datos del Documento"
            description="Ingrese el folio, fecha y adjunte el documento legal para finalizar el registro."
            footer={
                <FormFooter
                    actions={
                        <>
                            <CancelButton onClick={() => onOpenChange(false)} disabled={submitting} />
                            <SubmitButton onClick={handleSubmit} loading={submitting} disabled={submitting || !isFolioValid}>
                                Finalizar Documento
                            </SubmitButton>
                        </>
                    }
                />
            }
        >
            <div className="py-4">
                <FormStack>
                    <div className="space-y-2">
                        <FolioValidationInput
                            value={reference}
                            onChange={setReference}
                            onValidityChange={setIsFolioValid}
                            contactId={contactId}
                            isPurchase={isPurchase}
                            dteType={invoiceType}
                            placeholder="Ej: 12345"
                        />
                    </div>

                    <PeriodValidationDateInput
                        label="Fecha de Emisión"
                        required
                        date={date ? new Date(date + 'T12:00:00') : undefined}
                        onDateChange={(d) => {
                            if (!d) {
                                setDate("")
                                return
                            }
                            setDate(d.toISOString().split('T')[0])
                        }}
                        validationType="both"
                    />

                    <div className="space-y-2">
                        <Label>
                            Adjuntar Documento {invoiceType === 'FACTURA' ? <span className="text-destructive">*</span> : "(Opcional)"}
                        </Label>
                        <div className="flex items-center gap-2">
                            <Input
                                type="file"
                                onChange={(e) => setAttachment(e.target.files?.[0] || null)}
                                className="cursor-pointer"
                            />
                        </div>
                        {attachment && (
                            <div className="text-xs text-success-text font-medium flex items-center gap-1 mt-1">
                                <CheckCircle2 className="h-3 w-3" /> {attachment.name}
                            </div>
                        )}
                    </div>
                </FormStack>
            </div>
        </BaseModal>
    )
}

export default DocumentCompletionModal
