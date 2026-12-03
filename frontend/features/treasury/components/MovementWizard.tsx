"use client"

import React, { useState, useEffect, useMemo } from 'react'
import { Button } from "@/components/ui/button"
import { Banknote, LogOut, ArrowRightLeft, AlertTriangle, Info, ShieldAlert, CheckCircle2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { showApiError } from "@/lib/errors"
import { FormStack, Numpad, LabeledInput, MoneyDisplay, GenericWizard, type WizardStep } from "@/components/shared"
import { TreasuryAccountSelector } from "@/components/selectors/TreasuryAccountSelector"
import { AdvancedContactSelector } from "@/components/selectors/AdvancedContactSelector"
import { treasuryApi } from "../api/treasuryApi"
import { accountingApi } from '@/features/accounting'
import { useServerDate } from '@/hooks/useServerDate'
import { usePeriodValidation } from '@/hooks/usePeriodValidation'
import { toast } from 'sonner'

export interface MovementData {
    impact: 'IN' | 'OUT' | 'TRANSFER';
    moveType: string;
    amount: number;
    notes: string;
    targetAccountId?: number;
    fromAccountId?: number;
    toAccountId?: number;
    isInflowForce?: boolean;
    contactId?: number;
}

interface MovementWizardProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    context?: 'pos' | 'treasury';
    maxOutboundAmount?: number;
    fixedAccountId?: number;
    fixedAccountName?: string;
    initialContactId?: number;
    initialContactName?: string;
    initialAccountName?: string;
    fixedMoveType?: string;
    variant?: 'partners' | 'standard';
    onComplete: (data: MovementData) => Promise<void>;
    onCancel: () => void;
}

const MOVEMENT_TYPES = {
    IN: [
        { value: "CAPITAL_CONTRIBUTION", label: "Aporte de Capital (Socio)" },
        { value: "TIP", label: "Propina" },
        { value: "OTHER_IN", label: "Otro Depósito (Varios)" },
        { value: "COUNTING_ERROR", label: "Error de Conteo (Sobrante)" },
        { value: "SYSTEM_ERROR", label: "Error de Sistema (Ajuste)" },
    ],
    OUT: [
        { value: "PARTNER_WITHDRAWAL", label: "Retiro de Socio" },
        { value: "THEFT", label: "Robo / Pérdida" },
        { value: "ROUNDING", label: "Redondeo" },
        { value: "CASHBACK", label: "Vuelto Incorrecto" },
        { value: "COUNTING_ERROR", label: "Error de Conteo (Faltante)" },
        { value: "SYSTEM_ERROR", label: "Error de Sistema (Ajuste)" },
        { value: "OTHER_OUT", label: "Otro Egreso (Gastos Varios)" },
    ]
}

export function MovementWizard({
    open,
    onOpenChange,
    context = 'pos',
    maxOutboundAmount,
    fixedAccountId,
    fixedAccountName,
    initialContactId,
    initialContactName,
    onComplete,
    onCancel,
    fixedMoveType,
    variant = 'standard'
}: MovementWizardProps) {
    const { dateString } = useServerDate()
    const { validatePeriod } = usePeriodValidation()

    useEffect(() => {
        if (dateString) {
            validatePeriod(dateString, 'accounting')
        }
    }, [dateString, validatePeriod])

    // Current Step index for GenericWizard
    const [stepIndex, setStepIndex] = useState(0)

    // Core state
    const [impact, setImpact] = useState<'IN' | 'OUT' | 'TRANSFER'>(() => {
        if (fixedMoveType === 'TRANSFER') return 'TRANSFER'
        if (fixedMoveType && MOVEMENT_TYPES.IN.find(t => t.value === fixedMoveType)) return 'IN'
        if (fixedMoveType && MOVEMENT_TYPES.OUT.find(t => t.value === fixedMoveType)) return 'OUT'
        return 'IN'
    })

    const [moveType, setMoveType] = useState(fixedMoveType || 'TIP')

    // Partner context
    const [contactId, setContactId] = useState<number | undefined>(initialContactId)
    const [contactName, setContactName] = useState<string | undefined>(initialContactName)

    // Direction/Accounts
    const [transferDirection, setTransferDirection] = useState<'IN' | 'OUT'>('OUT')
    const [transferTargetId, setTransferTargetId] = useState<string>("")
    const [fromAccountId, setFromAccountId] = useState<string>("")
    const [toAccountId, setToAccountId] = useState<string>("")
    const [fromAccountName, setFromAccountName] = useState("")
    const [toAccountName, setToAccountName] = useState("")
    const [fromAccountBalance, setFromAccountBalance] = useState<number | null>(null)
    const [toAccountBalance, setToAccountBalance] = useState<number | null>(null)

    const [amount, setAmount] = useState('0')
    const [notes, setNotes] = useState('')
    const [submitting, setSubmitting] = useState(false)
    const [partnerCapitalInfo, setPartnerCapitalInfo] = useState<{ subscribed: number; balance: number; pending: number } | null>(null)

    // Reset all form state when modal opens
    const prevOpen = React.useRef(open)
    useEffect(() => {
        if (open && !prevOpen.current) {
            requestAnimationFrame(() => {
                setStepIndex(0)
                setImpact(fixedMoveType === 'TRANSFER' ? 'TRANSFER' : (fixedMoveType && MOVEMENT_TYPES.IN.find(t => t.value === fixedMoveType) ? 'IN' : (fixedMoveType && MOVEMENT_TYPES.OUT.find(t => t.value === fixedMoveType) ? 'OUT' : 'IN')))
                setMoveType(fixedMoveType || 'TIP')
                setContactId(initialContactId)
                setContactName(initialContactName)
                setTransferDirection('OUT')
                setTransferTargetId("")
                setFromAccountId(fixedAccountId ? String(fixedAccountId) : "")
                setToAccountId("")
                setFromAccountName(fixedAccountName || "")
                setToAccountName("")
                setFromAccountBalance(null)
                setToAccountBalance(null)
                setAmount('0')
                setNotes('')
                setPartnerCapitalInfo(null)
            })
        }
        prevOpen.current = open
    }, [open, fixedMoveType, fixedAccountId, fixedAccountName, initialContactId, initialContactName])

    const showReasonStep = context === 'treasury' && impact !== 'TRANSFER' && variant !== 'partners' && !fixedMoveType

    const steps: WizardStep[] = useMemo(() => {
        const list: (WizardStep | null)[] = [
            // 0. Impact / Type
            {
                id: 'impact',
                title: 'Tipo de Movimiento',
                component: (
                    <div className="space-y-4 pt-2">
                        <div className="text-center mb-6">
                            <p className="text-sm text-muted-foreground">Seleccione la operación a realizar</p>
                        </div>
                        <div className={cn(
                            "grid grid-cols-1 gap-4",
                            variant === 'partners' ? "md:grid-cols-2 max-w-xl mx-auto" : "md:grid-cols-3"
                        )}>
                            <Button
                                variant="outline"
                                className={cn(
                                    "h-32 flex flex-col items-center justify-center gap-3 border-2 transition-all",
                                    impact === "IN" ? "border-income bg-income/10" : "hover:border-income/50"
                                )}
                                onClick={() => {
                                    setImpact("IN")
                                    setMoveType(MOVEMENT_TYPES.IN[0].value)
                                    setStepIndex(1)
                                }}
                            >
                                <div className={cn("p-3 rounded-md bg-income/10 text-income", impact === "IN" && "bg-income text-income-foreground")}>
                                    <Banknote className="h-6 w-6" />
                                </div>
                                <div className="flex flex-col">
                                    <span className="font-medium">{variant === 'partners' ? 'Aporte de Socio' : 'Depósito'}</span>
                                    <span className="text-xs text-muted-foreground">{variant === 'partners' ? 'Ingreso de capital' : 'Carga de efectivo'}</span>
                                </div>
                            </Button>

                            <Button
                                variant="outline"
                                className={cn(
                                    "h-32 flex flex-col items-center justify-center gap-3 border-2 transition-all",
                                    impact === "OUT" ? "border-warning bg-warning/10" : "hover:border-warning/50"
                                )}
                                onClick={() => {
                                    setImpact("OUT")
                                    setMoveType(MOVEMENT_TYPES.OUT[0].value)
                                    setStepIndex(1)
                                }}
                            >
                                <div className={cn("p-3 rounded-md bg-warning/10 text-warning-text", impact === "OUT" && "bg-warning text-warning-foreground")}>
                                    <LogOut className="h-6 w-6" />
                                </div>
                                <div className="flex flex-col">
                                    <span className="font-medium">{variant === 'partners' ? 'Retiro de Socio' : 'Retiro'}</span>
                                    <span className="text-xs text-muted-foreground">{variant === 'partners' ? 'Salida de capital' : 'Salida de efectivo'}</span>
                                </div>
                            </Button>

                            {variant !== 'partners' && (
                                <Button
                                    variant="outline"
                                    className={cn(
                                        "h-32 flex flex-col items-center justify-center gap-3 border-2 transition-all",
                                        impact === "TRANSFER" ? "border-info bg-info/10" : "hover:border-info/50"
                                    )}
                                    onClick={() => {
                                        setImpact("TRANSFER")
                                        setMoveType("TRANSFER")
                                        setStepIndex(1)
                                    }}
                                >
                                    <div className={cn("p-3 rounded-md bg-info/10 text-info", impact === "TRANSFER" && "bg-info text-info-foreground")}>
                                        <ArrowRightLeft className="h-6 w-6" />
                                    </div>
                                    <div className="flex flex-col">
                                        <span className="font-medium">Traspaso</span>
                                        <span className="text-xs text-muted-foreground">Mover a otra caja</span>
                                    </div>
                                </Button>
                            )}
                        </div>
                    </div>
                )
            },
            {
                id: 'details',
                title: impact === 'TRANSFER' ? 'Detalles del Traspaso' : (context === 'pos' ? 'Motivo del Movimiento' : 'Seleccionar Cuenta'),
                component: (
                    <div className="pt-2">
                        <FormStack>
                            {context === 'pos' ? (
                                impact === 'TRANSFER' ? (
                                    <>
                                        <div className="text-center">
                                            <p className="text-sm text-muted-foreground">{fixedAccountName}</p>
                                        </div>
                                        <div className="grid grid-cols-2 gap-4">
                                            <Button
                                                variant="outline"
                                                className={cn("h-20 flex-col", transferDirection === 'OUT' && "border-info bg-info/10")}
                                                onClick={() => setTransferDirection('OUT')}
                                            >
                                                <LogOut className="h-4 w-4 mb-1 text-info" />
                                                <span className="text-xs font-medium">Enviar/Retirar</span>
                                            </Button>
                                            <Button
                                                variant="outline"
                                                className={cn("h-20 flex-col", transferDirection === 'IN' && "border-info bg-info/10")}
                                                onClick={() => setTransferDirection('IN')}
                                            >
                                                <Banknote className="h-4 w-4 mb-1 text-info" />
                                                <span className="text-xs font-medium">Recibir/Ingresar</span>
                                            </Button>
                                        </div>
                                        <TreasuryAccountSelector
                                            value={transferTargetId}
                                            onChange={(val) => setTransferTargetId(val || "")}
                                            excludeId={fixedAccountId}
                                            onSelect={(acc) => {
                                                if (transferDirection === 'IN') setFromAccountName(acc.name)
                                                else setToAccountName(acc.name)
                                            }}
                                            label={transferDirection === 'OUT' ? 'Hacia dónde va' : 'De dónde viene'}
                                        />
                                    </>
                                ) : (
                                    <div className="grid gap-2 max-h-[300px] overflow-y-auto pr-1">
                                        {MOVEMENT_TYPES[impact as 'IN' | 'OUT'].map((t) => (
                                            <Button
                                                key={t.value}
                                                variant={moveType === t.value ? "default" : "outline"}
                                                className="justify-start h-auto py-3 px-4"
                                                onClick={() => {
                                                    setMoveType(t.value)
                                                }}
                                            >
                                                {t.label}
                                            </Button>
                                        ))}
                                    </div>
                                )
                            ) : (
                                impact === 'TRANSFER' ? (
                                    <FormStack>
                                        <TreasuryAccountSelector
                                            value={fromAccountId}
                                            onChange={(val) => setFromAccountId(val || "")}
                                            onSelect={(acc) => {
                                                setFromAccountName(acc.name)
                                                setFromAccountBalance(acc.current_balance ?? null)
                                            }}
                                            label="Origen (Retira)"
                                            error={fromAccountId && (fromAccountBalance ?? 0) <= 0 ? "La cuenta de origen no tiene fondos suficientes" : undefined}
                                        />
                                        <div className="flex justify-center relative z-10">
                                            <div className="bg-background border-2 rounded-full p-2 shadow-card text-muted-foreground">
                                                <ArrowRightLeft className="w-4 h-4 rotate-90" />
                                            </div>
                                        </div>
                                        <TreasuryAccountSelector
                                            value={toAccountId}
                                            onChange={(val) => setToAccountId(val || "")}
                                            onSelect={(acc) => {
                                                setToAccountName(acc.name)
                                                setToAccountBalance(acc.current_balance ?? null)
                                            }}
                                            label="Destino (Deposita)"
                                            error={fromAccountId && toAccountId && fromAccountId === toAccountId ? "La cuenta de destino debe ser diferente al origen" : undefined}
                                        />
                                    </FormStack>
                                ) : (
                                    <TreasuryAccountSelector
                                        value={impact === 'IN' ? toAccountId : fromAccountId}
                                        onChange={(val) => impact === 'IN' ? setToAccountId(val || "") : setFromAccountId(val || "")}
                                        onSelect={(acc) => {
                                            if (impact === 'IN') {
                                                setToAccountName(acc.name)
                                                setToAccountBalance(acc.current_balance ?? null)
                                            } else {
                                                setFromAccountName(acc.name)
                                                setFromAccountBalance(acc.current_balance ?? null)
                                            }
                                        }}
                                        label={impact === 'IN' ? 'Cuenta de Destino' : 'Cuenta de Origen'}
                                        error={impact === 'OUT' && fromAccountId && (fromAccountBalance ?? 0) <= 0 ? "La cuenta de origen no tiene fondos" : undefined}
                                    />
                                )
                            )}
                        </FormStack>
                    </div>
                ),
                isValid: (() => {
                    if (impact === 'TRANSFER') {
                        if (context === 'pos') return !!transferTargetId
                        return (!!fromAccountId && !!toAccountId && fromAccountId !== toAccountId && (fromAccountBalance ?? 0) > 0)
                    }
                    // En el POS la cuenta es la de la caja (`fixedAccountId`): aquí solo se elige el motivo.
                    if (context === 'pos') return !!moveType
                    if (impact === 'OUT') {
                        return !!fromAccountId && (fromAccountBalance ?? 0) > 0
                    }
                    return !!toAccountId
                })(),
                onNext: async () => {
                    return
                }
            },
            showReasonStep ? {
                id: 'reason',
                title: 'Motivo del Movimiento',
                component: (
                    <div className="space-y-4 pt-2">
                        <div className="grid gap-2 max-h-[340px] overflow-y-auto pr-1">
                            {MOVEMENT_TYPES[impact as 'IN' | 'OUT'].map((t) => (
                                <Button
                                    key={t.value}
                                    variant={moveType === t.value ? "default" : "outline"}
                                    className="justify-start h-auto py-4 px-6 text-base"
                                    onClick={() => {
                                        setMoveType(t.value)
                                    }}
                                >
                                    {t.label}
                                </Button>
                            ))}
                        </div>
                    </div>
                ),
                isValid: !!moveType
            } : null,
            {
                id: 'amount',
                title: 'Monto',
                component: (
                    <div className="pt-2">
                        <FormStack>
                            <div className="flex justify-center">
                                <div className={cn(
                                    "uppercase font-bold border rounded-sm px-4 py-1 text-3xs tracking-loose text-center min-w-[120px]",
                                    impact === "IN" ? "border-income/40 text-income bg-income/5" :
                                        impact === "OUT" ? "border-warning/40 text-warning-text bg-warning/5" :
                                            "border-info/40 text-info bg-info/5"
                                )}>
                                    {impact === 'TRANSFER' ? 'Traspaso' : MOVEMENT_TYPES[impact as 'IN' | 'OUT'].find(t => t.value === moveType)?.label}
                                </div>
                            </div>

                            {(moveType === 'PARTNER_WITHDRAWAL' || moveType === 'CAPITAL_CONTRIBUTION') && (
                                <FormStack>
                                    <AdvancedContactSelector
                                        value={contactId ? contactId.toString() : null}
                                        onChange={(val) => setContactId(val ? parseInt(val) : undefined)}
                                        onSelectContact={(acc) => {
                                            setContactName(acc.name)
                                            setPartnerCapitalInfo(null)
                                        }}
                                        placeholder={contactName || "Seleccionar Socio..."}
                                        isPartnerOnly={true}
                                        disabled={!!initialContactId}
                                        label="Socio Responsable"
                                    />
                                    {moveType === 'CAPITAL_CONTRIBUTION' && contactId && partnerCapitalInfo && (() => {
                                        const amountNum = parseFloat(amount) || 0
                                        if (amountNum <= 0) return null
                                        if (amountNum > partnerCapitalInfo.subscribed && partnerCapitalInfo.subscribed > 0) {
                                            return (
                                                <div className="flex items-start gap-2 p-3 bg-warning/10 border border-warning/20 rounded-md text-xs text-warning-text">
                                                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                                                    <div>
                                                        <span className="font-bold block">Aporte supera el capital suscrito</span>
                                                        <span>Excede los <MoneyDisplay amount={partnerCapitalInfo.subscribed} /> suscritos.</span>
                                                    </div>
                                                </div>
                                            )
                                        } else if (partnerCapitalInfo.pending <= 0) {
                                            return (
                                                <div className="flex items-start gap-2 p-3 bg-info/10 border border-info/20 rounded-md text-xs text-info">
                                                    <Info className="h-4 w-4 shrink-0 mt-0.5" />
                                                    <span>Capital ya enterado (<MoneyDisplay amount={partnerCapitalInfo.subscribed} />). Generará excedente.</span>
                                                </div>
                                            )
                                        }
                                        return (
                                            <div className="flex items-center gap-2 p-2.5 bg-success/10 border border-success/20 rounded-md text-xs text-success-text">
                                                <Info className="h-3.5 w-3.5" />
                                                <span>Pendiente de entero: <strong><MoneyDisplay amount={partnerCapitalInfo.pending} weight="bold" /></strong></span>
                                            </div>
                                        )
                                    })()}
                                </FormStack>
                            )}

                            <div className="p-4 rounded-md border border-input bg-transparent">
                                <div className="text-right mb-4 pr-2">
                                    <div className="text-5xl font-black text-primary font-mono tracking-tighter">
                                        <MoneyDisplay amount={parseFloat(amount) || 0} />
                                    </div>
                                </div>
                                <Numpad
                                    value={amount}
                                    onChange={setAmount}
                                    hideDisplay={true}
                                    allowDecimal={true}
                                    className="w-full max-w-full shadow-none border-0 p-0"
                                />
                            </div>
                            <LabeledInput
                                label="Observaciones (Opcional)"
                                as="textarea"
                                rows={3}
                                placeholder="Notas adicionales del movimiento..."
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                            />
                        </FormStack>
                    </div>
                ),
                isValid: parseFloat(amount) > 0 && ((moveType !== 'PARTNER_WITHDRAWAL' && moveType !== 'CAPITAL_CONTRIBUTION') || !!contactId)
            },
            {
                id: 'summary',
                title: 'Confirmación Final',
                component: (() => {
                    const amountNum = parseFloat(amount) || 0
                    const isOutbound = impact === 'OUT' || (impact === 'TRANSFER' && transferDirection === 'OUT')
                    const hasInsufficientFunds = isOutbound && maxOutboundAmount !== undefined && amountNum > maxOutboundAmount

                    return (
                        <div className="space-y-6 pt-2">
                            <div className="text-center">
                                <p className="text-sm text-muted-foreground">Revise los detalles antes de registrar</p>
                            </div>

                            <div className="bg-transparent border rounded-md divide-y overflow-hidden">
                                <div className="p-4 flex justify-between items-center text-sm">
                                    <span className="text-muted-foreground font-medium">Operación:</span>
                                    <span className={cn(
                                        "font-bold uppercase tracking-loose px-3 py-1 rounded-sm border text-3xs",
                                        impact === "IN" ? "bg-income/10 text-income border-income/30" :
                                            impact === "OUT" ? "bg-warning/10 text-warning-text border-warning/30" :
                                                "bg-info/10 text-info border-info/30"
                                    )}>
                                        {impact === 'IN' ? 'Ingreso' : impact === 'OUT' ? 'Salida' : 'Traspaso'}
                                    </span>
                                </div>
                                {contactName && (
                                    <div className="p-4 flex justify-between items-center text-sm">
                                        <span className="text-muted-foreground font-medium">Socio:</span>
                                        <span className="font-bold">{contactName}</span>
                                    </div>
                                )}
                                {impact !== 'TRANSFER' && (
                                    <div className="p-4 flex justify-between items-center text-sm">
                                        <span className="text-muted-foreground font-medium">Motivo:</span>
                                        <span className="font-bold">{MOVEMENT_TYPES[impact as 'IN' | 'OUT']?.find(t => t.value === moveType)?.label}</span>
                                    </div>
                                )}
                                {(impact === 'OUT' || impact === 'TRANSFER') && (
                                    <div className="p-4 flex justify-between items-start text-sm">
                                        <span className="text-muted-foreground font-medium">Origen:</span>
                                        <span className="font-bold text-right max-w-[180px]">
                                            {context === 'pos'
                                                ? (impact === 'TRANSFER' && transferDirection === 'IN' ? fromAccountName : fixedAccountName)
                                                : fromAccountName
                                            }
                                        </span>
                                    </div>
                                )}
                                {(impact === 'IN' || impact === 'TRANSFER') && (
                                    <div className="p-4 flex justify-between items-start text-sm">
                                        <span className="text-muted-foreground font-medium">Destino:</span>
                                        <span className="font-bold text-right max-w-[180px]">
                                            {context === 'pos'
                                                ? (impact === 'TRANSFER' && transferDirection === 'OUT' ? toAccountName : fixedAccountName)
                                                : toAccountName
                                            }
                                        </span>
                                    </div>
                                )}
                                <div className="p-4 flex justify-between items-center py-4">
                                    <span className="text-muted-foreground font-bold">MONTO TOTAL:</span>
                                    <span className="text-2xl text-primary"><MoneyDisplay amount={amountNum} weight="black" /></span>
                                </div>
                            </div>

                            {hasInsufficientFunds && (
                                <div className="p-3 bg-destructive/10 border-2 border-destructive/20 text-destructive rounded-md text-center text-sm font-bold">
                                    FONDOS INSUFICIENTES (Máx: <MoneyDisplay amount={maxOutboundAmount} />)
                                </div>
                            )}
                        </div>
                    )
                })(),
                isValid: !submitting && !((impact === 'OUT' || (impact === 'TRANSFER' && transferDirection === 'OUT')) && maxOutboundAmount !== undefined && parseFloat(amount) > maxOutboundAmount)
            }
        ]
        return list.filter((s): s is WizardStep => s !== null)
    }, [impact, moveType, contactId, contactName, transferDirection, transferTargetId, fromAccountId, toAccountId, fromAccountName, toAccountName, amount, notes, submitting, partnerCapitalInfo, variant, context, fixedAccountId, fixedAccountName, maxOutboundAmount, showReasonStep, fromAccountBalance, toAccountBalance])

    const findStepIndex = (id: string) => {
        const idx = steps.findIndex(s => s.id === id)
        return idx !== -1 ? idx : 0
    }

    useEffect(() => {
        if (fixedMoveType && open) {
            requestAnimationFrame(() => {
                setStepIndex(findStepIndex('amount'))
            })
        }
    }, [fixedMoveType, open, steps.length])

    useEffect(() => {
        if (contactId && moveType === 'CAPITAL_CONTRIBUTION') {
            treasuryApi.getContact(contactId).then(p => {
                const subscribed = parseFloat(p.partner_total_contributions ?? '0') || 0
                const balance = parseFloat(p.partner_balance ?? '0') || 0
                const pending = Math.max(0, subscribed - balance)
                requestAnimationFrame(() => setPartnerCapitalInfo({ subscribed, balance, pending }))
            }).catch(() => requestAnimationFrame(() => setPartnerCapitalInfo(null)))
        } else {
            requestAnimationFrame(() => setPartnerCapitalInfo(null))
        }
    }, [contactId, moveType])

    const handleFinalComplete = async () => {
        setSubmitting(true)
        try {
            const today = dateString || new Date().toISOString().split('T')[0]
            const periodStatus = await accountingApi.checkPeriodClosed(today)
            if (periodStatus.is_closed) {
                toast.error("No se puede registrar el movimiento: El periodo contable actual está cerrado.", {
                    icon: <ShieldAlert className="h-4 w-4 text-destructive" />,
                    duration: 5000
                })
                return
            }

            const numAmount = parseFloat(amount) || 0
            const data: MovementData = {
                impact,
                moveType: impact === 'TRANSFER' ? 'TRANSFER' : moveType,
                amount: numAmount,
                notes,
                contactId,
            }

            if (impact === 'TRANSFER') {
                if (context === 'pos') {
                    data.targetAccountId = parseInt(transferTargetId)
                    data.isInflowForce = transferDirection === 'IN'
                } else {
                    if (fromAccountId) data.fromAccountId = parseInt(fromAccountId)
                    if (toAccountId) data.toAccountId = parseInt(toAccountId)
                }
            } else {
                if (context === 'pos') {
                    if (impact === 'IN') data.toAccountId = fixedAccountId
                    else data.fromAccountId = fixedAccountId
                } else {
                    if (impact === 'IN') {
                        if (toAccountId) data.toAccountId = parseInt(toAccountId)
                    } else {
                        if (fromAccountId) data.fromAccountId = parseInt(fromAccountId)
                    }
                }
            }

            await onComplete(data)
            onOpenChange(false)
        } catch (error) {
            showApiError(error, "Error al registrar el movimiento")
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <GenericWizard
            open={open}
            onOpenChange={(val) => {
                if (!val) onCancel()
                onOpenChange(val)
            }}
            title={variant === 'partners' ? 'Movimiento de Socio' : (context === 'pos' ? 'Movimiento de Fondos' : 'Movimiento de Tesorería')}
            steps={steps}
            initialStep={stepIndex}
            onComplete={handleFinalComplete}
            onClose={() => onOpenChange(false)}
            isCompleting={submitting}
            completeButtonLabel="Confirmar y Registrar"
            completeButtonIcon={<CheckCircle2 className="h-4 w-4" />}
            size="md"
        />
    )
}
