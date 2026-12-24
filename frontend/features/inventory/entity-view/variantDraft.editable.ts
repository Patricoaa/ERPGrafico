import { defineEditable } from "@/components/entity-view"
import { variantDraftEntity } from "./variantDraft.entity"

/** Lista revisada: cada combinación con su nombre editable. */
export const variantDraftEditable = defineEditable(variantDraftEntity, {
    rowKey: (d) => d.key,
    context: ["attributes", "state"],
    inputs: {
        name: { kind: "text", header: "Nombre", label: (d) => `Nombre — ${d.values.map((v) => v.value).join(", ")}`, placeholder: "Automático", wide: true },
    },
})
