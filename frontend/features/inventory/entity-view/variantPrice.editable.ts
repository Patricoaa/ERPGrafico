import { defineEditable } from "@/components/entity-view"
import { productVariantEntity } from "./productVariant.entity"

const MODES = [
    { value: "INHERIT", label: "Hereda" },
    { value: "SURCHARGE", label: "Recargo" },
    { value: "FIXED", label: "Propio" },
] as const

/**
 * Precio de cada variante (ADR-0163), en la ficha de su plantilla. Las filas llegan con el modo y el
 * precio final ya calculados desde el formulario; al heredar no hay monto que editar.
 */
export const variantPriceEditable = defineEditable(productVariantEntity, {
    rowKey: (v) => v.id,
    context: ["name", "price"],
    inputs: {
        mode: { kind: "choice", header: "Precio", label: (v) => `Modo de precio — ${v.name}`, options: () => MODES, required: true },
        amount: { kind: "money", header: "Monto c/IVA", label: (v) => `Monto — ${v.name}`, step: () => 1, readOnly: (v) => v.price_mode === "INHERIT" },
    },
})
