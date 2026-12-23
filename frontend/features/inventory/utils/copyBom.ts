export interface CopyBomPayload {
    variant_ids: number[]
    /** Variante de origen; `null` copia la LdM de la plantilla. */
    source_variant: number | null
    /** Reemplaza la LdM vigente de las que ya tienen una (la anterior se conserva, no vigente). */
    replace: boolean
}

/** Ids de las variantes, según lo que pasó con cada una. */
export interface CopyBomResult {
    created: number[]
    replaced: number[]
    skipped: number[]
}

const variants = (n: number) => (n === 1 ? "1 variante" : `${n} variantes`)

export function describeCopy({ created, replaced, skipped }: CopyBomResult) {
    const copied = created.length + replaced.length
    return {
        copied,
        title: copied > 0 ? `LdM copiada a ${variants(copied)}` : "No se copió ninguna LdM",
        description: skipped.length > 0 ? `${variants(skipped.length)} ya tenía${skipped.length === 1 ? "" : "n"} LdM y no cambi${skipped.length === 1 ? "ó" : "aron"}.` : undefined,
    }
}
