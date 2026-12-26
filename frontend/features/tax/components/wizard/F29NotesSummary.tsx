"use client"

import { MoneyDisplay } from "@/components/shared"

interface F29NotesSummaryProps {
    /** Notas de débito afectas del período (suman a la base). */
    debitNotes?: number
    /** Notas de crédito afectas del período (restan de la base). */
    creditNotes?: number
    /** Base neta sobre la que se calcula el IVA: afectas + débito − crédito. */
    netBase?: number
}

/**
 * Líneas que explican por qué el IVA no es el 19 % de «Afectas»: el cálculo suma las notas de débito y
 * resta las de crédito (P2-18). Sin notas en el período no muestra nada.
 */
export function F29NotesSummary({ debitNotes = 0, creditNotes = 0, netBase }: F29NotesSummaryProps) {
    if (debitNotes === 0 && creditNotes === 0) return null
    return (
        <div className="space-y-0.5 text-2xs text-muted-foreground">
            {debitNotes !== 0 && (
                <div className="flex items-center justify-between pl-4">
                    <span>Más: notas de débito</span>
                    <MoneyDisplay amount={debitNotes} showColor={false} className="font-bold" />
                </div>
            )}
            {creditNotes !== 0 && (
                <div className="flex items-center justify-between pl-4">
                    <span>Menos: notas de crédito</span>
                    <MoneyDisplay amount={-Math.abs(creditNotes)} showColor={false} className="font-bold" />
                </div>
            )}
            {netBase !== undefined && (
                <div className="flex items-center justify-between border-t border-border/30 pt-1 text-xs font-bold uppercase text-foreground">
                    <span>Base neta afecta</span>
                    <MoneyDisplay amount={netBase} showColor={false} className="font-bold" />
                </div>
            )}
        </div>
    )
}
