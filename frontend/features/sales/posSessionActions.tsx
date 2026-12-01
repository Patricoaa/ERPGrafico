import { createEntityActions } from '@/components/shared'
import type { POSSession } from './components/POSSessionsClientView'
import { Download, Eye, Lock } from "lucide-react"

export interface POSSessionActionsCtx {
    onOpen: (session: POSSession) => void
    /** Informe X (abierta) o Z (cerrada): el tipo lo decide el backend según el estado. */
    onDownloadReport: (session: POSSession) => void
    onCloseRegister: (session: POSSession) => void
    canClose: (session: POSSession) => boolean
}

export const posSessionActions = createEntityActions<
    POSSession,
    POSSessionActionsCtx
>((item, ctx) => {
    const isOpen = item.status === 'OPEN'

    return [
        {
            action: "view",
            icon: Eye,
            label: "Ver sesión",
            onClick: () => ctx.onOpen(item),
        },
        { separator: true },
        {
            action: "report",
            icon: Download,
            label: "Descargar reporte X",
            className: "text-info",
            onClick: () => ctx.onDownloadReport(item),
            visible: isOpen,
        },
        {
            action: "report",
            icon: Download,
            label: "Descargar reporte Z",
            className: "text-success-text",
            onClick: () => ctx.onDownloadReport(item),
            visible: !isOpen,
        },
        {
            action: "lock",
            icon: Lock,
            label: "Cerrar sesión de POS",
            className: "text-destructive",
            onClick: () => ctx.onCloseRegister(item),
            visible: isOpen,
            disabled: !ctx.canClose(item),
        },
    ]
})
