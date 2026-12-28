import { format, isValid, parseISO } from "date-fns"

/** Vista `ledger` de la ficha de cuenta (ADR-0259): abre en Libro Mayor, con período opcional. */
const LEDGER_VIEW = /^ledger(?::(\d{4}-\d{2}-\d{2}):(\d{4}-\d{2}-\d{2}))?$/

export interface LedgerRange {
    from: Date
    to: Date
}

/** `ledger:2026-01-01:2026-12-28`; sin rango completo, `ledger` (la ficha usa el mes en curso). */
export function ledgerView(range?: { from?: Date; to?: Date }): string {
    if (!range?.from || !range.to) return "ledger"
    return `ledger:${format(range.from, "yyyy-MM-dd")}:${format(range.to, "yyyy-MM-dd")}`
}

/** `null` si la vista no es el libro mayor; `range` queda sin definir si falta o no es válido. */
export function parseLedgerView(view: string | undefined): { range?: LedgerRange } | null {
    const match = LEDGER_VIEW.exec(view ?? "")
    if (!match) return null
    if (!match[1] || !match[2]) return {}
    const range = { from: parseISO(match[1]), to: parseISO(match[2]) }
    return isValid(range.from) && isValid(range.to) && range.from <= range.to ? { range } : {}
}
