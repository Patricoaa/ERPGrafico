"use client"

import { CreditCard, Landmark } from "lucide-react"
import { useFormContext } from "react-hook-form"
import { Section } from "@/components/shared"
import { useAccountSearch } from "@/features/accounting"
import { formatMoney } from "@/lib/money"
import type { BankWizardValues } from "./schema"

export function BankSummaryStep() {
    const { getValues } = useFormContext<BankWizardValues>()
    const { accounts: ledger } = useAccountSearch()
    const { name, accounts, cards } = getValues()

    const ledgerLabel = (id: string) => {
        const match = ledger.find((a) => String(a.id) === id)
        return match ? `${match.code} - ${match.name}` : undefined
    }
    const icon = (Icon: typeof Landmark) => <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />

    return (
        <Section title="Se creará" description="Nada se guarda hasta confirmar.">
            <Section.Row leading={icon(Landmark)} title={name} meta="Banco" />
            {accounts.map((a, i) => (
                <Section.Row key={`account-${i}`} leading={icon(Landmark)} title={a.name} meta="Cuenta corriente" description={ledgerLabel(a.accountId)} />
            ))}
            {cards.map((c, i) => (
                <Section.Row key={`card-${i}`} leading={icon(CreditCard)} title={c.name} meta="Tarjeta de crédito" description={c.creditLimit ? `Cupo: ${formatMoney(c.creditLimit)}` : undefined} />
            ))}
            {accounts.length === 0 && cards.length === 0 && (
                <Section.Note>
                    Solo se creará el banco. Puedes agregar sus cuentas en Tesorería → Cuentas.
                </Section.Note>
            )}
        </Section>
    )
}
