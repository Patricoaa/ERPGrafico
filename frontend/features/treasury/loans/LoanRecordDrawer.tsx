"use client"

import { useState } from "react"
import type { BankLoan } from "./types"
import { LoanDisburseDrawer } from "./LoanDisburseDrawer"
import { LoanViewDrawer } from "./LoanViewDrawer"

interface LoanRecordDrawerProps {
    id: number
    open: boolean
    onOpenChange: (open: boolean) => void
}

/**
 * Detalle de un crédito como pestaña propia (ADR-0152). Desembolsar es una acción de la ficha: se resuelve
 * dentro de la misma pestaña y al terminar o cancelar vuelve al detalle (ADR-0168: las acciones no son enlaces).
 */
export function LoanRecordDrawer({ id, open, onOpenChange }: LoanRecordDrawerProps) {
    const [disbursing, setDisbursing] = useState<BankLoan | null>(null)

    if (disbursing) {
        return (
            <LoanDisburseDrawer
                open={open}
                onOpenChange={(next) => { if (!next) setDisbursing(null) }}
                loan={disbursing}
                onSuccess={() => setDisbursing(null)}
            />
        )
    }
    return <LoanViewDrawer loanId={id} open={open} onOpenChange={onOpenChange} onDisburse={setDisbursing} />
}
