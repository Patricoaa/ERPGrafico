"use client"

import { useNextcloudStatus } from "@/hooks/useNextcloud"
import { nextcloudFileUrl } from "@/hooks/nextcloudApi"

interface NextcloudAttachmentLinkProps {
    fileId: number
    name: string
}

/**
 * Enlace a un archivo de Nextcloud adjunto a un comentario (ADR-0227). Abre `<servidor>/f/<fileid>`
 * en otra pestaña: la persona, ya conectada a su Nextcloud, llega al archivo (y puede usar «Abrir
 * localmente»). Sin integración activa se muestra solo el nombre.
 */
export function NextcloudAttachmentLink({ fileId, name }: NextcloudAttachmentLinkProps) {
    const { baseUrl } = useNextcloudStatus()
    const url = nextcloudFileUrl(baseUrl, fileId)
    if (!url) return <span className="text-2xs font-medium">{name}</span>
    return (
        <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="cursor-pointer text-left text-2xs font-medium text-primary underline-offset-2 hover:underline"
        >
            {name}
        </a>
    )
}
