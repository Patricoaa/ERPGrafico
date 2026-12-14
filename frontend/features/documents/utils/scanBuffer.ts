/**
 * Distingue un lector USB en modo teclado (ráfaga de teclas muy seguidas + Enter) del tecleo humano.
 * Puro y sin DOM: recibe la tecla y su timeStamp.
 */
const MODIFIER_KEYS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "AltGraph"])

export function createScanBuffer(opts: { maxGapMs?: number; minLength?: number } = {}) {
    const maxGapMs = opts.maxGapMs ?? 35
    const minLength = opts.minLength ?? 6
    let chars = ""
    let lastAt = Number.NEGATIVE_INFINITY

    const reset = () => {
        chars = ""
        lastAt = Number.NEGATIVE_INFINITY
    }

    const push = (key: string, timeStamp: number): string | null => {
        if (MODIFIER_KEYS.has(key)) return null
        const gap = timeStamp - lastAt
        if (key === "Enter") {
            const result = chars.length >= minLength && gap < maxGapMs ? chars : null
            reset()
            return result
        }
        if (key.length !== 1) {
            reset()
            return null
        }
        chars = gap < maxGapMs ? chars + key : key
        lastAt = timeStamp
        return null
    }

    /** Caracteres acumulados: 1 justo tras la primera tecla de una posible ráfaga. */
    const size = () => chars.length

    return { push, reset, size }
}
