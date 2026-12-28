import { toast } from 'sonner'

/** El documento se registró, pero no quedó unido al del SII: se avisa para revisarlo en el cuadre. */
export function warnIfFiscalLinkFailed(response: unknown): void {
    if (typeof response !== 'object' || response === null) return
    if ((response as { fiscal_link_failed?: boolean }).fiscal_link_failed !== true) return
    toast.warning('El documento se registró, pero no se pudo vincular con el del SII. Revíselo en el cuadre fiscal.')
}
