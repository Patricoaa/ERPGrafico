"use client"

import { Button } from "@/components/ui/button"
import { useDocumentLink } from "@/hooks/useNavigator"
import { isNavigable } from "@/lib/document-navigation"

interface EntityAttachmentLinkProps {
    label: string
    id: number
    display: string
}

/**
 * Enlace a la ficha de una entidad adjunta a un comentario (ADR-0226). Hace lo mismo que
 * `DocumentRefLink` de `@/features/documents`, pero sin importar esa feature: `documents` ya
 * importa `comments` (DocumentSheet) y el ciclo lo prohíbe `import-cycles.contract` (ADR-0180).
 */
export function EntityAttachmentLink({ label, id, display }: EntityAttachmentLinkProps) {
    const linkTo = useDocumentLink()
    if (!isNavigable(label)) return <span className="text-2xs font-medium">{display}</span>
    return (
        <Button asChild variant="link" size="sm" className="h-auto cursor-pointer p-0 text-left text-2xs font-medium whitespace-normal">
            <a {...linkTo({ label, id, display })}>{display}</a>
        </Button>
    )
}
