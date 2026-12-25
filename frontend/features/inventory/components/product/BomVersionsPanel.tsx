"use client"

import { ChevronDown, Pencil, Plus, Trash2 } from "lucide-react"
import { DataCell, MoneyDisplay } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import type { BOM } from "@/features/production"

interface BomVersionsPanelProps {
    name: string
    versions: BOM[]
    disabled?: boolean
    onActivate: (bom: BOM) => void
    onEdit: (bom: BOM) => void
    onDelete: (bom: BOM) => void
    onCreate: () => void
}

/** Versiones de la LdM de una fila: elegir la vigente, editar, borrar o crear otra. */
export function BomVersionsPanel({ name, versions, disabled, onActivate, onEdit, onDelete, onCreate }: BomVersionsPanelProps) {
    const current = versions.find((v) => v.active)
    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button type="button" variant="ghost" size="sm" aria-label={`Versiones de la LdM de ${name}`} onClick={(e) => e.stopPropagation()}>
                    {versions.length === 1 ? "1 versión" : `${versions.length} versiones`}<ChevronDown className="ml-1 h-3.5 w-3.5" aria-hidden />
                </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-96 space-y-2 p-3" onClick={(e) => e.stopPropagation()}>
                <RadioGroup
                    value={current?.id !== undefined ? String(current.id) : ""}
                    onValueChange={(id) => { const bom = versions.find((v) => String(v.id) === id); if (bom) onActivate(bom) }}
                    aria-label={`Versión vigente de ${name}`}
                    disabled={disabled}
                >
                    {versions.map((bom) => (
                        <div key={bom.id} className="flex items-center gap-2">
                            <RadioGroupItem value={String(bom.id)} id={`bom-${bom.id}`} aria-label={`Vigente: ${bom.name}`} />
                            <label htmlFor={`bom-${bom.id}`} className="min-w-0 flex-1 cursor-pointer text-sm">
                                <span className="block truncate font-medium">{bom.name}</span>
                                <span className="text-xs text-muted-foreground">
                                    {bom.lines_count ?? 0} comp. · <MoneyDisplay amount={bom.total_cost ?? 0} inline />
                                </span>
                            </label>
                            <DataCell.Action icon={Pencil} title={`Editar ${bom.name}`} disabled={disabled} onClick={() => onEdit(bom)} />
                            {!bom.active && <DataCell.Action icon={Trash2} title={`Borrar ${bom.name}`} disabled={disabled} onClick={() => onDelete(bom)} />}
                        </div>
                    ))}
                </RadioGroup>
                <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={onCreate}><Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden />Nueva versión</Button>
            </PopoverContent>
        </Popover>
    )
}
