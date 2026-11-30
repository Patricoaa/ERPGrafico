import { DOMAIN_CONCEPTS } from "@/lib/entity-registry"

/**
 * Códigos de escaneo de documentos internos (Code 128 o QR leídos por lector USB en modo teclado).
 *
 * Formato: `ERP` + código de tipo + id (pk), solo `[A-Z0-9]`, p. ej. `ERPOV42`, `ERPOT1234`.
 * Sin símbolos: los lectores emulan teclado US y en distribución ES/LatAm los símbolos llegan cambiados.
 * Espejo backend: `core/scan_codes.py`.
 */
export const SCAN_PREFIX = "ERP"

/** Código de tipo → label de entidad. Agregar un tipo = una entrada aquí + su drawer en ENTITY_DRAWERS. */
export const SCANNABLE_DOCUMENTS: Readonly<Record<string, string>> = Object.freeze({
    [DOMAIN_CONCEPTS.ov.code]: DOMAIN_CONCEPTS.ov.entityKey,
    [DOMAIN_CONCEPTS.ot.code]: DOMAIN_CONCEPTS.ot.entityKey,
})

const SCAN_PATTERN = new RegExp(`^${SCAN_PREFIX}([A-Z]+?)(\\d+)$`)

// Del más largo al más corto: un código no se confunde con otro que sea su prefijo.
const CODES_BY_LENGTH = Object.keys(SCANNABLE_DOCUMENTS).sort((a, b) => b.length - a.length)

export function parseDocumentScan(text: string): { label: string; id: number } | null {
    const normalized = text.trim().toUpperCase()
    if (!SCAN_PATTERN.test(normalized)) return null
    const rest = normalized.slice(SCAN_PREFIX.length)
    for (const code of CODES_BY_LENGTH) {
        if (!rest.startsWith(code)) continue
        const digits = rest.slice(code.length)
        if (!/^\d+$/.test(digits)) continue
        const id = Number(digits)
        if (!Number.isSafeInteger(id) || id <= 0) return null
        return { label: SCANNABLE_DOCUMENTS[code], id }
    }
    return null
}

export function buildDocumentScanCode(label: string, id: number): string | null {
    const code = Object.keys(SCANNABLE_DOCUMENTS).find((key) => SCANNABLE_DOCUMENTS[key] === label)
    if (!code || !Number.isSafeInteger(id) || id <= 0) return null
    return `${SCAN_PREFIX}${code}${id}`
}

/**
 * Simbología impresa del código (ADR-0167). Code 128 por defecto: los lectores actuales son 1D (láser) y no leen QR.
 * Con lectores 2D se cambia a `qr` con `NEXT_PUBLIC_DOCUMENT_CODE_SYMBOLOGY=qr` (y `DOCUMENT_CODE_SYMBOLOGY=qr` en el backend).
 * El contenido escaneado es el mismo en ambos casos.
 */
export type DocumentCodeSymbology = "code128" | "qr"

export function resolveDocumentCodeSymbology(value: string | undefined): DocumentCodeSymbology {
    return value?.trim().toLowerCase() === "qr" ? "qr" : "code128"
}

export const DOCUMENT_CODE_SYMBOLOGY: DocumentCodeSymbology = resolveDocumentCodeSymbology(
    process.env.NEXT_PUBLIC_DOCUMENT_CODE_SYMBOLOGY,
)
