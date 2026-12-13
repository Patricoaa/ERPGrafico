"use client"

import type React from "react";
import { useEffect, useMemo, useState } from "react"
import {
    Landmark, CreditCard, Banknote, Plus, Info,
} from "lucide-react"
import { DataCell } from "@/components/shared"
import { FormGrid, FormStack, GenericWizard, LabeledInput, LabeledSelect, MultiSelectTagInput, Section } from "@/components/shared"
import { formatMoney } from "@/lib/money"
import type { WizardStep } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { AccountSelector } from "@/components/selectors/AccountSelector"
import { useBanks } from "../hooks/useMasterData"
import { useProvisionAccount, useTreasuryAccounts } from "../hooks/useTreasuryAccounts"
import { useLoanMutations } from "../loans"
import { CASH_POOL_CODE_PREFIX } from "../lib/cashPool"
import { useAccountSearch } from "@/features/accounting"

// ─── Local types ─────────────────────────────────────────────────────────────

interface NewCheckingAccount {
    name: string
    accountNumber: string
    tenders: string[]    // CHECK, TRANSFER, DEBIT_CARD
    currency: string
    accountId: string | null
    accountLabel: string
}

interface NewCreditCard {
    name: string
    cardNumber: string
    currency: string
    creditLimit: string
    accountId: string | null
}

interface NewLoan {
    loan_number: string
    currency: "CLP" | "UF"
    principal: string
    interest_rate: string
    rate_basis: "MONTHLY" | "ANNUAL"
    amortization_system: "FRENCH" | "LINEAR"
    term_months: string
    start_date: string
    first_due_date: string
    disbursement_account: string
    liability_account: string
    notes: string
}

function emptyAccount(): NewCheckingAccount {
    return { name: "", accountNumber: "", tenders: [], currency: "CLP", accountId: null, accountLabel: "" }
}

function emptyCard(): NewCreditCard {
    return { name: "", cardNumber: "", currency: "CLP", creditLimit: "", accountId: null }
}

function emptyLoan(): NewLoan {
    return {
        loan_number: "", currency: "CLP",
        principal: "", interest_rate: "", rate_basis: "MONTHLY",
        amortization_system: "FRENCH", term_months: "12",
        start_date: "", first_due_date: "",
        disbursement_account: "", liability_account: "", notes: "",
    }
}

// ─── Sub-components ───────────────────────────────────────────────────────────


function SkipHint({ text }: { text: string }) {
    return (
        <div className="flex items-start gap-2 p-3 rounded-md bg-muted/20 border border-border/40">
            <Info className="h-3.5 w-3.5 text-muted-foreground/50 mt-0.5 shrink-0" />
            <p className="text-xs text-muted-foreground/70">{text}</p>
        </div>
    )
}

function ItemCard({
    index,
    onRemove,
    children,
}: {
    index: number
    onRemove: () => void
    children: React.ReactNode
}) {
    return (
        <div className="rounded-md border border-border/50 bg-background overflow-hidden">
            <div className="flex items-center justify-between px-3 py-2 bg-muted/20 border-b border-border/40">
                <span className="text-3xs font-bold uppercase tracking-widest text-muted-foreground/60">
                    Ítem {index + 1}
                </span>
                <DataCell.Action action="delete" onClick={onRemove} />
            </div>
            <div className="p-3">
                <FormStack>{children}</FormStack>
            </div>
        </div>
    )
}

const TENDER_OPTIONS = [
    { label: "Transferencias", value: "TRANSFER" },
    { label: "Chequera (cheques emitidos)", value: "CHECK" },
    { label: "Tarjeta de Débito", value: "DEBIT_CARD" },
]

const CURRENCY_OPTIONS = [
    { value: "CLP", label: "Pesos (CLP)" },
    { value: "UF", label: "UF" },
    { value: "USD", label: "Dólar (USD)" },
]

// ─── Main component ───────────────────────────────────────────────────────────

interface BankCreationWizardProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess?: () => void
}

export function BankCreationWizard({ open, onOpenChange, onSuccess }: BankCreationWizardProps) {
    const { createBank, updateBank, isCreating: isBankCreating, isUpdating: isBankUpdating } = useBanks()
    const { provision, isProvisioning } = useProvisionAccount()
    const { create: createLoan, isCreating: isLoanCreating } = useLoanMutations()
    const { accounts: existingAccounts } = useTreasuryAccounts()
    const { accounts: allAccountingAccounts } = useAccountSearch()

    const isCreating = isBankCreating || isBankUpdating || isProvisioning || isLoanCreating

    // Bank
    const [bankName, setBankName] = useState("")
    const [bankCode, setBankCode] = useState("")
    const [bankSwift, setBankSwift] = useState("")
    const [createdBankId, setCreatedBankId] = useState<number | null>(null)

    // Checking accounts
    const [checkingAccounts, setCheckingAccounts] = useState<NewCheckingAccount[]>([])

    // Credit cards
    const [creditCards, setCreditCards] = useState<NewCreditCard[]>([])

    // Loans
    const [loans, setLoans] = useState<NewLoan[]>([])

    // Existing treasury accounts for loan selectors
    const disbursementOptions = useMemo(
        () =>
            (existingAccounts ?? [])
                .filter((a) => a.account_type === "CHECKING" || a.account_type === "CASH")
                .map((a) => ({ value: String(a.id), label: a.name })),
        [existingAccounts],
    )

    useEffect(() => {
        if (!open) return
        const id = requestAnimationFrame(() => {
            setBankName("")
            setBankCode("")
            setBankSwift("")
            setCreatedBankId(null)
            setCheckingAccounts([])
            setCreditCards([])
            setLoans([])
        })
        return () => cancelAnimationFrame(id)
    }, [open])

    // ── Mutators ──────────────────────────────────────────────────────────────

    const updateAccount = (i: number, patch: Partial<NewCheckingAccount>) =>
        setCheckingAccounts((prev) => prev.map((a, idx) => (idx === i ? { ...a, ...patch } : a)))

    const updateCard = (i: number, patch: Partial<NewCreditCard>) =>
        setCreditCards((prev) => prev.map((c, idx) => (idx === i ? { ...c, ...patch } : c)))

    const updateLoan = (i: number, patch: Partial<NewLoan>) =>
        setLoans((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)))

    // ── Step handlers ─────────────────────────────────────────────────────────

    const handleCreateBank = async (): Promise<boolean> => {
        try {
            const payload = {
                name: bankName.trim(),
                code: bankCode.trim() || undefined,
                swift_code: bankSwift.trim() || undefined,
            }
            if (createdBankId !== null) {
                await updateBank({ id: createdBankId, payload })
                return true
            }
            const result = await createBank(payload)
            setCreatedBankId(result.id)
            return true
        } catch {
            return false
        }
    }

    const handleComplete = async () => {
        if (!createdBankId) return
        try {
            for (const acc of checkingAccounts) {
                if (!acc.name.trim()) continue
                await provision({
                    name: acc.name.trim(),
                    account_type: "CHECKING",
                    bank: createdBankId,
                    account_number: acc.accountNumber.trim() || null,
                    currency: acc.currency,
                    account: acc.accountId ? parseInt(acc.accountId) : null,
                    tenders: acc.tenders,
                    usage: "both",
                })
            }
            for (const card of creditCards) {
                if (!card.name.trim()) continue
                await provision({
                    name: card.name.trim(),
                    account_type: "CREDIT_CARD",
                    bank: createdBankId,
                    currency: card.currency,
                    account: card.accountId ? parseInt(card.accountId) : null,
                    card_number: card.cardNumber.trim(),
                    credit_limit: card.creditLimit ? Number(card.creditLimit) : null,
                    tenders: [],
                    usage: "purchases",
                })
            }
            for (const loan of loans) {
                if (!loan.principal || !loan.start_date || !loan.disbursement_account) continue
                await createLoan({
                    lender: createdBankId,
                    loan_number: loan.loan_number || undefined,
                    currency: loan.currency,
                    principal: loan.principal,
                    interest_rate: loan.interest_rate,
                    rate_basis: loan.rate_basis,
                    amortization_system: loan.amortization_system,
                    term_months: parseInt(loan.term_months) || 12,
                    start_date: loan.start_date,
                    first_due_date: loan.first_due_date,
                    disbursement_account: parseInt(loan.disbursement_account),
                    liability_account: parseInt(loan.liability_account),
                    notes: loan.notes || undefined,
                })
            }
            onSuccess?.()
            onOpenChange(false)
        } catch {
            // Error handled by hooks
        }
    }

    // ── Steps ─────────────────────────────────────────────────────────────────

    const loansValid = loans.every(
        (l) =>
            l.principal.trim() &&
            l.interest_rate.trim() &&
            l.term_months.trim() &&
            l.start_date &&
            l.first_due_date &&
            l.disbursement_account &&
            l.liability_account,
    )

    const steps: WizardStep[] = useMemo(
        () => [
            // ── 1. Datos del banco ────────────────────────────────────────────
            {
                id: "bank-data",
                title: "Datos del Banco",
                isValid: !!bankName.trim(),
                onNext: handleCreateBank,
                component: (
                    <div className="pt-2">
                        <FormStack>
                            <Section.Header title="Identificación" icon={Landmark} />
                            <LabeledInput
                                label="Nombre del Banco"
                                required
                                placeholder="Ej: Banco de Chile"
                                value={bankName}
                                onChange={(e) => setBankName(e.target.value)}
                            />
                            <FormGrid>
                                <FormGrid.Item span={2}>
                                    <LabeledInput
                                        label="Código (opcional)"
                                        placeholder="Ej: 001"
                                        value={bankCode}
                                        onChange={(e) => setBankCode(e.target.value)}
                                    />
                                </FormGrid.Item>
                                <FormGrid.Item span={2}>
                                    <LabeledInput
                                        label="SWIFT (opcional)"
                                        placeholder="Ej: BCHICLRM"
                                        value={bankSwift}
                                        onChange={(e) => setBankSwift(e.target.value)}
                                        maxLength={11}
                                    />
                                </FormGrid.Item>
                            </FormGrid>
                        </FormStack>
                    </div>
                ),
            },

            // ── 2. Cuentas corrientes ─────────────────────────────────────────
            {
                id: "accounts",
                title: "Cuentas Corrientes",
                isValid: checkingAccounts.every((a) => a.name.trim() && a.accountNumber.trim() && a.accountId),
                component: (
                    <div className="pt-2">
                        <FormStack>
                            <Section.Header title="Cuentas Corrientes" icon={Landmark} />
                            <SkipHint text="Opcional. Agregue las cuentas bancarias de este banco. Por cada cuenta puede habilitar chequera y tarjeta de débito." />
                            <FormStack>
                                {checkingAccounts.map((acc, i) => (
                                    <ItemCard key={i} index={i} onRemove={() => setCheckingAccounts((p) => p.filter((_, idx) => idx !== i))}>
                                        <FormGrid>
                                            <FormGrid.Item span={2}>
                                                <LabeledInput
                                                    label="Nombre de la cuenta"
                                                    required
                                                    placeholder="Ej: BCI Corriente"
                                                    value={acc.name}
                                                    onChange={(e) => updateAccount(i, { name: e.target.value })}
                                                />
                                            </FormGrid.Item>
                                            <FormGrid.Item span={2}>
                                                <LabeledInput
                                                    label="N° de cuenta"
                                                    required
                                                    placeholder="00123456"
                                                    value={acc.accountNumber}
                                                    onChange={(e) => updateAccount(i, { accountNumber: e.target.value })}
                                                />
                                            </FormGrid.Item>
                                        </FormGrid>
                                        <LabeledSelect
                                            label="Moneda"
                                            required
                                            value={acc.currency}
                                            onChange={(v) => updateAccount(i, { currency: v })}
                                            options={CURRENCY_OPTIONS}
                                        />
                                        <AccountSelector
                                            label="Cuenta Contable"
                                            value={acc.accountId}
                                            onChange={(v) => updateAccount(i, { accountId: v })}
                                            accountType="ASSET"
                                            codePrefix={CASH_POOL_CODE_PREFIX}
                                            required
                                        />
                                        <MultiSelectTagInput
                                            label="Habilitar formas de pago"
                                            options={TENDER_OPTIONS}
                                            value={acc.tenders}
                                            onChange={(v) => updateAccount(i, { tenders: v })}
                                        />
                                    </ItemCard>
                                ))}
                            </FormStack>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="w-full gap-2 border-dashed"
                                onClick={() => setCheckingAccounts((p) => [...p, emptyAccount()])}
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Agregar cuenta corriente
                            </Button>
                        </FormStack>
                    </div>
                ),
            },

            // ── 3. Tarjetas de crédito ────────────────────────────────────────
            {
                id: "cards",
                title: "Tarjetas de Crédito",
                isValid: creditCards.every((c) => c.name.trim() && c.cardNumber.trim() && c.accountId),
                component: (
                    <div className="pt-2">
                        <FormStack>
                            <Section.Header title="Tarjetas de Crédito Empresa" icon={CreditCard} />
                            <SkipHint text="Opcional. Agregue tarjetas de crédito corporativas asociadas a este banco. Las tarjetas de débito se configuran en las cuentas corrientes anteriores." />
                            <FormStack>
                                {creditCards.map((card, i) => (
                                    <ItemCard key={i} index={i} onRemove={() => setCreditCards((p) => p.filter((_, idx) => idx !== i))}>
                                        <FormGrid>
                                            <FormGrid.Item span={2}>
                                                <LabeledInput
                                                    label="Nombre de la tarjeta"
                                                    required
                                                    placeholder="Ej: Visa Empresas BCI"
                                                    value={card.name}
                                                    onChange={(e) => updateCard(i, { name: e.target.value })}
                                                />
                                            </FormGrid.Item>
                                            <FormGrid.Item span={2}>
                                                <LabeledSelect
                                                    label="Moneda"
                                                    value={card.currency}
                                                    onChange={(v) => updateCard(i, { currency: v })}
                                                    options={CURRENCY_OPTIONS}
                                                />
                                            </FormGrid.Item>
                                            <FormGrid.Item span={2}>
                                                <LabeledInput
                                                    label="Cupo Total"
                                                    placeholder="5000000"
                                                    type="number"
                                                    value={card.creditLimit}
                                                    onChange={(e) => updateCard(i, { creditLimit: e.target.value })}
                                                />
                                            </FormGrid.Item>
                                            <FormGrid.Item span={2}>
                                                <LabeledInput
                                                    label="N° de tarjeta"
                                                    required
                                                    placeholder="0000 0000 0000 0000"
                                                    value={card.cardNumber}
                                                    onChange={(e) => updateCard(i, { cardNumber: e.target.value })}
                                                />
                                            </FormGrid.Item>
                                        </FormGrid>
                                        <AccountSelector
                                            label="Cuenta de pasivo (tarjeta por pagar)"
                                            value={card.accountId}
                                            onChange={(v) => updateCard(i, { accountId: v })}
                                            accountType="LIABILITY"
                                            required
                                        />
                                    </ItemCard>
                                ))}
                            </FormStack>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="w-full gap-2 border-dashed"
                                onClick={() => setCreditCards((p) => [...p, emptyCard()])}
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Agregar tarjeta de crédito
                            </Button>
                        </FormStack>
                    </div>
                ),
            },

            // ── 4. Préstamos ──────────────────────────────────────────────────
            {
                id: "loans",
                title: "Préstamos",
                isValid: loans.length === 0 || loansValid,
                component: (
                    <div className="pt-2">
                        <FormStack>
                            <Section.Header title="Créditos Bancarios" icon={Banknote} />
                            <SkipHint text="Opcional. Registre préstamos vigentes con este banco. Se requieren cuentas de tesorería existentes para el desembolso y la cuenta pasivo." />
                            <FormStack>
                                {loans.map((loan, i) => (
                                    <ItemCard key={i} index={i} onRemove={() => setLoans((p) => p.filter((_, idx) => idx !== i))}>
                                        <FormGrid>
                                            <FormGrid.Item span={2}>
                                                <LabeledInput
                                                    label="N° de crédito"
                                                    placeholder="Opcional"
                                                    value={loan.loan_number}
                                                    onChange={(e) => updateLoan(i, { loan_number: e.target.value })}
                                                />
                                            </FormGrid.Item>
                                            <FormGrid.Item span={2}>
                                                <LabeledSelect
                                                    label="Moneda"
                                                    required
                                                    value={loan.currency}
                                                    onChange={(v) => updateLoan(i, { currency: v as "CLP" | "UF" })}
                                                    options={[
                                                        { value: "CLP", label: "Pesos (CLP)" },
                                                        { value: "UF", label: "UF" },
                                                    ]}
                                                />
                                            </FormGrid.Item>
                                        </FormGrid>
                                        <FormGrid>
                                            <FormGrid.Item span={2}>
                                                <LabeledInput
                                                    label="Capital"
                                                    required
                                                    placeholder="50000000"
                                                    type="number"
                                                    value={loan.principal}
                                                    onChange={(e) => updateLoan(i, { principal: e.target.value })}
                                                />
                                            </FormGrid.Item>
                                            <FormGrid.Item span={2}>
                                                <LabeledInput
                                                    label="Tasa de interés"
                                                    required
                                                    placeholder="0.35"
                                                    type="number"
                                                    value={loan.interest_rate}
                                                    onChange={(e) => updateLoan(i, { interest_rate: e.target.value })}
                                                />
                                            </FormGrid.Item>
                                        </FormGrid>
                                        <FormGrid>
                                            <FormGrid.Item span={2}>
                                                <LabeledSelect
                                                    label="Base de tasa"
                                                    value={loan.rate_basis}
                                                    onChange={(v) => updateLoan(i, { rate_basis: v as "MONTHLY" | "ANNUAL" })}
                                                    options={[
                                                        { value: "MONTHLY", label: "Mensual" },
                                                        { value: "ANNUAL", label: "Anual" },
                                                    ]}
                                                />
                                            </FormGrid.Item>
                                            <FormGrid.Item span={2}>
                                                <LabeledSelect
                                                    label="Amortización"
                                                    value={loan.amortization_system}
                                                    onChange={(v) => updateLoan(i, { amortization_system: v as "FRENCH" | "LINEAR" })}
                                                    options={[
                                                        { value: "FRENCH", label: "Francés" },
                                                        { value: "LINEAR", label: "Lineal" },
                                                    ]}
                                                />
                                            </FormGrid.Item>
                                            <FormGrid.Item span="full">
                                                <LabeledInput
                                                    label="Plazo (meses)"
                                                    required
                                                    placeholder="24"
                                                    type="number"
                                                    value={loan.term_months}
                                                    onChange={(e) => updateLoan(i, { term_months: e.target.value })}
                                                />
                                            </FormGrid.Item>
                                        </FormGrid>
                                        <FormGrid>
                                            <FormGrid.Item span={2}>
                                                <LabeledInput
                                                    label="Fecha de inicio"
                                                    required
                                                    type="date"
                                                    value={loan.start_date}
                                                    onChange={(e) => updateLoan(i, { start_date: e.target.value })}
                                                />
                                            </FormGrid.Item>
                                            <FormGrid.Item span={2}>
                                                <LabeledInput
                                                    label="1er vencimiento"
                                                    required
                                                    type="date"
                                                    value={loan.first_due_date}
                                                    onChange={(e) => updateLoan(i, { first_due_date: e.target.value })}
                                                />
                                            </FormGrid.Item>
                                        </FormGrid>
                                        <FormGrid>
                                            <FormGrid.Item span={2}>
                                                <LabeledSelect
                                                    label="Cuenta desembolso"
                                                    required
                                                    value={loan.disbursement_account}
                                                    onChange={(v) => updateLoan(i, { disbursement_account: v })}
                                                    options={disbursementOptions}
                                                />
                                            </FormGrid.Item>
                                            <FormGrid.Item span={2}>
                                                <AccountSelector
                                                    label="Cuenta contable de pasivo (2.x)"
                                                    required
                                                    value={loan.liability_account}
                                                    onChange={(v) => updateLoan(i, { liability_account: v ?? '' })}
                                                    accountType="LIABILITY"
                                                />
                                            </FormGrid.Item>
                                        </FormGrid>
                                    </ItemCard>
                                ))}
                            </FormStack>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="w-full gap-2 border-dashed"
                                onClick={() => setLoans((p) => [...p, emptyLoan()])}
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Agregar préstamo
                            </Button>
                        </FormStack>
                    </div>
                ),
            },

            // ── 5. Resumen ────────────────────────────────────────────────────
            {
                id: "summary",
                title: "Resumen",
                isValid: !isCreating,
                component: (
                    <div className="pt-2">
                        <FormStack>
                            <p className="text-sm text-center text-muted-foreground">
                                Revise lo que se creará al confirmar.
                            </p>
                            <Section>
                            <Section.Row leading={<Landmark className="h-4 w-4 text-muted-foreground" aria-hidden />} title={bankName} meta="Banco" />
                            {checkingAccounts.filter((a) => a.name).map((a, i) => {
                                const matchedAccount = a.accountId
                                    ? allAccountingAccounts.find((acc) => acc.id.toString() === a.accountId)
                                    : null
                                const accountingLabel = matchedAccount
                                    ? `${matchedAccount.code} - ${matchedAccount.name}`
                                    : null
                                return (
                                    <Section.Row key={i} leading={<Landmark className="h-4 w-4 text-muted-foreground" aria-hidden />} title={a.name} meta="Cuenta corriente" description={accountingLabel || (a.tenders.length > 0 ? a.tenders.map((t) => TENDER_OPTIONS.find((o) => o.value === t)?.label ?? t).join(", ") : undefined)} />
                                )
                            })}
                            {creditCards.filter((c) => c.name).map((c, i) => (
                                <Section.Row key={i} leading={<CreditCard className="h-4 w-4 text-muted-foreground" aria-hidden />} title={c.name} meta="Tarjeta crédito" description={c.creditLimit ? `Cupo: ${formatMoney(c.creditLimit)}` : undefined} />
                            ))}
                            {loans.filter((l) => l.principal).map((l, i) => (
                                <Section.Row key={i} leading={<Banknote className="h-4 w-4 text-muted-foreground" aria-hidden />} title={l.loan_number || `Crédito ${i + 1}`} meta="Préstamo" description={`${l.currency} ${l.principal} · ${l.term_months} meses`} />
                            ))}
                            {checkingAccounts.length === 0 && creditCards.length === 0 && loans.length === 0 && (
                                <Section.Note tone="success">
                                    Solo se creará el banco. Puede agregar sus cuentas en Tesorería → Cuentas.
                                </Section.Note>
                            )}
                        </Section>
                        </FormStack>
                    </div>
                ),
            },
        ],
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [bankName, bankCode, bankSwift, checkingAccounts, creditCards, loans, isCreating, disbursementOptions, loansValid, allAccountingAccounts],
    )

    return (
        <GenericWizard
            open={open}
            onOpenChange={onOpenChange}
            icon={Landmark}
            title="Nuevo Banco"
            steps={steps}
            onComplete={handleComplete}
            isCompleting={isCreating}
            completeButtonLabel="Crear todo"
            size="lg"
        />
    )
}

