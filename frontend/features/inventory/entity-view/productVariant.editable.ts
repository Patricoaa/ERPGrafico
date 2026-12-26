import { defineEditable } from "@/components/entity-view"
import type { Product } from "@/types/entities"
import { productVariantEntity } from "./productVariant.entity"

/** Variantes en la ficha de su plantilla: el nombre (ADR-0238) se edita fila por fila. */
export const productVariantEditable = (isRenaming: (variant: Product) => boolean) => defineEditable(productVariantEntity, {
    frame: "none",
    rowKey: (v) => v.id,
    context: [],
    trailing: ["sku", "attributes", "price", "availability", "missing"],
    inputs: {
        name: {
            kind: "text",
            header: "Nombre",
            label: (v) => `Nombre — ${v.internal_code || v.name}`,
            placeholder: "Automático",
            wide: true,
            readOnly: (v) => !isRenaming(v),
        },
    },
})
