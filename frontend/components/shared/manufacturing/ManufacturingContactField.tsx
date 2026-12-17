"use client"

import { lazy, Suspense } from "react"
import { User, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { LabeledContainer } from "../LabeledContainer"
import type { Contact } from "@/types/entities"

// `shared` no importa `selectors` en ejecución: el selector se carga bajo demanda.
const AdvancedContactSelector = lazy(() =>
  import("@/components/selectors/AdvancedContactSelector").then((m) => ({ default: m.AdvancedContactSelector })),
)

export interface ManufacturingContact {
  id: number
  name: string
  tax_id?: string | null
}

interface ManufacturingContactFieldProps {
  value: ManufacturingContact | null
  onChange: (next: ManufacturingContact | null) => void
  disabled?: boolean
}

const LABEL = "Contacto relacionado"

export function ManufacturingContactField({ value, onChange, disabled }: ManufacturingContactFieldProps) {
  // typography-allow: meta - clear button
  const clearButton = (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="Quitar contacto"
      className="h-5 w-5 text-muted-foreground hover:text-destructive shrink-0"
      onClick={() => onChange(null)}
    >
      <X className="h-3.5 w-3.5" />
    </Button>
  )

  // Without a value the selector brings its own frame and label: wrapping it would draw two.
  if (!value) {
    return (
      <Suspense fallback={<LabeledContainer label={LABEL}><span className="text-sm text-muted-foreground">Cargando…</span></LabeledContainer>}>
        <AdvancedContactSelector
          label={LABEL}
          onSelectContact={(c: Contact) => onChange({ id: c.id, name: c.name, tax_id: c.tax_id ?? null })}
          onChange={() => { }}
          placeholder="Buscar contacto…"
          disabled={disabled}
        />
      </Suspense>
    )
  }

  return (
    <LabeledContainer label={LABEL}>
      <div className="flex items-center justify-between w-full h-6">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <User className="h-3.5 w-3.5 text-primary shrink-0" />
          <span className="text-sm text-foreground truncate">{value.name}</span>
          {value.tax_id && <span className="text-xs text-muted-foreground shrink-0 hidden sm:inline font-mono">[{value.tax_id}]</span>}
        </div>
        {!disabled && clearButton}
      </div>
    </LabeledContainer>
  )
}
