"use client"

import { useId, useState } from "react"
import { Check, Lock, X } from "lucide-react"
import { DataCell } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { VariantAttribute } from "../../utils/variantDraft"

/** Desde cuántos valores la lista se filtra con lo que se escribe. */
const FILTER_FROM = 12

interface AttributeValueSelectorProps {
    attribute: VariantAttribute
    selected: number[]
    /** Valores que usa alguna variante: no se pueden quitar. */
    locked: ReadonlySet<number>
    onChange: (values: number[]) => void
    onCreate: (value: string) => void
    onRemove?: () => void
    error?: string
    disabled?: boolean
}

/** Valores de un atributo a la vista, para marcarlos con un clic o crear otro. */
export function AttributeValueSelector({ attribute, selected, locked, onChange, onCreate, onRemove, error, disabled }: AttributeValueSelectorProps) {
    const id = useId()
    const [typed, setTyped] = useState("")
    const values = attribute.values ?? []
    const query = typed.trim().toLocaleLowerCase("es")
    const shown = values.length >= FILTER_FROM && query ? values.filter((v) => v.value.toLocaleLowerCase("es").includes(query)) : values

    const add = () => {
        if (!query) return
        const known = values.find((v) => v.value.toLocaleLowerCase("es") === query)
        if (!known) onCreate(typed.trim())
        else if (!selected.includes(known.id)) onChange([...selected, known.id])
        setTyped("")
    }

    return (
        <section className="space-y-2" aria-labelledby={id}>
            <div className="flex min-h-control-sm items-center justify-between gap-2">
                <h3 id={id} className="text-sm font-semibold">{attribute.name}</h3>
                {onRemove && <DataCell.Action icon={X} title={`Quitar ${attribute.name}`} onClick={onRemove} disabled={disabled} />}
            </div>
            {shown.length > 0 && (
                <ToggleGroup
                    type="multiple"
                    variant="outline"
                    aria-labelledby={id}
                    className="flex-wrap justify-start gap-1.5"
                    value={selected.map(String)}
                    // Con el filtro activo, lo elegido que no se ve sigue elegido.
                    onValueChange={(next) => onChange(values.map((v) => v.id).filter((v) => next.includes(String(v))))}
                    disabled={disabled}
                >
                    {shown.map((v) => {
                        const isLocked = locked.has(v.id) && selected.includes(v.id)
                        const Icon = isLocked ? Lock : selected.includes(v.id) ? Check : null
                        return (
                            <ToggleGroupItem
                                key={v.id}
                                value={String(v.id)}
                                disabled={disabled || isLocked}
                                aria-label={isLocked ? `${v.value}, en uso` : v.value}
                                className="h-control-sm gap-1.5 px-3 data-[state=on]:cursor-pointer data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                            >
                                {Icon && <Icon className="h-3 w-3" aria-hidden />}
                                {v.value}
                            </ToggleGroupItem>
                        )
                    })}
                </ToggleGroup>
            )}
            <div className="flex gap-2">
                <Input
                    aria-label={`Otro valor de ${attribute.name}`}
                    placeholder={values.length >= FILTER_FROM ? "Buscar o crear" : "Otro valor"}
                    className="h-control-sm"
                    value={typed}
                    disabled={disabled}
                    onChange={(e) => setTyped(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key !== "Enter") return
                        e.preventDefault()
                        add()
                    }}
                />
                <Button type="button" variant="outline" size="sm" onClick={add} disabled={disabled || !query}>Agregar</Button>
            </div>
            {error && <p role="alert" className="text-xs font-medium text-destructive">{error}</p>}
        </section>
    )
}
