"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import { BaseModal, LabeledInput, FormStack } from '@/components/shared'
import { Hash, Landmark, CreditCard } from "lucide-react"
import { usePaymentReference } from "@/features/treasury/hooks/usePayments"

import { formatPlainDate } from "@/lib/utils"
import { EmptyState, MoneyDisplay, CancelButton, SubmitButton, Section, FormFooter } from "@/components/shared"
import { Card } from "@/components/ui/card"

export interface Payment {
    id: number
    amount: number | string
    payment_method: string
    payment_method_display?: string
    transaction_number?: string
    is_pending_registration?: boolean
    date?: string
    created_at?: string
    reference?: string
}

interface PaymentReferenceModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    payments: Payment[]
    onSuccess: () => void
}

export function PaymentReferenceModal({
    open,
    onOpenChange,
    payments,
    onSuccess
}: PaymentReferenceModalProps) {
    // Filter payments that need a reference (TRANSFER or CARD with missing info)
    const pendingPayments = payments?.filter((p: Payment) => {
        const method = p.payment_method?.toUpperCase()
        const isTransferOrCard = method === 'TRANSFER' || method === 'CARD' || method === 'BANK'
        const hasNoRef = !p.transaction_number || p.transaction_number === "" || p.transaction_number === "null"
        return isTransferOrCard && (p.is_pending_registration || hasNoRef)
    }) || []

    const [selectedPaymentId, setSelectedPaymentId] = useState<number | null>(
        pendingPayments.length > 0 ? pendingPayments[0].id : null
    )
    const [transactionNumber, setTransactionNumber] = useState("")
    const { updatePayment, isUpdating } = usePaymentReference()

    const handleSave = async () => {
        if (!selectedPaymentId || !transactionNumber) return

        try {
            await updatePayment({
                id: selectedPaymentId,
                payload: {
                    transaction_number: transactionNumber,
                    is_pending_registration: false,
                }
            })
            onSuccess()
            onOpenChange(false)
        } catch (error) {
            console.error("Error updating payment reference:", error)
        }
    }

    const selectedPayment = pendingPayments.find(p => p.id === selectedPaymentId)

    return (
        <BaseModal
            open={open}
            onOpenChange={onOpenChange}
            icon={Hash}
            title="Registrar N° Operación"
            size="sm"
            footer={(
                <FormFooter
                    actions={
                        <>
                            <CancelButton onClick={() => onOpenChange(false)} />
                            <SubmitButton
                                onClick={handleSave}
                                disabled={!selectedPaymentId || !transactionNumber}
                                loading={isUpdating}
                            >
                                Guardar Registro
                            </SubmitButton>
                        </>
                    }
                />
            )}
        >
            <div className="py-2">
                <FormStack level="sections">
                    {pendingPayments.length > 1 && (
                        <FormStack>
                            <Section.Header title="Seleccionar Pago" icon={Hash} />
                            <div className="flex flex-col gap-2">
                                {pendingPayments.map((p) => (
                                    <Button
                                        key={p.id}
                                        variant={selectedPaymentId === p.id ? "default" : "outline"}
                                        className="justify-start h-auto py-3 px-4 flex flex-col items-start gap-1"
                                        onClick={() => setSelectedPaymentId(p.id)}
                                    >
                                        <div className="flex w-full justify-between items-center">
                                            <MoneyDisplay amount={p.amount} className="font-medium" />
                                            <span className="text-3xs font-medium uppercase text-muted-foreground opacity-60">
                                                {p.payment_method === 'BANK' || p.payment_method === 'TRANSFER' ? 'Transferencia' : 'Tarjeta'}
                                            </span>
                                        </div>
                                        <span className="text-3xs opacity-70">{formatPlainDate(p.date || p.created_at)}</span>
                                    </Button>
                                ))}
                            </div>
                        </FormStack>
                    )}

                    {selectedPayment && (
                        <FormStack>
                            <Card variant="dashed" className="flex items-center gap-4 p-4">
                                <div className="p-3 bg-card border rounded-full shadow-card">
                                    {selectedPayment.payment_method === 'TRANSFER' ? (
                                        <Landmark className="h-6 w-6 text-primary" />
                                    ) : (
                                        <CreditCard className="h-6 w-6 text-income" />
                                    )}
                                </div>
                                <div>
                                    <MoneyDisplay amount={selectedPayment.amount} className="text-lg font-black" />
                                    <div className="text-xs text-muted-foreground uppercase font-bold">
                                        Pago de {formatPlainDate(selectedPayment.date || selectedPayment.created_at)}
                                    </div>
                                </div>
                            </Card>

                            <div>
                                <LabeledInput
                                    label={<span className="flex items-center gap-1"><Hash className="h-3 w-3" /> Número de Folio / Operación / Voucher</span>}
                                    placeholder="Ej: 99884455"
                                    value={transactionNumber}
                                    onChange={(e) => setTransactionNumber(e.target.value)}
                                    className="text-lg font-bold h-12"
                                    autoFocus
                                />
                                <p className="text-3xs text-muted-foreground italic mt-1">
                                    * Esto completará el registro del pago y lo marcará como validado.
                                </p>
                            </div>
                        </FormStack>
                    )}

                    {pendingPayments.length === 0 && (
                        <EmptyState context="finance" variant="compact" description="No hay pagos pendientes de registro para esta orden" />
                    )}
                </FormStack>
            </div>
        </BaseModal>
    )
}
