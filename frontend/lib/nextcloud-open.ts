/** Cuánto esperamos a que el sistema pase el foco al cliente de sync antes de ofrecer el navegador. */
export const LOCAL_OPEN_GRACE_MS = 2500

/**
 * Lanza un enlace `nc://` y avisa si parece que no se abrió ninguna aplicación (ADR-0228).
 *
 * El navegador no dice si el protocolo está registrado ni si la carpeta está sincronizada. Cuando
 * sí lo abre, la página pierde el foco (el aviso de permiso o el cliente de escritorio); si en
 * `graceMs` sigue visible y con el foco, se asume que no pasó nada. Es una heurística, no una
 * garantía: por eso «Abrir en el navegador» está siempre a un clic.
 */
export function launchLocalLink(url: string, onNotOpened: () => void, graceMs = LOCAL_OPEN_GRACE_MS): void {
    let handedOff = false
    const markHandedOff = () => { handedOff = true }
    const onVisibility = () => { if (document.hidden) handedOff = true }

    window.addEventListener("blur", markHandedOff)
    document.addEventListener("visibilitychange", onVisibility)

    const anchor = document.createElement("a")
    anchor.href = url
    anchor.rel = "noopener"
    anchor.style.display = "none"
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()

    window.setTimeout(() => {
        window.removeEventListener("blur", markHandedOff)
        document.removeEventListener("visibilitychange", onVisibility)
        if (!handedOff) onNotOpened()
    }, graceMs)
}
