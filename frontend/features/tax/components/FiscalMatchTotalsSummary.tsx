import { MoneyDisplay, WorkbenchStat } from "@/components/shared"
import { formatMoney } from "@/lib/money"
import type { FiscalMatchOutcome, PartOutcome } from "../hooks/fiscalMatchOutcome"
import type { FiscalMatchDetail } from "../types/fiscalMatch"

function Comparison({ amount, expected }: Pick<PartOutcome, "amount" | "expected">) {
    if (expected === null) return null
    const diff = expected - (amount ?? 0)
    if (diff === 0) return <span className="text-2xs text-success-text">Cuadra</span>
    return <span className="text-2xs text-warning-text">{`${diff > 0 ? "Faltan" : "Sobran"} ${formatMoney(Math.abs(diff))}`}</span>
}

/**
 * Montos de cada parte como quedarían al guardar. TUU se compara con los cobros que deben pasar por el
 * terminal, no con el total del documento: en un pago mixto son montos distintos.
 */
export function FiscalMatchTotalsSummary({ group, outcome }: { group: FiscalMatchDetail; outcome: FiscalMatchOutcome }) {
    const { erp, tuu, rcv } = outcome.parts
    const partial = tuu.expected !== null && tuu.expected !== erp.amount
    const value = (part: PartOutcome) => (part.amount === null ? "—" : <MoneyDisplay amount={part.amount} currency="CLP" showColor={false} className="font-bold" />)
    return (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2" aria-live="polite">
            <WorkbenchStat label="ERP" value={value(erp)} />
            {group.direction === "sale" && (
                <WorkbenchStat label={partial ? `TUU · se esperan ${formatMoney(tuu.expected ?? 0)}` : "TUU"} value={value(tuu)} hint={<Comparison {...tuu} />} />
            )}
            <WorkbenchStat label="SII" value={value(rcv)} hint={<Comparison {...rcv} />} />
        </div>
    )
}
