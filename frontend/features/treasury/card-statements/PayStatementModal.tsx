"use client"

import React, { useState } from 'react'
import { CheckCircle } from 'lucide-react'
import { BaseModal, Metric, MoneyDisplay, FormFooter, CancelButton, SubmitButton } from '@/components/shared'
import { useTreasuryAccounts } from '../hooks/useTreasuryAccounts'
import { useCardStatementMutations } from '../hooks/useCardStatements'
import type { CreditCardStatement } from './types'
import type { TreasuryAccount } from '@/features/treasury/types'

interface PayStatementModalProps {
    statement: CreditCardStatement | null
    open: boolean
    onOpenChange: (open: boolean) => void
}

export function PayStatementModal({ statement, open, onOpenChange }: PayStatementModalProps) {
    const { accounts } = useTreasuryAccounts()
    const { pay, isPaying } = useCardStatementMutations()
    const [paymentAccountId, setPaymentAccountId] = useState<number | null>(null)

    const bankAccounts = accounts.filter(
        (a: TreasuryAccount) =>
            (a.account_type === 'CHECKING' || a.account_type === 'CASH') &&
            statement?.card_account_bank != null &&
            a.bank === statement.card_account_bank,
    )

    const handlePay = async () => {
        if (!statement || !paymentAccountId) return
        await pay({ id: statement.id, payload: { payment_account: paymentAccountId } })
        onOpenChange(false)
    }

    if (!open || !statement) return null

    return (
        <BaseModal
            open={open}
            onOpenChange={onOpenChange}
            icon={CheckCircle}
            title={`Pagar ${statement.display_id}`}
            size="sm"
            footer={
                <FormFooter
                    actions={
                        <>
                            <CancelButton onClick={() => onOpenChange(false)} />
                            <SubmitButton
                                onClick={handlePay}
                                loading={isPaying}
                                disabled={!paymentAccountId || isPaying}
                            >
                                Confirmar Pago
                            </SubmitButton>
                        </>
                    }
                />
            }
        >
            <div className="space-y-4">
                <Metric
                    label="Total a pagar"
                    value={<MoneyDisplay showColor={false} amount={parseFloat(statement.total_to_pay)} />}
                />

                <div>
                    <label className="text-sm font-medium">Cuenta bancaria origen</label>
                    <select
                        className="mt-1 block w-full rounded-sm border border-input bg-background px-3 py-2 text-sm"
                        value={paymentAccountId ?? ''}
                        onChange={(e) => setPaymentAccountId(Number(e.target.value) || null)}
                    >
                        <option value="">Seleccionar cuenta...</option>
                        {bankAccounts.map((a: TreasuryAccount) => (
                            <option key={a.id} value={a.id}>
                                {a.name}
                            </option>
                        ))}
                    </select>
                </div>
            </div>
        </BaseModal>
    )
}
