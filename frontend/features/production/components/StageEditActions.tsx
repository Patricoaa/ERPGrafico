"use client"

import { Check, X } from "lucide-react"
import { Button } from "@/components/ui/button"

/** Cancel and save of a stage being edited in place; submits the step's `wizard-edit-form`. */
export function StageEditActions({ saving, onCancel }: { saving: boolean; onCancel: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <Button type="button" variant="outline" size="sm" className="gap-1.5 h-control-sm text-xs" onClick={onCancel}>
        <X className="h-3.5 w-3.5" />Cancelar
      </Button>
      <Button type="submit" form="wizard-edit-form" size="sm" disabled={saving} className="gap-1.5 h-control-sm text-xs">
        <Check className="h-3.5 w-3.5" />{saving ? "Guardando..." : "Guardar cambios"}
      </Button>
    </div>
  )
}
