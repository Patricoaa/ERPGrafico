// ADR-0151: el precio de un ajuste se tipea en bruto; el neto mostrado sale del bruto.

import { netFromGross } from "@/lib/vat"

export interface RulePriceFields {
    net: string
    gross: string
}

const EMPTY: RulePriceFields = { net: "", gross: "" }

export function rulePriceFromGross(value: string, multiplier: number): RulePriceFields {
    const parsed = parseFloat(value)
    if (!value || Number.isNaN(parsed)) return EMPTY
    const gross = Math.round(parsed)
    return { gross: String(gross), net: String(netFromGross(gross, multiplier)) }
}
