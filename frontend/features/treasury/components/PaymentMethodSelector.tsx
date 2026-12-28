"use client"

import { Banknote, CreditCard, Building2, ClipboardList, Wallet, Trash2, Pencil, Layers, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { useAllowedPaymentMethods, type PaymentMethod } from "@/hooks/useAllowedPaymentMethods"
import { useBanks } from '../hooks/useMasterData'
import { useState, useMemo, useEffect, useCallback, useEffectEvent } from "react"
import { Button } from "@/components/ui/button"
import { BaseModal, Numpad, ChoiceCard, ChoiceGroup, SelectionCheck, cardAnatomy, selectableCardClass, fadeInClass } from '@/components/shared'

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { FormStack, LabeledInput, LabeledSelect, MoneyDisplay, Section } from "@/components/shared"
import { formatMoney } from "@/lib/money"

export interface PaymentAllocation {
    method: string
    amount: number
    paymentMethodId: number | null
    treasuryAccountId: string | null
    isTerminalIntegration?: boolean
    isPending?: boolean
    checkNumber?: string
    checkBankId?: number | null
    checkDueDate?: string
    installments?: number
}

export interface PaymentData {
    method: 'CASH' | 'CARD' | 'CARD_TERMINAL' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'TRANSFER' | 'CHECK' | 'CREDIT_BALANCE' | null
    amount: number
    treasuryAccountId: string | null
    paymentMethodId: number | null
    isPending?: boolean
    checkNumber?: string
    isTerminalIntegration?: boolean
    checkBankId?: number | null
    checkDueDate?: string
    installments?: number
    payments?: PaymentAllocation[]
    /** Efectivo entregado por el cliente cuando supera el monto aplicado (pago único en efectivo). El vuelto es `tendered - amount`; `amount` nunca lo supera. */
    tendered?: number
}

interface PaymentMethodCardSelectorProps {
    operation: 'sales' | 'purchases'
    terminalId?: number
    total: number
    paymentData: PaymentData
    onPaymentDataChange: (data: PaymentData) => void
    labels?: {
        totalLabel?: string
        amountLabel?: string
        differencePositiveLabel?: string
        differenceNegativeLabel?: string
        amountModalTitle?: string
    }
    customerCreditBalance?: number
    allowCreditBalanceAccumulation?: boolean
    /** Métodos que quien lo monta no puede registrar completos. Pasar una constante estable. */
    excludedMethods?: readonly string[]
    methodTitle?: React.ReactNode
}

const METHOD_META: Record<string, { label: string; description: string; icon: React.ComponentType<{ className?: string }>; color: string }> = {
    CASH: { label: 'Efectivo', description: 'Pago en efectivo', icon: Banknote, color: 'text-success-text' },
    CARD: { label: 'Tarjeta', description: 'Débito / Crédito', icon: CreditCard, color: 'text-primary' },
    CREDIT_CARD: { label: 'T. Crédito', description: 'Tarjeta de crédito', icon: CreditCard, color: 'text-primary' },
    DEBIT_CARD: { label: 'T. Débito', description: 'Tarjeta de débito', icon: CreditCard, color: 'text-primary' },
    CARD_TERMINAL: { label: 'Tarjeta', description: 'Con terminal de cobro', icon: CreditCard, color: 'text-primary' },
    TRANSFER: { label: 'Transferencia', description: 'Transferencia bancaria', icon: Building2, color: 'text-primary' },
    CHECK: { label: 'Cheque', description: 'Cheque bancario', icon: ClipboardList, color: 'text-warning-text' },
    CREDIT_BALANCE: { label: 'Saldo a Favor', description: 'Crédito disponible', icon: Wallet, color: 'text-primary' },
}

export function PaymentMethodSelector({
    operation,
    terminalId,
    total,
    paymentData,
    onPaymentDataChange,
    labels = {},
    customerCreditBalance = 0,
    allowCreditBalanceAccumulation = false,
    excludedMethods,
    methodTitle
}: PaymentMethodCardSelectorProps) {
    const {
        amountModalTitle = 'Monto',
        totalLabel = 'Total',
        amountLabel = 'Monto recibido',
        differencePositiveLabel = 'Vuelto',
    } = labels

    const { methods: allowedMethods, loading: loadingMethods } = useAllowedPaymentMethods({
        terminalId,
        operation,
        enabled: true
    })

    const { banks } = useBanks()

    const isMultiPayment = Array.isArray(paymentData.payments)
    const paymentsList = paymentData.payments ?? []
    const totalPaid = paymentsList.reduce((sum, p) => sum + (p.amount || 0), 0)
    const remaining = Math.max(0, total - totalPaid)
    const isFullyPaid = remaining <= 0
    const changeDue = !isMultiPayment && operation === 'sales' && paymentData.method === 'CASH' && (paymentData.tendered ?? 0) > paymentData.amount
        ? (paymentData.tendered ?? 0) - paymentData.amount
        : 0

    const isMethodAllowed = useCallback((methodId: string) => {
        if (loadingMethods) return true
        if (!allowedMethods.length) return false
        switch (methodId) {
            case 'CASH': return allowedMethods.some(m => m.method_type === 'CASH')
            case 'CARD': return allowedMethods.some(m => m.method_type === 'CARD')
            case 'CREDIT_CARD': return allowedMethods.some(m => m.method_type === 'CREDIT_CARD')
            case 'DEBIT_CARD': return allowedMethods.some(m => m.method_type === 'DEBIT_CARD')
            case 'CARD_TERMINAL': return allowedMethods.some(m => m.method_type === 'CARD_TERMINAL' && m.is_terminal_integration)
            case 'TRANSFER': return allowedMethods.some(m => m.method_type === 'TRANSFER')
            case 'CHECK': return allowedMethods.some(m => m.method_type === 'CHECK')
            case 'CREDIT_BALANCE': return operation === 'sales' ? customerCreditBalance > 0 : allowCreditBalanceAccumulation
            default: return false
        }
    }, [loadingMethods, allowedMethods, operation, customerCreditBalance, allowCreditBalanceAccumulation])

    const [pendingMethod, setPendingMethod] = useState<string | null>(null)
    const [pendingPaymentMethodId, setPendingPaymentMethodId] = useState<number | null>(null)
    const [pendingTreasuryAccountId, setPendingTreasuryAccountId] = useState<string | null>(null)
    const [isAmountModalOpen, setIsAmountModalOpen] = useState(false)
    const [tempAmount, setTempAmount] = useState("")
    const [editingIndex, setEditingIndex] = useState<number | null>(null)
    const [showFieldsForIndex, setShowFieldsForIndex] = useState<number | null>(null)

    const draftTendered = parseFloat(tempAmount) || 0
    const givesChange = !isMultiPayment && operation === 'sales' && paymentData.method === 'CASH' && editingIndex === null
    const draftChange = Math.max(0, draftTendered - total)

    const handlePaymentMethodSelect = (methodId: string) => {
        const isTerminalIntegration = methodId === 'CARD_TERMINAL'
        setPendingMethod(methodId)

        const matching = filterMethodsByType(allowedMethods, methodId)
        const firstWithAccount = matching.find(m => m.treasury_account != null)
        setPendingTreasuryAccountId(firstWithAccount?.treasury_account?.toString() ?? null)
        setPendingPaymentMethodId(firstWithAccount?.id ?? null)

        if (methodId === 'CREDIT_BALANCE') {
            const amount = Math.min(total, customerCreditBalance)
            commitPayment({ method: methodId, amount, paymentMethodId: null, treasuryAccountId: null, isTerminalIntegration })
            return
        }

        setTempAmount("0")
        setIsAmountModalOpen(true)
    }

    const commitPayment = (alloc: PaymentAllocation) => {
        const updated = [...paymentsList, alloc]
        const totalAmount = updated.reduce((s, p) => s + (p.amount || 0), 0)

        onPaymentDataChange({
            ...paymentData,
            payments: updated,
            method: alloc.method as PaymentData['method'],
            amount: totalAmount,
            paymentMethodId: alloc.paymentMethodId,
            treasuryAccountId: alloc.treasuryAccountId,
            isTerminalIntegration: alloc.isTerminalIntegration ?? false,
            checkNumber: alloc.checkNumber,
            checkBankId: alloc.checkBankId,
            checkDueDate: alloc.checkDueDate,
            installments: alloc.installments,
        })

        setPendingMethod(null)
        setPendingPaymentMethodId(null)
        setPendingTreasuryAccountId(null)
    }

    const updatePaymentAtIndex = (index: number, updates: Partial<PaymentAllocation>) => {
        const updated = paymentsList.map((p, i) => i === index ? { ...p, ...updates } : p)
        const totalAmount = updated.reduce((s, p) => s + (p.amount || 0), 0)
        onPaymentDataChange({
            ...paymentData,
            payments: updated,
            amount: totalAmount,
        })
    }

    const handleAmountConfirm = () => {
        const parsed = parseFloat(tempAmount)
        let finalAmount = parsed || 0

        if (operation === 'purchases' && finalAmount > total) {
            finalAmount = total
        }
        if (operation === 'sales' && pendingMethod === 'CREDIT_BALANCE' && finalAmount > customerCreditBalance) {
            finalAmount = customerCreditBalance
        }
        if (finalAmount > remaining) {
            finalAmount = remaining
        }

        setIsAmountModalOpen(false)

        if (editingIndex !== null) {
            if (finalAmount <= 0) {
                removePayment(editingIndex)
            } else {
                updatePaymentAtIndex(editingIndex, { amount: finalAmount })
            }
            setEditingIndex(null)
        } else if (isMultiPayment) {
            // Un monto 0 no es un pago: el saldo queda como crédito asignado.
            if (finalAmount <= 0) {
                setPendingMethod(null)
                setPendingPaymentMethodId(null)
                setPendingTreasuryAccountId(null)
                return
            }
            commitPayment({
                method: pendingMethod || 'CASH',
                amount: finalAmount,
                paymentMethodId: pendingPaymentMethodId,
                treasuryAccountId: pendingTreasuryAccountId,
                isTerminalIntegration: pendingMethod === 'CARD_TERMINAL',
            })
        } else {
            const cashTendered = operation === 'sales' && paymentData.method === 'CASH' && parsed > finalAmount ? parsed : undefined
            onPaymentDataChange({
                ...paymentData,
                amount: finalAmount,
                tendered: cashTendered,
            })
        }
    }

    const removePayment = (index: number) => {
        const updated = paymentsList.filter((_, i) => i !== index)
        const totalAmount = updated.reduce((s, p) => s + (p.amount || 0), 0)
        onPaymentDataChange({
            ...paymentData,
            payments: updated,
            amount: totalAmount,
            method: updated.length > 0 ? updated[updated.length - 1].method as PaymentData['method'] : null,
            paymentMethodId: updated.length > 0 ? updated[updated.length - 1].paymentMethodId : null,
            treasuryAccountId: updated.length > 0 ? updated[updated.length - 1].treasuryAccountId : null,
        })
    }

    const handleEditAmount = (index: number) => {
        setEditingIndex(index)
        setPendingMethod(paymentsList[index].method)
        setTempAmount(paymentsList[index].amount.toString())
        setIsAmountModalOpen(true)
    }

    const exitMultiMode = () => {
        onPaymentDataChange({
            ...paymentData,
            payments: undefined,
            method: null,
            amount: 0,
        })
    }

    const enterMultiMode = () => {
        onPaymentDataChange({
            ...paymentData,
            payments: [],
            method: null,
            amount: 0,
        })
    }

    function filterMethodsByType(methods: PaymentMethod[], methodId: string | null): PaymentMethod[] {
        if (!methodId) return []
        return methods.filter(m => {
            if (methodId === 'CASH') return m.method_type === 'CASH'
            if (methodId === 'CARD') return m.method_type === 'CARD'
            if (methodId === 'CREDIT_CARD') return m.method_type === 'CREDIT_CARD'
            if (methodId === 'DEBIT_CARD') return m.method_type === 'DEBIT_CARD'
            if (methodId === 'CARD_TERMINAL') return m.method_type === 'CARD_TERMINAL'
            if (methodId === 'TRANSFER') return m.method_type === 'TRANSFER'
            if (methodId === 'CHECK') return m.method_type === 'CHECK'
            if (methodId === 'CREDIT_BALANCE') return false
            return false
        })
    }

    const methodsForType = useMemo(() => {
        const method = isMultiPayment ? pendingMethod : paymentData.method
        return filterMethodsByType(allowedMethods, method)
    }, [allowedMethods, paymentData.method, pendingMethod, isMultiPayment])

    const syncAccountWithMethods = useEffectEvent(() => {
        if (!isMultiPayment && methodsForType.length >= 1) {
            const currentAccountId = paymentData.treasuryAccountId?.toString();
            const isValid = methodsForType.some(m => m.treasury_account?.toString() === currentAccountId);
            if (!isValid) {
                const first = methodsForType[0]
                requestAnimationFrame(() => {
                    onPaymentDataChange({
                        ...paymentData,
                        treasuryAccountId: first.treasury_account?.toString() ?? null,
                        paymentMethodId: first.id
                    });
                })
            }
        } else if (!isMultiPayment && methodsForType.length === 0 && (paymentData.treasuryAccountId || paymentData.paymentMethodId)) {
            requestAnimationFrame(() => {
                onPaymentDataChange({ ...paymentData, treasuryAccountId: null, paymentMethodId: null });
            })
        }
    })

    useEffect(() => {
        syncAccountWithMethods()
    }, [methodsForType, paymentData.method, isMultiPayment])

    const availableMethods = useMemo(() => {
        return Object.entries(METHOD_META).map(([id, meta]) => ({
            id,
            ...meta,
            isAllowed: isMethodAllowed(id)
        })).filter(m => m.isAllowed && !excludedMethods?.includes(m.id))
    }, [isMethodAllowed, excludedMethods])

    const hasAdditionalFieldsForMethod = (method: string | null): boolean => {
        if (!method) return false
        if (method === 'CHECK') return true
        if (method === 'CREDIT_CARD') return true
        if (['CASH', 'CARD', 'CARD_TERMINAL', 'TRANSFER', 'DEBIT_CARD'].includes(method)) {
            return methodsForType.filter(m => m.treasury_account != null).length > 1
        }
        return false
    }

    const renderAdditionalFields = (method: string, alloc?: PaymentAllocation, onChange?: (updates: Partial<PaymentAllocation>) => void) => {
        const currentAlloc: Partial<PaymentAllocation> = alloc || {}
        const update = onChange || ((updates: Partial<PaymentAllocation>) => {
            if (isMultiPayment && pendingMethod === method) {
                if (updates.paymentMethodId !== undefined) setPendingPaymentMethodId(updates.paymentMethodId)
                if (updates.treasuryAccountId !== undefined) setPendingTreasuryAccountId(updates.treasuryAccountId)
            } else if (!isMultiPayment) {
                onPaymentDataChange({ ...paymentData, ...updates } as PaymentData)
            }
        })

        return (
            <div className={fadeInClass({ from: "top" })}>
                <FormStack>
                    <Section.Header title="Datos Adicionales" />

                    {method === 'CHECK' && (
                        <>
                            <LabeledInput
                                label="N° de Cheque"
                                placeholder="Ej: 000123"
                                value={currentAlloc.checkNumber || ""}
                                onChange={(e) => update({ checkNumber: e.target.value })}
                                required
                            />
                            <LabeledSelect
                                label="Banco Emisor"
                                value={currentAlloc.checkBankId?.toString() || ""}
                                onChange={(val) => update({ checkBankId: val ? parseInt(val) : null })}
                                options={banks.filter(b => b.is_active).map(b => ({ value: b.id.toString(), label: b.name }))}
                                required
                            />
                            <LabeledInput
                                label="Fecha Vencimiento"
                                type="date"
                                value={currentAlloc.checkDueDate || ""}
                                onChange={(e) => update({ checkDueDate: e.target.value })}
                            />
                        </>
                    )}

                    {operation === 'purchases' && method === 'CREDIT_CARD' && (
                        <LabeledInput
                            label="N° de Cuotas"
                            type="number"
                            min={1}
                            max={36}
                            value={(currentAlloc.installments || 1).toString()}
                            onChange={(e) => {
                                const val = parseInt(e.target.value) || 1
                                update({ installments: Math.max(1, Math.min(36, val)) })
                            }}
                            placeholder="1"
                        />
                    )}

                    {method === 'DEBIT_CARD' && (
                        <p className="text-xs text-muted-foreground">Débito directo desde la cuenta vinculada.</p>
                    )}

                    {methodsForType.filter(m => m.treasury_account != null).length > 1 && (
                        <LabeledSelect
                            label={method === 'TRANSFER' ? 'Banco / Cuenta' : method === 'CREDIT_CARD' ? 'Tarjeta de Crédito' : method === 'DEBIT_CARD' ? 'Tarjeta Débito' : 'Cuenta'}
                            value={currentAlloc.treasuryAccountId || ""}
                            onChange={(val) => {
                                const selectedMethod = methodsForType.find(m => String(m.treasury_account) === val)
                                update({
                                    treasuryAccountId: val,
                                    paymentMethodId: selectedMethod?.id ?? null
                                })
                            }}
                            options={methodsForType.filter(m => m.treasury_account != null).map((m) => ({
                                value: String(m.treasury_account),
                                label: `${m.name} (${m.treasury_account_name})`
                            }))}
                        />
                    )}
                </FormStack>
            </div>
        )
    }

    /** A card that is "already chosen" and holds its own controls (allocations, assigned credit): selected surface, not pressable. */
    const chosenCardClass = cn(selectableCardClass({ selected: true, interactive: false }), "self-start ribbon-cmyk")

    const renderAssignedCredit = (amount: number) => (
        <div className={cn(chosenCardClass, "w-full")}>
            <div className="relative flex h-14 items-center justify-center bg-muted">
                <Wallet className="size-6 text-muted-foreground/70" aria-hidden />
                <SelectionCheck />
            </div>
            <div className={cn(cardAnatomy.body, "pt-2")}>
                <span className={cn(cardAnatomy.title, "text-sm")}>Crédito Asignado</span>
                <span className="flex flex-col items-end">
                    <span className={cardAnatomy.caption}>Monto</span>
                    <span className={cardAnatomy.amount}><MoneyDisplay amount={amount} showColor={false} /></span>
                </span>
            </div>
        </div>
    )

    /** Compact one-line card for the "Múltiple" mode switch (not an option of the radiogroup). */
    const modeCardClass = "col-span-full h-auto w-full justify-start gap-3 rounded-md border border-dashed border-primary/40 bg-primary/[0.03] p-4 text-left hover:border-primary/60 hover:bg-primary/[0.06]"


    const renderMethodGrid = () => {
        if (!isMultiPayment) {
            // ── Single mode: original grid + "Múltiple" card ──
            const allMethods = availableMethods.map(m => ({ ...m, isMultiple: false }))

            if (!loadingMethods && availableMethods.length === 0) {
                return (
                    <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                        No hay métodos de pago habilitados para egresos.
                        <br />
                        <span className="text-xs">Configurá los métodos en Tesorería → Métodos de pago.</span>
                    </div>
                )
            }

            allMethods.unshift({
                id: '__MULTIPLE__',
                label: 'Múltiple',
                description: 'Varios métodos',
                icon: Layers,
                color: 'text-primary',
                isAllowed: true,
                isMultiple: true,
            })

            const [multiMode, ...methods] = allMethods

            return (
                <>
                    <ChoiceGroup label="Método de pago" columns="grid-cols-2 xl:grid-cols-3" activation="focus">
                        <Button type="button" variant="ghost" onClick={enterMultiMode} className={modeCardClass}>
                            <multiMode.icon className="size-6 shrink-0 text-primary" />
                            <span className="flex flex-col items-start">
                                <span className="text-sm font-semibold">{multiMode.label}</span>
                                <span className="text-2xs font-normal text-muted-foreground">{multiMode.description}</span>
                            </span>
                        </Button>

                        {methods.map((m) => {
                            const isSelected = paymentData.method === m.id
                            const showAmount = isSelected

                            return (
                                <ChoiceCard
                                    key={m.id}
                                    size="compact"
                                    selected={isSelected}
                                    disabled={!m.isAllowed}
                                    icon={m.icon}
                                    iconClassName={m.color}
                                    title={m.label}
                                    description={m.isAllowed ? m.description : "No disponible"}
                                    onSelect={() => {
                                        const isReClick = paymentData.method === m.id
                                        onPaymentDataChange({
                                            ...paymentData,
                                            method: m.id as PaymentData['method'],
                                            isTerminalIntegration: m.id === 'CARD_TERMINAL',
                                            tendered: m.id === 'CASH' ? paymentData.tendered : undefined,
                                        })
                                        if (!isReClick || (m.id !== 'TRANSFER' && m.id !== 'CREDIT_BALANCE')) {
                                            setTempAmount((total || 0).toString())
                                            setIsAmountModalOpen(true)
                                        }
                                    }}
                                    footer={showAmount && (
                                        <span className="flex items-end justify-between gap-2">
                                            <span className="flex flex-col">
                                                <span className="text-3xs text-muted-foreground">Monto</span>
                                                <span className="text-sm font-semibold tabular-nums"><MoneyDisplay amount={paymentData.amount} showColor={false} /></span>
                                            </span>
                                            {m.id === 'CASH' && changeDue > 0 && (
                                                <span className="flex flex-col items-end">
                                                    <span className="text-3xs text-muted-foreground">{differencePositiveLabel}</span>
                                                    <span className="text-sm font-semibold tabular-nums"><MoneyDisplay amount={changeDue} showColor={false} /></span>
                                                </span>
                                            )}
                                            {m.id === 'CREDIT_BALANCE' && (
                                                <span className="flex flex-col items-end">
                                                    <span className="text-3xs text-muted-foreground">Disponible</span>
                                                    <span className="text-sm font-semibold tabular-nums"><MoneyDisplay amount={customerCreditBalance} showColor={false} /></span>
                                                </span>
                                            )}
                                        </span>
                                    )}
                                />
                            )
                        })}
                    </ChoiceGroup>

                    {/* Crédito Asignado — delta no cubierto en single mode — solo ventas */}
                    {operation !== 'purchases' && paymentData.method !== null && paymentData.amount < total && renderAssignedCredit(total - paymentData.amount)}
                </>
            )
        }

        // ── Multi mode: unified grid + exit card ──
        return (
            <div className="space-y-4">
                {/* Unified grid: exit card + methods */}
                <div className="grid gap-3 items-start grid-cols-2 xl:grid-cols-3">
                    {/* Card "Múltiple" para salir */}
                    <div
                        className="col-span-full self-start p-4 flex flex-row items-center justify-between gap-3 border border-primary bg-primary text-primary-foreground rounded-md"
                    >
                        <div className="flex items-center gap-3 min-w-0">
                            <Layers className="size-6 shrink-0 text-primary-foreground" />
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    <div className="text-sm font-semibold leading-tight">Múltiple</div>
                                    <span className="text-3xs font-bold uppercase bg-primary-foreground text-primary px-1.5 py-0.5 rounded-sm leading-none">Activo</span>
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="flex flex-wrap gap-1.5">
                                {paymentsList.map((p, i) => (
                                    <span
                                        key={i}
                                        className="text-3xs font-semibold bg-primary-foreground/20 text-primary-foreground px-2 py-0.5 rounded-sm whitespace-nowrap"
                                    >
                                        {METHOD_META[p.method]?.label || p.method}: {formatMoney(p.amount)}
                                    </span>
                                ))}
                                {operation !== 'purchases' && !isFullyPaid && remaining > 0 && (
                                    <span className="text-3xs font-semibold bg-primary-foreground/15 text-primary-foreground px-2 py-0.5 rounded-sm whitespace-nowrap">
                                        Crédito: {formatMoney(remaining)}
                                    </span>
                                )}
                            </div>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                onClick={exitMultiMode}
                                className="size-control-xs rounded-md text-primary-foreground hover:bg-primary-foreground/20"
                            >
                                <X className="size-4" />
                            </Button>
                        </div>
                    </div>

                    {availableMethods.map((m) => {
                        const allocIndex = paymentsList.findIndex(p => p.method === m.id)
                        const isAllocated = allocIndex >= 0
                        const Icon = m.icon

                        if (isAllocated) {
                            const alloc = paymentsList[allocIndex]
                            return (
                                <div key={m.id} className={chosenCardClass}>
                                    <div className="relative flex h-14 items-center justify-center bg-muted">
                                        <Icon className={cn("size-6", m.color)} aria-hidden />
                                        <SelectionCheck />
                                    </div>
                                    <div className="flex flex-col gap-2 px-3 pb-3 pt-2">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <div className="text-sm font-semibold leading-tight">{m.label}</div>
                                                <div className="text-lg font-semibold leading-tight tabular-nums">
                                                    <MoneyDisplay amount={alloc.amount} showColor={false} />
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-0.5 shrink-0">
                                                <Tooltip>
                                                    <TooltipTrigger asChild>
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            onClick={() => handleEditAmount(allocIndex)}
                                                            className="size-control-xs rounded-sm p-0 text-muted-foreground hover:bg-muted hover:text-foreground"
                                                            aria-label="Editar monto"
                                                        >
                                                            <Pencil className="size-4" />
                                                        </Button>
                                                    </TooltipTrigger>
                                                    <TooltipContent side="top">Editar monto</TooltipContent>
                                                </Tooltip>
                                                {hasAdditionalFieldsForMethod(m.id) && (
                                                    <Tooltip>
                                                        <TooltipTrigger asChild>
                                                            <Button
                                                                variant="ghost"
                                                                type="button"
                                                                onClick={() => setShowFieldsForIndex(showFieldsForIndex === allocIndex ? null : allocIndex)}
                                                                className="size-control-xs rounded-sm p-0 text-muted-foreground hover:bg-muted hover:text-foreground"
                                                                aria-label="Campos adicionales"
                                                            >
                                                                <Layers className="size-4" />
                                                            </Button>
                                                        </TooltipTrigger>
                                                        <TooltipContent side="top">Campos adicionales</TooltipContent>
                                                    </Tooltip>
                                                )}
                                                <Tooltip>
                                                    <TooltipTrigger asChild>
                                                        <Button
                                                            variant="ghost"
                                                            type="button"
                                                            onClick={() => removePayment(allocIndex)}
                                                            className="size-control-xs rounded-sm p-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                                            aria-label="Eliminar pago"
                                                        >
                                                            <Trash2 className="size-4" />
                                                        </Button>
                                                    </TooltipTrigger>
                                                    <TooltipContent side="top">Eliminar pago</TooltipContent>
                                                </Tooltip>
                                            </div>
                                        </div>
                                        {showFieldsForIndex === allocIndex && hasAdditionalFieldsForMethod(m.id) && (
                                            <div className="w-full">
                                                {renderAdditionalFields(m.id, alloc, (updates) => updatePaymentAtIndex(allocIndex, updates))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )
                        }

                        return (
                            <ChoiceCard
                                key={m.id}
                                size="compact"
                                selected={false}
                                disabled={!m.isAllowed}
                                icon={Icon}
                                iconClassName={m.color}
                                title={m.label}
                                description={m.isAllowed ? m.description : "No disponible"}
                                onSelect={() => handlePaymentMethodSelect(m.id)}
                                className="self-start"
                            />
                        )
                    })}
                </div>

                {isFullyPaid && (
                    <div className="text-center py-2">
                        <span className="text-xs font-semibold text-success-text uppercase tracking-wider">Total cubierto</span>
                    </div>
                )}

                {operation !== 'purchases' && !isFullyPaid && remaining > 0 && renderAssignedCredit(remaining)}
            </div>
        )
    }

    // ── Unified render ──
    return (
        <div className="space-y-4">
            {methodTitle}

            {renderMethodGrid()}

            {changeDue > 0 && (
                <div className="rounded-md border border-border bg-muted/40 p-4" role="status" aria-live="polite">
                    <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm">
                        <dt className="text-muted-foreground">{totalLabel}</dt>
                        <dd className="text-right tabular-nums"><MoneyDisplay amount={total} showColor={false} /></dd>
                        <dt className="text-muted-foreground">{amountLabel}</dt>
                        <dd className="text-right tabular-nums"><MoneyDisplay amount={paymentData.tendered ?? 0} showColor={false} /></dd>
                        <dt className="pt-2 text-base font-semibold text-foreground">{differencePositiveLabel}</dt>
                        <dd className="pt-2 text-right text-2xl font-bold tabular-nums text-foreground"><MoneyDisplay amount={changeDue} showColor={false} /></dd>
                    </dl>
                </div>
            )}

            {/* Single mode: additional fields shown below grid */}
            {!isMultiPayment && paymentData.method && hasAdditionalFieldsForMethod(paymentData.method) && (
                renderAdditionalFields(paymentData.method, {
                    method: paymentData.method ?? '',
                    amount: paymentData.amount,
                    paymentMethodId: paymentData.paymentMethodId,
                    treasuryAccountId: paymentData.treasuryAccountId,
                    checkNumber: paymentData.checkNumber,
                    checkBankId: paymentData.checkBankId,
                    checkDueDate: paymentData.checkDueDate,
                    installments: paymentData.installments,
                    isTerminalIntegration: paymentData.isTerminalIntegration,
                    isPending: paymentData.isPending,
                })
            )}

            {/* Numpad Modal */}
            <BaseModal
                open={isAmountModalOpen}
                onOpenChange={setIsAmountModalOpen}
                title={amountModalTitle || "Monto"}
                icon={Wallet}
                className="sm:max-w-md"
                footer={
                    <Button
                        className="w-full h-control-touch lg:h-14 bg-primary hover:bg-primary font-black uppercase tracking-widest text-sm lg:text-base active:scale-95 transition-transform"
                        onClick={handleAmountConfirm}
                    >
                        CONFIRMAR
                    </Button>
                }
            >
                <div className="flex flex-col items-center gap-4 overflow-y-auto">
                    {/* Siempre presente en efectivo: si apareciera al pasar el total, el teclado se movería bajo el dedo. */}
                    {givesChange && (
                        <div className="flex w-full items-baseline justify-between rounded-md border border-border bg-muted/40 px-4 py-2" role="status" aria-live="polite">
                            <span className="text-sm text-muted-foreground">{differencePositiveLabel}</span>
                            <span className="text-2xl font-bold tabular-nums text-foreground">{formatMoney(draftChange)}</span>
                        </div>
                    )}
                    <Numpad
                        value={tempAmount}
                        onChange={setTempAmount}
                        onConfirm={handleAmountConfirm}
                        onClose={() => { setIsAmountModalOpen(false); setEditingIndex(null) }}
                        allowDecimal={false}
                        hideConfirm
                        className="border-none shadow-none p-0 w-full max-w-none"
                        displayValue={formatMoney(parseFloat(tempAmount) || 0)}
                        quickAmounts={
                            isMultiPayment
                                ? [
                                    ...[50, 100, 500, 1000, 2000, 5000, 10000, 20000].map(val => ({
                                        label: `+${formatMoney(val)}`,
                                        value: val,
                                        action: 'add' as const,
                                    })),
                                    { label: 'Restante', value: remaining, action: 'set' as const },
                                ]
                                : [
                                    ...[50, 100, 500, 1000, 2000, 5000, 10000, 20000].map(val => ({
                                        label: `+${formatMoney(val)}`,
                                        value: val,
                                        action: 'add' as const,
                                    })),
                                    { label: 'Exacto', value: total, action: 'set' as const },
                                ]
                        }
                        onQuickAmountAction={(qa) => {
                            let newAmount: number
                            if (qa.action === 'add') {
                                const current = parseFloat(tempAmount) || 0
                                newAmount = current + qa.value
                                const maxVal = isMultiPayment ? remaining : total
                                if (operation === 'purchases' && newAmount > maxVal) newAmount = maxVal
                                if (isMultiPayment && newAmount > remaining) newAmount = remaining
                            } else {
                                newAmount = qa.value
                            }
                            if (operation === 'sales' && pendingMethod === 'CREDIT_BALANCE' && newAmount > customerCreditBalance) {
                                newAmount = customerCreditBalance
                            }
                            setTempAmount(newAmount.toString())
                        }}
                    />
                </div>
            </BaseModal>
        </div>
    )
}
