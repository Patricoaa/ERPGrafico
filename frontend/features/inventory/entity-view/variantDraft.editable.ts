import { defineEditable } from "@/components/entity-view"
import type { VariantDraft } from "../utils/variantDraft"
import { variantDraftEntity } from "./variantDraft.entity"

const describe = (d: VariantDraft) => d.values.map((v) => v.value).join(", ")

/** Lista revisada: cada combinación con su nombre editable. */
export const variantDraftEditable = defineEditable(variantDraftEntity, {
    rowKey: (d) => d.key,
    context: [],
    trailing: ["attributes", "state"],
    inputs: {
        name: { kind: "text", header: "Nombre", label: (d) => `Nombre — ${describe(d)}`, placeholder: "Automático", wide: true },
    },
})

/** La misma lista cuando además se elige qué combinaciones crear. */
export const variantPickEditable = { ...variantDraftEditable, select: { label: (d: VariantDraft) => `Incluir ${describe(d)}` } }
