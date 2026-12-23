"use client"

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { QuantityDisplay } from '@/components/shared'
import { cn } from '@/lib/utils'
import type { WorkOrderMaterialOption } from '../../types'

interface MaterialEquivalentSelectorProps {
  options: WorkOrderMaterialOption[]
  disabled?: boolean
  onChange: (componentId: number) => void
}

/** Lets the operator pick which material of a BOM line the OT uses (primary or equivalent). */
export function MaterialEquivalentSelector({ options, disabled, onChange }: MaterialEquivalentSelectorProps) {
  const current = options.find((o) => o.is_current)
  return (
    <Select
      value={current ? String(current.component_id) : undefined}
      onValueChange={(value) => onChange(Number(value))}
      disabled={disabled}
    >
      <SelectTrigger size="sm" className="h-control-xs w-full max-w-72 text-xs" aria-label="Material equivalente">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.component_id} value={String(o.component_id)}>
            <span className="flex flex-col">
              <span>{o.component_name}{o.is_primary ? ' · principal' : ''}</span>
              <span className={cn('text-xs', o.available >= o.quantity ? 'text-muted-foreground' : 'text-destructive')}>
                Necesita <QuantityDisplay value={o.quantity} uom={o.uom_name} decimals={2} /> · disponible <QuantityDisplay value={o.available} uom={o.uom_name} decimals={2} />
              </span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
