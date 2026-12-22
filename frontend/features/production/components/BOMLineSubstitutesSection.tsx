"use client"

import { useState } from "react"
import { useFieldArray, type Control, type FieldValues, type UseFormReturn } from "react-hook-form"
import { ChevronDown, ChevronRight, ChevronUp, Plus, Trash2 } from "lucide-react"
import { FormField } from "@/components/ui/form"
import { ProductSelector } from "@/components/selectors/ProductSelector"
import { Button } from "@/components/ui/button"
import { IconButton } from "@/components/shared"
import { cn } from "@/lib/utils"

const inputClass =
    "h-9 w-full bg-card border border-border/80 rounded-sm px-2 text-sm text-foreground focus:border-primary/40 focus:outline-none disabled:opacity-50"

/** Shape of one equivalent material inside a BOM line form (ADR-0237). */
export interface SubstituteFormValue {
    component: string
    component_name?: string
    component_code?: string
    quantity_factor: number
}

interface BOMLineSubstitutesSectionProps {
    /** `lines.<index>` of the host form; the list lives at `lines.<index>.substitutes`. */
    form: UseFormReturn<never>
    lineIndex: number
    /** Component ids already used in the BOM: the backend allows each only once. */
    excludeIds: string[]
    disabled?: boolean
}

/** Ordered list of equivalent materials of one BOM line. Position = priority (first = used first). */
export function BOMLineSubstitutesSection({ form, lineIndex, excludeIds, disabled }: BOMLineSubstitutesSectionProps) {
    const base = `lines.${lineIndex}.substitutes`
    const control = form.control as unknown as Control<FieldValues>
    const { fields, append, remove, move } = useFieldArray({ control, name: base })
    const [open, setOpen] = useState(fields.length > 0)
    const Chevron = open ? ChevronDown : ChevronRight

    return (
        <div className="px-3 pb-2">
            <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setOpen(v => !v)}
                className="h-control-xs gap-1 px-1 text-3xs font-black uppercase tracking-widest text-muted-foreground"
                aria-expanded={open}
            >
                <Chevron className="h-3 w-3" />
                Equivalentes ({fields.length})
            </Button>
            {open && (
                <div className="mt-2 space-y-2 border-l-2 border-border/60 pl-3">
                    {fields.length === 0 && (
                        <p className="text-xs text-muted-foreground">
                            Sin equivalentes: si falta este material, la fabricación no puede usar otro.
                        </p>
                    )}
                    {fields.map((item, i) => (
                        <div key={item.id} className="flex items-center gap-2">
                            <span className="w-5 text-center text-xs tabular-nums text-muted-foreground">{i + 1}</span>
                            <FormField
                                control={control}
                                name={`${base}.${i}.component`}
                                render={({ field, fieldState }) => (
                                    <ProductSelector
                                        productTypes={["STORABLE"]}
                                        shouldResolveVariants={false}
                                        context="purchase"
                                        value={String(field.value ?? "")}
                                        onChange={field.onChange}
                                        onSelect={p => {
                                            field.onChange(p.id.toString())
                                            form.setValue(`${base}.${i}.component_name` as never, p.name as never)
                                            form.setValue(
                                                `${base}.${i}.component_code` as never,
                                                (p.internal_code || p.code) as never,
                                            )
                                        }}
                                        excludeIds={excludeIds.filter(id => id !== field.value)}
                                        variant="inline"
                                        disabled={disabled}
                                        className={cn(inputClass, "flex-1 text-left", fieldState.error && "border-destructive/50")}
                                    />
                                )}
                            />
                            <FormField
                                control={control}
                                name={`${base}.${i}.quantity_factor`}
                                render={({ field, fieldState }) => (
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0.0001"
                                        aria-label="Factor de cantidad"
                                        title="Factor: multiplica la cantidad de la línea al usar este equivalente"
                                        disabled={disabled}
                                        {...field}
                                        className={cn(inputClass, "w-20 text-center tabular-nums", fieldState.error && "border-destructive/50")}
                                    />
                                )}
                            />
                            <IconButton
                                onClick={() => move(i, i - 1)}
                                disabled={disabled || i === 0}
                                className="h-control-sm w-7"
                                title="Subir prioridad"
                            >
                                <ChevronUp className="h-3.5 w-3.5" />
                            </IconButton>
                            <IconButton
                                onClick={() => move(i, i + 1)}
                                disabled={disabled || i === fields.length - 1}
                                className="h-control-sm w-7"
                                title="Bajar prioridad"
                            >
                                <ChevronDown className="h-3.5 w-3.5" />
                            </IconButton>
                            <IconButton
                                onClick={() => remove(i)}
                                disabled={disabled}
                                className="h-control-sm w-7 text-muted-foreground/40 hover:text-destructive"
                                title="Quitar equivalente"
                            >
                                <Trash2 className="h-3.5 w-3.5" />
                            </IconButton>
                        </div>
                    ))}
                    {!disabled && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => append({ component: "", quantity_factor: 1 })}
                            className="h-control-sm gap-1 px-1 text-xs font-medium text-primary"
                        >
                            <Plus className="h-3 w-3" />
                            Agregar equivalente
                        </Button>
                    )}
                </div>
            )}
        </div>
    )
}
