"use client"

import { Section } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { useOptionalGlobalModalActions } from "@/components/providers/GlobalModalProvider"

interface VariantSharedPanelProps {
    templateId: number
    /** Qué se comparte en este tab, p. ej. «La categoría y el tipo». */
    what: string
}

/** ADR-0238: en una variante, los datos compartidos se ven pero se editan en la plantilla. */
export function VariantSharedPanel({ templateId, what }: VariantSharedPanelProps) {
    const modals = useOptionalGlobalModalActions()
    return (
        <Section.Note>
            {what} se definen en la plantilla y valen para todas sus variantes.
            {modals && (
                <Button type="button" variant="link" size="sm" onClick={() => modals.openEntity("inventory.product", templateId)}>
                    Abrir plantilla
                </Button>
            )}
        </Section.Note>
    )
}
