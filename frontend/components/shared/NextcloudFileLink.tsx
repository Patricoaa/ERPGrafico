"use client"

import { ExternalLink, HardDrive } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { useNextcloudAccount, useNextcloudStatus, useOpenNextcloudFile } from "@/hooks/useNextcloud"
import { nextcloudFileUrl, type NextcloudOpenReason } from "@/hooks/nextcloudApi"
import { launchLocalLink } from "@/lib/nextcloud-open"

interface NextcloudFileLinkProps {
    fileId: number
    name: string
}

const REASON_MESSAGE: Record<NextcloudOpenReason, string> = {
    not_connected: "Conecta tu Nextcloud en tu perfil para abrir los archivos en tu equipo.",
    no_access: "Ese archivo no está compartido contigo en Nextcloud. Se abrió en el navegador.",
    revoked: "Tu conexión con Nextcloud ya no es válida. Vuelve a conectarla en tu perfil.",
    error: "No se pudo preparar la apertura local. Se abrió en el navegador.",
}

function openInBrowser(url: string) {
    window.open(url, "_blank", "noopener,noreferrer")
}

/**
 * Archivo de Nextcloud adjunto (ADR-0228): **Abrir localmente** (cliente de sync, si la persona
 * conectó su cuenta) y **Abrir en el navegador** siempre disponible. Sin conexión, el nombre abre la
 * web como antes. El navegador no sabe si el cliente está instalado o si la carpeta se sincroniza:
 * si no parece haberse abierto, se ofrece el navegador.
 */
export function NextcloudFileLink({ fileId, name }: NextcloudFileLinkProps) {
    const { baseUrl } = useNextcloudStatus()
    const { account } = useNextcloudAccount()
    const openLinks = useOpenNextcloudFile()
    const webUrl = nextcloudFileUrl(baseUrl, fileId)
    if (!webUrl) return <span className="text-2xs font-medium">{name}</span>

    const connected = account?.connected ?? false

    const openLocally = async () => {
        try {
            const links = await openLinks.mutateAsync(fileId)
            if (links.local_url) {
                launchLocalLink(links.local_url, () =>
                    toast.message("¿No se abrió tu cliente de Nextcloud?", {
                        description: "La carpeta puede no estar sincronizada en este equipo.",
                        action: { label: "Abrir en el navegador", onClick: () => openInBrowser(links.web_url) },
                    }),
                )
                return
            }
            openInBrowser(links.web_url)
            if (links.reason) toast.message(REASON_MESSAGE[links.reason])
        } catch {
            openInBrowser(webUrl)
            toast.error(REASON_MESSAGE.error)
        }
    }

    return (
        <span className="inline-flex min-w-0 items-center gap-1">
            {connected ? (
                <Button
                    type="button"
                    variant="link"
                    size="sm"
                    disabled={openLinks.isPending}
                    onClick={() => void openLocally()}
                    title="Abrir en tu equipo con el cliente de Nextcloud"
                    className="h-auto min-w-0 cursor-pointer p-0 text-left text-2xs font-medium whitespace-normal"
                >
                    {name}
                </Button>
            ) : (
                <a
                    href={webUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-w-0 cursor-pointer text-left text-2xs font-medium text-primary underline-offset-2 hover:underline"
                >
                    {name}
                </a>
            )}
            {connected ? (
                <Button type="button" variant="ghost" size="icon" asChild className="size-control-xs shrink-0 text-muted-foreground">
                    <a href={webUrl} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${name} en el navegador`} title="Abrir en el navegador">
                        <ExternalLink aria-hidden className="size-3" />
                    </a>
                </Button>
            ) : (
                <Button type="button" variant="ghost" size="icon" asChild className="size-control-xs shrink-0 text-muted-foreground">
                    <a href="/profile/account/preferences" aria-label="Conectar Nextcloud para abrir archivos en tu equipo" title="Conectar Nextcloud para abrir en tu equipo">
                        <HardDrive aria-hidden className="size-3" />
                    </a>
                </Button>
            )}
        </span>
    )
}
