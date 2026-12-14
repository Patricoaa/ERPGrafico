import type { ReconciledRow } from "../entity-view/reconciledMatch.entity"
import type { BankStatementLine } from "../types"
import type { ReconciledGroup } from "./reconciledGroups"

const DIFFERENCE_LABELS: Record<string, string> = {
    COMMISSION: "Comisión",
    TAX: "Impuesto",
    ROUNDING: "Redondeo",
    OTHER: "Ajuste de diferencia",
}

const signed = (line: BankStatementLine) => Number(line.credit) - Number(line.debit)

const lineCell = (line: BankStatementLine) => ({ primary: line.description, secondary: line.reference || `Línea ${line.line_number}` })

const child = (row: Pick<ReconciledRow, "key" | "party" | "amount" | "direction" | "target">, line: ReconciledRow["line"] = null, date: string | null = null): ReconciledRow => ({
    ...row,
    line,
    date,
    lineId: null,
    pending: false,
    difference: null,
    state: null,
    children: [],
})

/** Tree rows of the reconciled view: one root per group, its parts as children when there is more than one. */
export function buildReconciledRows(groups: ReconciledGroup[]): ReconciledRow[] {
    return groups.map(({ key, group, lines }) => {
        const [first] = lines
        const total = lines.reduce((sum, line) => sum + signed(line), 0)
        const direction = total >= 0 ? "inflow" : "outflow"
        const difference = Number(group?.difference_amount ?? 0)
        const adjusted = Math.abs(difference) > 0.01
        const pending = first.reconciliation_status === "MATCHED"

        const movements = (group?.movements ?? []).map((m) => child({
            key: `${key}-movement-${m.id}`,
            party: {
                primary: m.display_id || `${m.movement_type_display || "Movimiento"} #${m.id}`,
                secondary: m.notes || m.reference || m.movement_type_display || "Sin concepto",
            },
            amount: Math.abs(Number(m.amount)),
            direction,
            target: { type: "payment", id: m.id },
        }))
        const batches = (group?.batches ?? []).map((b) => child({
            key: `${key}-batch-${b.id}`,
            party: { primary: b.display_id || `Lote #${b.id}`, secondary: b.terminal_name || "Terminal de cobro" },
            amount: Math.abs(Number(b.net_amount)),
            direction,
            target: { type: "terminal_batch", id: b.id },
        }))
        const parts = [...movements, ...batches]
        const head = parts[0]

        const extraLines = lines.length > 1
            ? lines.map((line) => child(
                { key: `${key}-line-${line.id}`, party: { primary: "Línea de cartola", secondary: `Línea ${line.line_number}` }, amount: Math.abs(signed(line)), direction: signed(line) >= 0 ? "inflow" : "outflow", target: null },
                lineCell(line),
                line.transaction_date,
            ))
            : []
        const differenceRow = adjusted
            ? [child({
                key: `${key}-difference`,
                party: { primary: DIFFERENCE_LABELS[group?.difference_type ?? "OTHER"] ?? group?.difference_type_display ?? "Ajuste de diferencia", secondary: "Ajuste automático de diferencia" },
                amount: Math.abs(difference),
                direction: "neutral",
                target: group?.difference_journal_entry ? { type: "journal_entry", id: group.difference_journal_entry } : null,
            })]
            : []

        const children = [...extraLines, ...parts, ...differenceRow]
        // A single movement and nothing else: the root row says it all and opens it.
        const flat = children.length <= 1

        return {
            key,
            lineId: first.id,
            pending,
            date: first.transaction_date,
            line: lines.length > 1 ? { primary: `${lines.length} líneas de cartola`, secondary: first.description } : lineCell(first),
            party: head
                ? { primary: parts.length > 1 ? `${head.party.primary} y ${parts.length - 1} más` : head.party.primary, secondary: head.party.secondary }
                : { primary: "Sin movimientos", secondary: "Sin grupo de conciliación" },
            amount: Math.abs(total),
            direction,
            difference: adjusted ? difference : 0,
            state: pending
                ? { status: "PENDING", label: "Por confirmar", intent: "warning" }
                : adjusted
                ? { status: "ADJUSTED", label: "Con ajuste", intent: "warning" }
                : { status: "SQUARED", label: "Cuadrado", intent: "success" },
            target: flat ? head?.target ?? null : null,
            children: flat ? [] : children,
        }
    })
}
