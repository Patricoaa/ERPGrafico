"use client"

import { useState } from "react"
import { Ban } from "lucide-react"
import { toast } from "sonner"
import { getErrorMessage } from "@/lib/errors"
import { BaseModal, CancelButton, FormFooter, FormStack } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { PaymentMethodSelector, type PaymentData } from "@/features/treasury"
import { useAnnulPayment, useRegisterPaymentReturn } from "../hooks/useOrdersMutations"

interface AnnulPaymentModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    paymentId: number
    paymentAmount: number
    isSale: boolean
    onSuccess?: () => void
    /** 'annul' anula/revierte el pago; 'return' crea un pago devolución separado. Default: 'annul'. */
    mode?: 'annul' | 'return'
}

const EMPTY_PAYMENT: PaymentData = { method: null, amount: 0, treasuryAccountId: null, paymentMethodId: null }

/**
 * Anular un pago contabilizado con devolución (INT-15: siempre por el monto completo).
 * Extraído de TreasuryPhase del Order Hub (ADR-0083); lo usan el Hub y la ficha documental.
 */
export function AnnulPaymentModal({ open, onOpenChange, paymentId, paymentAmount, isSale, onSuccess, mode = 'annul' }: AnnulPaymentModalProps) {
    const { annulPayment } = useAnnulPayment()
    const { registerPaymentReturn } = useRegisterPaymentReturn()
    // Montar con `key={paymentId}` para reiniciar el formulario al cambiar de pago.
    const [paymentData, setPaymentData] = useState<PaymentData>({ ...EMPTY_PAYMENT, amount: paymentAmount })
    const [reason, setReason] = useState("")
    const [isAnnuling, setIsAnnuling] = useState(false)

    const isReturn = mode === 'return'
    const isPartialRefund = !isReturn && paymentData.amount > 0 && paymentData.amount !== paymentAmount

    const handleAnnul = async () => {
        setIsAnnuling(true)
        try {
            if (isReturn) {
                await registerPaymentReturn({
                    paymentId,
                    amount: paymentData.amount,
                    reason,
                    treasuryAccountId: paymentData.treasuryAccountId ? Number(paymentData.treasuryAccountId) : null,
                })
            } else {
                await annulPayment({
                    id: paymentId,
                    reason,
                    treasuryAccountId: paymentData.treasuryAccountId ? Number(paymentData.treasuryAccountId) : undefined,
                    amount: paymentData.amount || undefined,
                })
            }
            onOpenChange(false)
            onSuccess?.()
        } catch (error: unknown) {
            toast.error(getErrorMessage(error) || (isReturn ? "Error al registrar devolución" : "Error al anular el pago"))
        } finally {
            setIsAnnuling(false)
        }
    }

    return (
        <BaseModal
            open={open}
            onOpenChange={onOpenChange}
            icon={Ban}
            title={isReturn ? "Registrar Devolución de Pago" : "Anular Pago"}
            size="lg"
            footer={
                <FormFooter
                    actions={
                        <>
                    <CancelButton onClick={() => onOpenChange(false)} />
                    <Button
                        className="bg-warning hover:bg-warning/90"
                        onClick={handleAnnul}
                        disabled={
                            isAnnuling ||
                            !reason.trim() ||
                            (paymentData.amount > 0 && !paymentData.treasuryAccountId) ||
                            isPartialRefund
                        }
                    >
                        {isAnnuling ? (isReturn ? 'Registrando...' : 'Anulando...') : (isReturn ? 'Registrar Devolución' : 'Anular con Devolución')}
                    </Button>
                        </>
                    }
                />
            }
        >
            <div className="py-2">
                <FormStack>
                    <PaymentMethodSelector
                        operation={isSale ? 'sales' : 'purchases'}
                        total={paymentAmount}
                        paymentData={paymentData}
                        onPaymentDataChange={setPaymentData}
                        labels={{
                            totalLabel: 'Total del Pago',
                            amountLabel: 'Monto a Devolver',
                            differencePositiveLabel: 'Diferencia',
                            differenceNegativeLabel: 'Deuda Pendiente',
                            amountModalTitle: 'Monto a devolver',
                        }}
                        methodTitle={
                            <p className="text-xs text-muted-foreground font-medium mb-1">
                                Seleccione el método y la cuenta donde se registrará la devolución.
                            </p>
                        }
                    />
                    {isPartialRefund && (
                        <p className="text-xs text-warning-text">
                            La anulación devuelve el pago completo. Para una devolución parcial use
                            &quot;Registrar devolución&quot; o una Nota de Crédito.
                        </p>
                    )}
                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-medium text-foreground">
                            Motivo de la anulación <span className="text-destructive">*</span>
                        </label>
                        <Textarea
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder={isReturn ? "Indique el motivo de la devolución..." : "Indique el motivo de la anulación y devolución..."}
                            rows={3}
                            disabled={isAnnuling}
                        />
                    </div>
                </FormStack>
            </div>
        </BaseModal>
    )
}
