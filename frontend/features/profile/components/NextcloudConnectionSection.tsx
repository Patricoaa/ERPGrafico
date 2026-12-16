"use client"

import { useState } from "react"
import { Cloud } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ActionConfirmModal, Section, SubmitButton } from "@/components/shared"
import { useNextcloudAccount, useNextcloudStatus } from "@/hooks/useNextcloud"
import { formatPlainDate } from "@/lib/utils"

/**
 * Perfil → Preferencias → «Mi Nextcloud» (ADR-0228). Se conecta una sola vez con el Login Flow v2:
 * la persona concede el acceso en Nextcloud y el ERP guarda la credencial cifrada. Sirve para abrir
 * los archivos adjuntos directo en su cliente de sync. No toca la sesión del cliente de escritorio.
 */
export function NextcloudConnectionSection() {
    const { enabled } = useNextcloudStatus()
    const { account, startConnect, isStarting, isWaiting, cancelWaiting, disconnect, isDisconnecting } = useNextcloudAccount()
    const [confirmOpen, setConfirmOpen] = useState(false)
    if (!enabled) return null

    const connect = async () => {
        // La pestaña se abre antes del await: después de él el navegador ya no la considera un gesto.
        const tab = window.open("", "_blank")
        if (tab) tab.opener = null
        try {
            const { login_url: loginUrl } = await startConnect()
            if (tab) tab.location.href = loginUrl
            else window.location.assign(loginUrl)
        } catch {
            tab?.close()
        }
    }

    const connected = account?.connected ?? false

    return (
        <Section
            title="Mi Nextcloud"
            description="Conéctalo una vez para abrir los archivos adjuntos directo en tu cliente de sincronización."
            icon={Cloud}
        >
            {connected ? (
                <Section.Row
                    title={`Conectado como ${account?.login_name}`}
                    description={
                        account?.last_used_at
                            ? `Último uso: ${formatPlainDate(account.last_used_at)}. Puedes revocarlo también en Nextcloud, en Seguridad.`
                            : "Puedes revocarlo también en Nextcloud, en Seguridad."
                    }
                    actions={(
                        <Button type="button" variant="outline" size="sm" disabled={isDisconnecting} onClick={() => setConfirmOpen(true)}>
                            Desconectar
                        </Button>
                    )}
                />
            ) : isWaiting ? (
                <Section.Row
                    title="Esperando tu autorización"
                    description="Concede el acceso en la pestaña de Nextcloud que se abrió. Esta pantalla se actualiza sola."
                    actions={<Button type="button" variant="ghost" size="sm" onClick={cancelWaiting}>Cancelar</Button>}
                />
            ) : (
                <Section.Row
                    title="Conectar mi Nextcloud"
                    description="Se abrirá Nextcloud para que autorices al ERP. No compartes tu contraseña con el ERP."
                    actions={<SubmitButton type="button" size="sm" loading={isStarting} onClick={() => void connect()}>Conectar</SubmitButton>}
                />
            )}
            <ActionConfirmModal
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                title="Desconectar Nextcloud"
                description="El ERP dejará de poder abrir tus archivos en tu equipo y se borrará su acceso en Nextcloud. Tu cliente de sincronización no se ve afectado."
                confirmText="Desconectar"
                variant="destructive"
                onConfirm={async () => {
                    await disconnect()
                    setConfirmOpen(false)
                }}
            />
        </Section>
    )
}
