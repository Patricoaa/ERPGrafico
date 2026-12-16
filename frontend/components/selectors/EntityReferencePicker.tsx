"use client"

import { useState, type ReactNode } from "react"
import { useDebounce } from "@/hooks/useDebounce"
import { useUniversalSearch } from "@/hooks/useUniversalSearch"
import type { SearchResult } from "@/hooks/searchApi"
import { DynamicIcon, SearchablePopover, SelectorItem } from "@/components/shared"

/** Entidad elegida: mismo par `label` + `id` que `DocumentRef` (ADR-0080) más el texto con que se mostrará. */
export interface EntityReference {
    label: string
    id: number
    display: string
}

interface EntityReferencePickerProps {
    onPick: (reference: EntityReference) => void
    /** Disparador del popover. Puede ser un ancla invisible si el menú que lo abre vive en otra parte. */
    trigger: ReactNode
    /** Con `open` el padre controla el popover (p. ej. un ítem de menú lo abre). */
    open?: boolean
    onOpenChange?: (open: boolean) => void
    /** Solo estos tipos (`app.model`). Sin él, todos los que el usuario puede ver. */
    allowedLabels?: readonly string[]
    placeholder?: string
    /** Clases del contenido; por defecto mide lo que el disparador (poco útil con un ancla de 24px). */
    className?: string
}

/**
 * Elige cualquier entidad del ERP con la búsqueda universal (ADR-0226, fuente `entity`).
 * Solo devuelve la referencia: no guarda nada ni abre la entidad.
 */
export function EntityReferencePicker({
    onPick,
    trigger,
    open: controlledOpen,
    onOpenChange,
    allowedLabels,
    placeholder = "Buscar factura, OT, contacto…",
    className,
}: EntityReferencePickerProps) {
    const [internalOpen, setInternalOpen] = useState(false)
    const [term, setTerm] = useState("")
    const debounced = useDebounce(term, 300)
    const { results, isLoading } = useUniversalSearch(debounced)
    const open = controlledOpen ?? internalOpen
    const items = allowedLabels ? results.filter((r) => allowedLabels.includes(r.label)) : results

    const setOpen = (next: boolean) => {
        if (controlledOpen === undefined) setInternalOpen(next)
        onOpenChange?.(next)
        if (!next) setTerm("")
    }

    const handleSelect = (result: SearchResult) => {
        onPick({ label: result.label, id: result.id, display: result.display })
        setOpen(false)
    }

    return (
        <SearchablePopover
            open={open}
            onOpenChange={setOpen}
            trigger={trigger}
            searchValue={term}
            onSearchChange={setTerm}
            searchPlaceholder={placeholder}
            items={items}
            isLoading={isLoading}
            getId={(result) => `${result.label}-${result.id}`}
            onSelect={handleSelect}
            className={className}
            emptyTitle={term ? "Sin resultados" : "Escriba para buscar"}
            renderItem={(result) => (
                <SelectorItem
                    icon={result.icon ? <DynamicIcon name={result.icon} className="h-3.5 w-3.5 text-muted-foreground" /> : undefined}
                    title={result.display}
                    subtitle={result.subtitle ?? undefined}
                    badge={result.title}
                />
            )}
        />
    )
}
