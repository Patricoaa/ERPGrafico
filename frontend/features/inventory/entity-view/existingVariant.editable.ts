import { defineEditable } from "@/components/entity-view"
import type { VariantAttribute } from "../utils/variantDraft"
import { existingVariantEntity, type ExistingVariantRow } from "./existingVariant.entity"

/** Una columna por atributo en uso: texto, salvo en la fila que se corrige. */
export const existingVariantEditable = (attributes: readonly VariantAttribute[]) => defineEditable(existingVariantEntity, {
    rowKey: (v) => v.id,
    context: ["name"],
    trailing: ["state"],
    inputs: Object.fromEntries(attributes.map((attribute) => [String(attribute.id), {
        kind: "choice" as const,
        header: attribute.name,
        label: (v: ExistingVariantRow) => `${attribute.name} — ${v.name}`,
        options: (v: ExistingVariantRow) => (attribute.values ?? [])
            .filter((value) => v.correcting || value.id === v.values[String(attribute.id)])
            .map((value) => ({ value: String(value.id), label: value.value })),
    }])),
})
