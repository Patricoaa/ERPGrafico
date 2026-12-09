"use client"

import { formatCurrency } from "@/lib/money"
import { CircleAlert, CircleCheck } from "lucide-react"
import { CardRowWithRail } from "@/components/shared"
import { Button } from "@/components/ui/button"
import type { FulfillmentMode } from "@/lib/manufacturing-mode"
import type { ManufacturableLine } from "../../utils/mfgLine"

interface MfgLineCardProps {
    line: ManufacturableLine
    /** How the line will be fulfilled with its current configuration (ADR-0204). */
    mode: FulfillmentMode
    /** Where the line goes without specs of its own, when not the workshop: configuring is optional. */
    fallback: Exclude<FulfillmentMode, "WORKSHOP"> | null
    onConfigure: () => void
    /** Drop the line's specs so it goes back to `fallback`. */
    onReset: () => void
}

const MODE_LABEL: Record<FulfillmentMode, string> = {
    QUICK: "Entrega inmediata",
    WORKSHOP: "Taller",
    STOCK: "Desde stock",
}

const RESET_LABEL: Record<Exclude<FulfillmentMode, "WORKSHOP">, string> = {
    QUICK: "Volver a entrega inmediata",
    STOCK: "Volver a despacho desde stock",
}

export function MfgLineCard({ line, mode, fallback, onConfigure, onReset }: MfgLineCardProps) {
    const hasConfig = !!line.manufacturing_data
    const code = line.internal_code ?? line.code ?? ""
    const name = line.product_name ?? line.description
    const qty = line.qty ?? line.quantity ?? 0
    const total = line.total_gross ?? 0
    // Quick and stock lines need nothing; a workshop line must be configured.
    const ready = mode !== "WORKSHOP" || hasConfig

    const ariaLabel = `${hasConfig ? "Editar" : "Configurar"} fabricación de ${name}. ${MODE_LABEL[mode]}. ${ready ? "Listo." : "Pendiente de configuración."}`

    return (
        <div className="flex flex-col gap-1">
            <CardRowWithRail
                role="button"
                aria-label={ariaLabel}
                code={code}
                title={name}
                caption={`${qty} und · ${MODE_LABEL[mode]}${ready ? "" : " · Falta configurar"}`}
                amount={formatCurrency(total)}
                // One state carrier: the rail (the card itself opens the configuration).
                railTone={ready ? "success" : "destructive"}
                railIcon={ready
                    ? <CircleCheck className="h-5 w-5" aria-hidden />
                    : <CircleAlert className="h-5 w-5" aria-hidden />}
                onClick={onConfigure}
            />
            {fallback && mode === "WORKSHOP" && (
                <Button type="button" variant="link" size="sm" className="self-end h-auto p-0 text-xs" onClick={onReset}>
                    {RESET_LABEL[fallback]}
                </Button>
            )}
        </div>
    )
}
