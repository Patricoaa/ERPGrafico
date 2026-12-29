"use client"

import { useId } from "react"
import { CreditCard, FileText, Landmark, type LucideIcon } from "lucide-react"
import { CardLead, CardSurface, Chip, MoneyDisplay, cardAnatomy } from "@/components/shared"
import { formatDate } from "@/components/entity-view"
import { matchScoreIntent } from "@/lib/fiscal-match"
import { cn } from "@/lib/utils"
import type { FiscalMatchPart, FiscalMatchWarning } from "../types/fiscalMatch"

/** Lo que pinta una tarjeta: una candidata de la búsqueda o un registro ya unido al grupo. */
export interface FiscalMatchCardData {
    id: number
    label: string
    /** Contraparte, dispositivo o detalle del registro. */
    counterparty: string
    date: string | null
    /** Fecha y hora (ventas TUU). */
    datetime?: string | null
    amount: string | null
    /** Sin puntaje (registros ya unidos) no hay chip de coincidencia. */
    score?: number
    warnings?: FiscalMatchWarning[]
}

export interface FiscalMatchCandidateCardProps {
    part: FiscalMatchPart
    card: FiscalMatchCardData
    selected: boolean
    /** Solo se muestra: sin elección. */
    readOnly?: boolean
    onToggle?: () => void
}

const PART_ICONS: Record<FiscalMatchPart, LucideIcon> = { erp: FileText, tuu: CreditCard, rcv: Landmark }

/**
 * Candidata del cuadre como tarjeta, para el selector del registro del SII (`FiscalMatchPickerPanel`).
 * Una advertencia bloqueante la deja deshabilitada con su motivo. La ficha usa una tabla (ADR-0264).
 */
export function FiscalMatchCandidateCard({ part, card, selected, readOnly = false, onToggle }: FiscalMatchCandidateCardProps) {
    const Icon = PART_ICONS[part]
    const warnings = card.warnings ?? []
    const blocking = warnings.find((w) => w.blocking)
    const selectable = !readOnly && onToggle !== undefined
    const ids = useId()
    const scoreId = `${ids}-score`
    const chipsId = `${ids}-chips`
    const blockedId = `${ids}-blocked`
    const describedBy = [card.score !== undefined && scoreId, warnings.length > 0 && chipsId, blocking && blockedId].filter(Boolean).join(" ")

    return (
        <CardSurface
            kind="item"
            role="checkbox"
            aria-label={selectable ? card.label : undefined}
            aria-describedby={describedBy || undefined}
            selected={selectable ? selected : undefined}
            // `unavailable` ya ignora el clic.
            unavailable={selectable && blocking !== undefined && !selected}
            onClick={selectable ? onToggle : undefined}
        >
            <div className={cardAnatomy.body}>
                <div className="flex items-start gap-3">
                    <CardLead size="sm">
                        <Icon className="h-4 w-4" aria-hidden />
                    </CardLead>
                    <div className="min-w-0 flex-1">
                        <p className={cardAnatomy.entityTitle}>{card.label}</p>
                        {card.counterparty && <p className={cardAnatomy.entitySubtitle}>{card.counterparty}</p>}
                    </div>
                    {card.score !== undefined && (
                        <span id={scoreId}>
                            <Chip size="xs" intent={matchScoreIntent(card.score)}>{`${card.score} % coincidencia`}</Chip>
                        </span>
                    )}
                </div>

                {warnings.length > 0 && (
                    <div id={chipsId} className="flex flex-wrap gap-1">
                        {warnings.map((w) => (
                            <Chip key={w.code} size="xs" intent={w.blocking ? "destructive" : "warning"}>{w.label}</Chip>
                        ))}
                    </div>
                )}
                {blocking && <span id={blockedId} className="sr-only">{`No se puede unir: ${blocking.label}`}</span>}

                <div className={cn(cardAnatomy.footer, "flex items-end justify-between gap-3")}>
                    <div>
                        <p className={cardAnatomy.eyebrow}>Fecha</p>
                        <p className={cardAnatomy.fieldValue}>{formatDate(card.datetime ?? card.date, Boolean(card.datetime))}</p>
                    </div>
                    <div className="text-right">
                        <p className={cardAnatomy.eyebrow}>Total</p>
                        <p className={cardAnatomy.fieldValue}>
                            {card.amount === null ? "—" : <MoneyDisplay amount={card.amount} currency="CLP" />}
                        </p>
                    </div>
                </div>
            </div>
        </CardSurface>
    )
}
