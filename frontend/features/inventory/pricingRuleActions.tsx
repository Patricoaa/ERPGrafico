import { createEntityActions, type StructuredAction } from '@/components/shared'
import type { PricingRule } from './hooks/usePricingRules'

export interface PricingRuleActionsCtx {
    onEdit: (item: PricingRule) => void
    /** Las reglas no se borran: se desactivan y reactivan (deletion-policy). */
    onToggleActive: (item: PricingRule) => void
}

export function pricingRuleActionItems(item: PricingRule, ctx: PricingRuleActionsCtx): StructuredAction[] {
    return [
        { action: "edit", onClick: () => ctx.onEdit(item) },
        item.active
            ? { action: "archive", label: "Desactivar", onClick: () => ctx.onToggleActive(item) }
            : { action: "restore", label: "Reactivar", onClick: () => ctx.onToggleActive(item) },
    ]
}

export const pricingRuleActions = createEntityActions<PricingRule, PricingRuleActionsCtx>(pricingRuleActionItems)
