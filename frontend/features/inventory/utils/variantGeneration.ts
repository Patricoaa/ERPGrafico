/** Respuesta de `generate_variants/`. */
export interface VariantGenerationResult {
    created: number
    /** Combinaciones que ya existían, activas o archivadas. */
    skipped: number
    skipped_archived: number
}

const variants = (n: number) => (n === 1 ? "1 variante" : `${n} variantes`)

/** Qué pasó al generar: cuántas se crearon y por qué no las demás. */
export function describeGeneration({ created, skipped, skipped_archived: archived }: VariantGenerationResult) {
    const active = skipped - archived
    const details = [
        active > 0 && (active === 1 ? "1 ya existía." : `${active} ya existían.`),
        archived > 0 && `${archived === 1 ? "1 está archivada" : `${archived} están archivadas`}: restáurala${archived === 1 ? "" : "s"} desde «Ver archivadas».`,
    ].filter(Boolean)
    return {
        title: created > 0 ? `${created === 1 ? "Se creó" : "Se crearon"} ${variants(created)}` : "No se creó ninguna variante",
        description: details.length > 0 ? details.join(" ") : undefined,
    }
}
