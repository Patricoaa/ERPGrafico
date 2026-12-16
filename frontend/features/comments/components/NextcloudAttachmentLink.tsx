"use client"

import { NextcloudFileLink } from "@/components/shared"

interface NextcloudAttachmentLinkProps {
    fileId: number
    name: string
}

/** Archivo de Nextcloud adjunto a un comentario: abrir localmente o en el navegador (ADR-0228). */
export function NextcloudAttachmentLink({ fileId, name }: NextcloudAttachmentLinkProps) {
    return <NextcloudFileLink fileId={fileId} name={name} />
}
