"use client"

import type React from "react";
import { useEffect, useMemo, useState } from "react"
import {
    Landmark, CreditCard, Plus, Info,
} from "lucide-react"
import { DataCell } from "@/components/shared"
import { FormGrid, FormStack, GenericWizard, LabeledInput, LabeledSelect, MultiSelectTagInput, Section } from "@/components/shared"
import { formatMoney } from "@/lib/money"
import type { WizardStep } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { AccountSelector } from "@/components/selectors/AccountSelector"
import { useBankOnboarding } from "../hooks/useBankOnboarding"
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

function emptyAccount(): NewCheckingAccount {
    return { name: "", accountNumber: "", tenders: [], currency: "CLP", accountId: null, accountLabel: "" }
}

function emptyCard(): NewCreditCard {
    return { name: "", cardNumber: "", currency: "CLP", creditLimit: "", accountId: null }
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
    const { onboardBank, isOnboarding } = useBankOnboarding()
    const { accounts: allAccountingAccounts } = useAccountSearch()

    // Bank
    const [bankName, setBankName] = useState("")
    const [bankCode, setBankCode] = useState("")
    const [bankSwift, setBankSwift] = useState("")

    // Checking accounts
    const [checkingAccounts, setCheckingAccounts] = useState<NewCheckingAccount[]>([])

    // Credit cards
    const [creditCards, setCreditCards] = useState<NewCreditCard[]>([])

    useEffect(() => {
        if (!open) return
        const id = requestAnimationFrame(() => {
            setBankName("")
            setBankCode("")
            setBankSwift("")
            setCheckingAccounts([])
            setCreditCards([])
        })
        return () => cancelAnimationFrame(id)
    }, [open])

    // ── Mutators ──────────────────────────────────────────────────────────────

    const updateAccount = (i: number, patch: Partial<NewCheckingAccount>) =>
        setCheckingAccounts((prev) => prev.map((a, idx) => (idx === i ? { ...a, ...patch } : a)))

    const updateCard = (i: number, patch: Partial<NewCreditCard>) =>
        setCreditCards((prev) => prev.map((c, idx) => (idx === i ? { ...c, ...patch } : c)))

    // ── Submit ────────────────────────────────────────────────────────────────

    // Nothing is saved until here: the bank, its accounts and its cards go in one request.
    const handleComplete = async () => {
        try {
            await onboardBank({
                name: bankName.trim(),
                code: bankCode.trim() || undefined,
                swift_code: bankSwift.trim() || undefined,
                accounts: checkingAccounts.map((acc) => ({
                    name: acc.name.trim(),
                    account_number: acc.accountNumber.trim(),
                    currency: acc.currency,
                    account: Number(acc.accountId),
                    tenders: acc.tenders,
                })),
                cards: creditCards.map((card) => ({
                    name: card.name.trim(),
                    card_number: card.cardNumber.trim(),
                    currency: card.currency,
                    account: Number(card.accountId),
                    credit_limit: card.creditLimit ? Number(card.creditLimit) : null,
                })),
            })
            onSuccess?.()
            onOpenChange(false)
        } catch {
            // Error toast handled by useBankOnboarding
        }
    }

    // ── Steps ─────────────────────────────────────────────────────────────────

    const steps: WizardStep[] = useMemo(
        () => [
            // ── 1. Datos del banco ────────────────────────────────────────────
            {
                id: "bank-data",
                title: "Datos del Banco",
                isValid: !!bankName.trim(),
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

            // ── 4. Resumen ────────────────────────────────────────────────────
            {
                id: "summary",
                title: "Resumen",
                isValid: !isOnboarding,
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
                            {checkingAccounts.length === 0 && creditCards.length === 0 && (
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
        [bankName, bankCode, bankSwift, checkingAccounts, creditCards, isOnboarding, allAccountingAccounts],
    )

    return (
        <GenericWizard
            open={open}
            onOpenChange={onOpenChange}
            icon={Landmark}
            title="Nuevo Banco"
            steps={steps}
            onComplete={handleComplete}
            isCompleting={isOnboarding}
            completeButtonLabel="Crear todo"
            size="lg"
        />
    )
}

