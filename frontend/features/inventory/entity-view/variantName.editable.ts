import { defineEditable } from "@/components/entity-view"
import { productVariantEntity } from "./productVariant.entity"

/** Nombre de cada variante (ADR-0238), editado en la pestaña Variantes de su plantilla. */
export const variantNameEditable = defineEditable(productVariantEntity, {
    rowKey: (v) => v.id,
    context: ["sku", "attributes"],
    inputs: {
        name: { kind: "text", header: "Nombre", label: (v) => `Nombre — ${v.internal_code || v.name}`, placeholder: "Automático", wide: true },
    },
})
