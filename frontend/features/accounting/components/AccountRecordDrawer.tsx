"use client"

import { AccountDrawer } from "@/features/finance"
import { useAccounts } from "../hooks/useAccounts"
import type { Account } from "../types"

interface AccountRecordDrawerProps {
    account: Account
    /** The detail (with `edit_lock`) is still loading: the form stays disabled (ADR-0170). */
    recordPending?: boolean
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess?: () => void
}

/**
 * Ficha de una cuenta contable como pestaña propia (ADR-0152): el registro de drawers entrega la cuenta
 * (`RecordDrawer`, con su detalle) y este envoltorio trae el plan de cuentas para el selector de cuenta padre.
 * La creación (con `parentId`) sigue en el panel de la página.
 */
export function AccountRecordDrawer({ account, recordPending = false, open, onOpenChange, onSuccess }: AccountRecordDrawerProps) {
    const { accounts } = useAccounts()
    return (
        <AccountDrawer
            accounts={accounts}
            account={account}
            recordPending={recordPending}
            open={open}
            onOpenChange={onOpenChange}
            onSuccess={() => onSuccess?.()}
        />
    )
}
