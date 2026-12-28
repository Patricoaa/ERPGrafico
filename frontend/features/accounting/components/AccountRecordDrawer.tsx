"use client"

import { lazy, Suspense } from "react"
import { useAccounts } from "../hooks/useAccounts"
import type { Account } from "../types"

// Carga bajo demanda: evita un import en ejecución contra el orden de features (ADR-0180).
const AccountDrawer = lazy(() =>
    import("@/features/finance").then((m) => ({ default: m.AccountDrawer })),
)

interface AccountRecordDrawerProps {
    account: Account
    /** The detail (with `edit_lock`) is still loading: the form stays disabled (ADR-0170). */
    recordPending?: boolean
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess?: () => void
    /** Vista inicial (`ledger[:desde:hasta]`, ADR-0259). */
    view?: string
}

/**
 * Ficha de una cuenta contable como pestaña propia (ADR-0152): el registro de drawers entrega la cuenta
 * (`RecordDrawer`, con su detalle) y este envoltorio trae el plan de cuentas para el selector de cuenta padre.
 * La creación sigue en el panel de la página.
 */
export function AccountRecordDrawer({ account, recordPending = false, open, onOpenChange, onSuccess, view }: AccountRecordDrawerProps) {
    const { accounts } = useAccounts()
    return (
        <Suspense fallback={null}>
            <AccountDrawer
                accounts={accounts}
                account={account}
                recordPending={recordPending}
                open={open}
                onOpenChange={onOpenChange}
                onSuccess={() => onSuccess?.()}
                view={view}
            />
        </Suspense>
    )
}
