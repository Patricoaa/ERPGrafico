"use client"
import { formatCurrency } from "@/lib/money"
import { translatePaymentMethod } from "@/lib/utils"

import { AlertTriangle, CreditCard, Banknote, FileWarning, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SubmitButton } from "@/components/shared"

export type ManualTerminalReason = "FACTURA_CARD" | "BOLETA_MANUAL" | "TERMINAL_BYPASS"

interface ManualTerminalNoticeProps {
    reason: ManualTerminalReason
    /** Monto que se registra como pagado en este método. */
    amount: number
    /** Total de la venta; si difiere de `amount` se muestra el desglose recibido / total / diferencia. */
    totalAmount?: number
    /** Efectivo entregado cuando supera `amount` (para mostrar el vuelto). */
    tenderedAmount?: number
    paymentMethodName?: string
    onConfirm: () => void
    onCancel: () => void
    /** Volver al paso de pago para elegir otro método — solo tiene sentido si TUU rechazó la tarjeta (MR-*). */
    onSwitchPaymentMethod?: () => void
    /** Código de TUU (MR-*, RP-*, TIMEOUT, NETWORK, 401, RATE-LIMIT) — ramifica el copy de TERMINAL_BYPASS. */
    failureReason?: string
    isLoading?: boolean
    requiresInvoiceReminder?: boolean
}

type BypassVariant = "card_declined" | "timeout" | "terminal_error" | "no_connection" | "generic"

function classifyBypass(failureReason?: string): BypassVariant {
    if (!failureReason) return "generic"
    if (failureReason.startsWith("MR-")) return "card_declined"
    if (failureReason === "TIMEOUT") return "timeout"
    if (failureReason.startsWith("RP-")) return "terminal_error"
    if (failureReason === "NETWORK" || failureReason === "401" || failureReason === "RATE-LIMIT") {
        return "no_connection"
    }
    return "generic"
}

interface BypassCopy {
    title: string
    lines: string[]
    confirmLabel: string
    showSwitchMethod: boolean
}

const BYPASS_COPY: Record<BypassVariant, BypassCopy> = {
    card_declined: {
        title: "Tarjeta rechazada por el emisor",
        lines: [
            "El terminal de cobro rechazó la transacción de {amount}. No reintentes con la misma tarjeta.",
            "Ofrece al cliente otro medio de pago (efectivo, otra tarjeta, transferencia).",
        ],
        confirmLabel: "Registrar igual (cobré manualmente)",
        showSwitchMethod: true,
    },
    timeout: {
        title: "Terminal de cobro no respondió a tiempo",
        lines: [
            "El terminal de cobro no respondió en 3 minutos. Cobra {amount} directamente en el terminal de cobro.",
            "Registrará el pago como tarjeta manual sin integración automática.",
        ],
        confirmLabel: "Cobré manualmente — Registrar",
        showSwitchMethod: false,
    },
    terminal_error: {
        title: "Error en el terminal de cobro",
        lines: [
            "El terminal de cobro reportó un error. Verifica conectividad o procesa el cobro de {amount} manualmente en el terminal de cobro.",
        ],
        confirmLabel: "Cobré manualmente — Registrar",
        showSwitchMethod: false,
    },
    no_connection: {
        title: "Sin conexión con TUU",
        lines: [
            "No se pudo contactar al gateway TUU. Cobra {amount} directamente en el terminal de cobro y registra el pago.",
        ],
        confirmLabel: "Cobré manualmente — Registrar",
        showSwitchMethod: false,
    },
    generic: {
        title: "Terminal de cobro no disponible — registro manual",
        lines: [
            "El terminal de cobro no respondió. Cobra {amount} directamente en el terminal de cobro.",
            "El sistema registrará el pago como tarjeta manual sin integración automática.",
        ],
        confirmLabel: "Cobré manualmente — Registrar",
        showSwitchMethod: false,
    },
}

interface NoticeConfig {
    icon: React.ReactNode
    title: string
    lines: string[]
    confirmLabel: string
    showSwitchMethod?: boolean
}

const STATIC_NOTICE: Record<Exclude<ManualTerminalReason, "TERMINAL_BYPASS">, NoticeConfig> = {
    FACTURA_CARD: {
        icon: <CreditCard className="h-8 w-8 " />,
        title: "Opera el terminal de cobro manualmente",
        lines: ["El cliente pagará con tarjeta por un monto de {amount}."],
        confirmLabel: "Ya cobré — Registrar Venta",
    },
    BOLETA_MANUAL: {
        icon: <Banknote className="h-8 w-8 text-warning-text" />,
        title: "Confirma el pago recibido",
        lines: ["Procesa el pago de {amount} en caja."],
        confirmLabel: "Confirmar Pago",
    },
}

function resolveConfig(reason: ManualTerminalReason, failureReason?: string): NoticeConfig {
    if (reason === "TERMINAL_BYPASS") {
        const variant = classifyBypass(failureReason)
        const copy = BYPASS_COPY[variant]
        return {
            icon: <CreditCard className="h-8 w-8 text-warning-text" />,
            title: copy.title,
            lines: copy.lines,
            confirmLabel: copy.confirmLabel,
            showSwitchMethod: copy.showSwitchMethod,
        }
    }
    return STATIC_NOTICE[reason]
}

export function ManualTerminalNotice({
    reason,
    amount,
    totalAmount,
    tenderedAmount,
    paymentMethodName,
    onConfirm,
    onCancel,
    onSwitchPaymentMethod,
    failureReason,
    isLoading = false,
    requiresInvoiceReminder = false
}: ManualTerminalNoticeProps) {
    const config = resolveConfig(reason, failureReason)
    const formattedAmount = formatCurrency(amount)
    const received = tenderedAmount && tenderedAmount > amount ? tenderedAmount : amount
    const changeAmount = Math.max(0, received - amount)
    const creditAmount = totalAmount !== undefined ? Math.max(0, totalAmount - amount) : 0
    const showBreakdown = totalAmount !== undefined && (changeAmount > 0 || creditAmount > 0)
    const canSwitchMethod = reason === "TERMINAL_BYPASS"
        && config.showSwitchMethod
        && !!onSwitchPaymentMethod

    return (
        <div className="flex flex-col items-center gap-8 py-2">
            <div className="flex flex-col items-center gap-4 text-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-md border-2 border-warning/30 bg-warning/5 shadow-inner">
                    {config.icon}
                </div>
                <div className="space-y-1">
                    <h4 className=" text-xl font-black uppercase tracking-tighter text-foreground leading-none">
                        {config.title}
                    </h4>
                    {paymentMethodName && (
                        <div className="flex justify-center">
                            <span className="rounded-sm border border-warning/20 bg-warning/10 px-3 py-0.5 text-3xs font-bold uppercase tracking-widest text-warning-foreground"> {/* intentional: badge density */}
                                {translatePaymentMethod(paymentMethodName)}
                            </span>
                        </div>
                    )}
                    {reason === "TERMINAL_BYPASS" && failureReason && (
                        <div className="flex justify-center pt-1">
                            <span className="font-mono text-3xs text-muted-foreground bg-muted/40 border border-border px-2 py-0.5 rounded-sm"> {/* intentional: badge density */}
                                REF: {failureReason}
                            </span>
                        </div>
                    )}
                </div>
            </div>

            <div className="w-full space-y-4">
                {config.lines.map((line, i) => (
                    <div key={i} className="flex gap-3 items-start group">
                        <div className="h-1 w-1 rounded-full bg-warning/40 mt-2 shrink-0 group-hover:bg-warning transition-colors" />
                        <p
                            className="text-sm text-muted-foreground leading-relaxed"
                            dangerouslySetInnerHTML={{
                                __html: line.replace(
                                    "{amount}",
                                    `<span class="font-mono font-bold text-foreground bg-muted/50 px-1.5 py-0.5 rounded-sm border-b-2 border-warning/30">${formattedAmount}</span>`
                                ),
                            }}
                        />
                    </div>
                ))}

                {showBreakdown && (
                    <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 rounded-md border border-border bg-muted/40 p-3 text-sm" aria-label="Desglose del pago">
                        <dt className="text-muted-foreground">Total de la venta</dt>
                        <dd className="text-right tabular-nums">{formatCurrency(totalAmount ?? 0)}</dd>
                        <dt className="text-muted-foreground">Recibido</dt>
                        <dd className="text-right tabular-nums">{formatCurrency(received)}</dd>
                        {changeAmount > 0 && (
                            <>
                                <dt className="font-semibold text-foreground">Vuelto</dt>
                                <dd className="text-right font-semibold tabular-nums text-foreground">{formatCurrency(changeAmount)}</dd>
                            </>
                        )}
                        {creditAmount > 0 && (
                            <>
                                <dt className="font-semibold text-foreground">Crédito asignado</dt>
                                <dd className="text-right font-semibold tabular-nums text-foreground">{formatCurrency(creditAmount)}</dd>
                            </>
                        )}
                    </dl>
                )}

                {requiresInvoiceReminder && (
                    <div className="flex gap-3 items-start border border-destructive/30 bg-destructive/5 p-3">
                        <FileWarning className="h-4 w-4 shrink-0 text-destructive mt-0.5" />
                        <div>
                            <p className="text-xs font-bold text-destructive uppercase tracking-widest">Atención: Factura Pendiente</p>
                            <p className="text-sm text-destructive/80 mt-1">Este pago está asociado a una Factura que has marcado para emitir luego. Emitela externamente y registra los folios una vez concluido.</p>
                        </div>
                    </div>
                )}
            </div>

            <div className="flex w-full flex-col gap-3 pt-4">
                <div className="flex w-full gap-3">
                    <Button
                        variant="outline"
                        className="flex-1 rounded-md h-control-touch border-muted-foreground/20 hover:bg-muted/5 font-medium uppercase tracking-widest text-xs"
                        onClick={onCancel}
                        disabled={isLoading}
                    >
                        Cancelar
                    </Button>
                    <SubmitButton
                        className="flex-[1.5] h-control-touch shadow-floating shadow-primary/10 active:translate-y-1 transition-all"
                        onClick={onConfirm}
                        disabled={isLoading}
                    >
                        <AlertTriangle className="mr-2 h-4 w-4" />
                        {config.confirmLabel}
                    </SubmitButton>
                </div>
                {canSwitchMethod && (
                    <Button
                        variant="ghost"
                        className="w-full h-control-lg text-xs uppercase font-medium tracking-widest text-primary hover:bg-primary/5"
                        onClick={onSwitchPaymentMethod}
                        disabled={isLoading}
                    >
                        <RefreshCw className="mr-2 h-3 w-3" />
                        Volver al paso de pago
                    </Button>
                )}
            </div>

            <p className="text-3xs text-center text-muted-foreground uppercase tracking-looser font-medium opacity-50"> {/* intentional: badge density */}
                Operación requiere verificación física del cajero
            </p>
        </div>
    )
}
