"use client"

import { formatCurrency } from "@/lib/money"
import { CardRowWithRail, GlyphConfigure } from "@/components/shared"
import { Button } from "@/components/ui/button"
import type { FulfillmentMode } from "@/lib/manufacturing-mode"
import type { ManufacturableLine } from "../../utils/mfgLine"

interface MfgLineCardProps {
    line: ManufacturableLine
    /** How the line will be fulfilled with its current configuration (ADR-0204). */
    mode: FulfillmentMode
    /** The product allows immediate fulfillment: configuring is optional. */
    allowsQuick: boolean
    onConfigure: () => void
    /** Drop the line's stages so it is delivered on the spot again. */
    onResetToQuick: () => void
}

const MODE_LABEL: Record<FulfillmentMode, string> = {
    QUICK: "Entrega inmediata",
    WORKSHOP: "Taller",
}

export function MfgLineCard({ line, mode, allowsQuick, onConfigure, onResetToQuick }: MfgLineCardProps) {
    const hasConfig = !!line.manufacturing_data
    const code = line.internal_code ?? line.code ?? ""
    const name = line.product_name ?? line.description
    const qty = line.qty ?? line.quantity ?? 0
    const total = line.total_gross ?? 0
    // A quick line needs nothing; a workshop line must be configured.
    const ready = mode === "QUICK" || hasConfig

    const ariaLabel = `${hasConfig ? "Editar" : "Configurar"} fabricación de ${name}. ${MODE_LABEL[mode]}. ${ready ? "Listo." : "Pendiente de configuración."}`

    return (
        <div className="flex flex-col gap-1">
            <CardRowWithRail
                role="button"
                aria-label={ariaLabel}
                code={code}
                title={name}
                caption={`${qty} und · ${MODE_LABEL[mode]}`}
                amount={formatCurrency(total)}
                glyph={<GlyphConfigure />}
                railTone={ready ? "success" : "warning"}
                onClick={onConfigure}
            />
            {allowsQuick && mode === "WORKSHOP" && (
                <Button type="button" variant="link" size="sm" className="self-end h-auto p-0 text-xs" onClick={onResetToQuick}>
                    Volver a entrega inmediata
                </Button>
            )}
        </div>
    )
}
