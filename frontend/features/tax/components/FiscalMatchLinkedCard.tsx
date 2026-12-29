"use client"

import { CardSurface, Chip, FormStack, LabeledSelect, MoneyDisplay, cardAnatomy } from "@/components/shared"
import { formatDate, formatTimeOfDay } from "@/components/entity-view"
import { Button } from "@/components/ui/button"
import { formatMoney } from "@/lib/money"
import { cn } from "@/lib/utils"
import type { DraftCardState } from "../hooks/fiscalMatchDraft"
import type { CandidateMovement } from "../types/fiscalMatch"
import type { FiscalMatchCardData } from "./FiscalMatchCandidateCard"

export interface FiscalMatchPaymentChoice {
    options: CandidateMovement[]
    value: number | null
    onChange: (movementId: number) => void
    /** Falta elegirlo: el guardado queda deshabilitado y el motivo se ve aquí. */
    missing?: boolean
}

export interface FiscalMatchLinkedCardProps {
    card: FiscalMatchCardData
    state: DraftCardState
    /** Motivo del rechazo del último guardado (400 con `change_index`). */
    error?: string
    /** Sin permiso de cambio: la tarjeta solo se muestra. */
    readOnly?: boolean
    /** Guardado en curso: nada se puede cambiar. */
    disabled?: boolean
    /** Abre la ficha del registro (el nombre pasa a ser un enlace). */
    onOpen?: () => void
    /** Registro unido: dejarlo en espera de quitar. */
    onRemove?: () => void
    /** Registro en espera (por quitar o por unir): cancelar el cambio. */
    onUndo?: () => void
    /** Venta TUU: pago del documento al que se asocia. */
    payment?: FiscalMatchPaymentChoice
}

/** Hora y medio; un pago de otro monto lo dice (se puede elegir: la parte queda con advertencia). */
const paymentLabel = (m: CandidateMovement) =>
    [formatTimeOfDay(m.created_at), m.method, !m.same_amount && `Otro monto (${formatMoney(m.amount)})`].filter(Boolean).join(" · ")

/**
 * Un registro de «En este cuadre» (ADR-0264): ya unido, por unir o por quitar. El estado va también en
 * texto, nunca solo en el color.
 */
export function FiscalMatchLinkedCard({ card, state, error, readOnly = false, disabled = false, onOpen, onRemove, onUndo, payment }: FiscalMatchLinkedCardProps) {
    const warnings = card.warnings ?? []
    const leaving = state === "toRemove"
    const joining = state === "selected" || (state === "error" && !leaving)
    const detail = [formatDate(card.datetime ?? card.date, Boolean(card.datetime)), card.counterparty].filter(Boolean).join(" · ")
    const struck = leaving && "line-through"

    return (
        <CardSurface kind="item" className={cn((joining || leaving) && "border-dashed", state === "error" && "border-destructive")}>
            <div data-density="compact" className={cardAnatomy.body}>
                <div className="flex items-baseline gap-2">
                    {onOpen ? (
                        <Button type="button" variant="link" className={cn(cardAnatomy.entityTitle, "block h-auto min-w-0 p-0 text-left", struck)} onClick={onOpen}>
                            {card.label}
                        </Button>
                    ) : (
                        <p className={cn(cardAnatomy.entityTitle, struck)}>{card.label}</p>
                    )}
                    <span className={cn(cardAnatomy.fieldValue, "ml-auto shrink-0 font-mono", struck)}>
                        {card.amount === null ? "—" : <MoneyDisplay amount={card.amount} currency="CLP" showColor={false} />}
                    </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                    <span className={cardAnatomy.description}>{detail}</span>
                    {joining && <Chip size="xs" intent="info">Por unir</Chip>}
                    {leaving && <Chip size="xs" intent="warning">Se quitará</Chip>}
                    {warnings.map((w) => <Chip key={w.code} size="xs" intent={w.blocking ? "destructive" : "warning"}>{w.label}</Chip>)}
                    {!readOnly && state === "linked" && onRemove && (
                        <Button type="button" size="sm" variant="ghost" className="ml-auto h-control-xs" aria-label={`Quitar ${card.label}`} disabled={disabled} onClick={onRemove}>
                            Quitar
                        </Button>
                    )}
                    {!readOnly && state !== "linked" && state !== "idle" && onUndo && (
                        <Button type="button" size="sm" variant="ghost" className="ml-auto h-control-xs" aria-label={`Deshacer ${card.label}`} disabled={disabled} onClick={onUndo}>
                            Deshacer
                        </Button>
                    )}
                </div>
                {error && <p role="alert" className="text-2xs text-destructive">{error}</p>}
                {!readOnly && payment && (payment.options.length > 0 || payment.missing) && (
                    <FormStack>
                        <LabeledSelect
                            label={`Pago de ${card.label}`}
                            placeholder="Elige el pago"
                            disabled={disabled}
                            error={payment.missing ? "Falta elegir el pago" : undefined}
                            value={payment.value === null ? undefined : String(payment.value)}
                            onChange={(v) => payment.onChange(Number(v))}
                            options={payment.options.map((m) => ({ value: String(m.id), label: paymentLabel(m) }))}
                        />
                    </FormStack>
                )}
            </div>
        </CardSurface>
    )
}
