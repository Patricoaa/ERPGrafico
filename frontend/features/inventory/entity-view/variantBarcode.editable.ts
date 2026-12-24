import { defineEditable } from "@/components/entity-view"
import { variantBarcodeEntity } from "./variantBarcode.entity"

export const variantBarcodeEditable = defineEditable(variantBarcodeEntity, {
    rowKey: (r) => r.key,
    context: ["variant", "stock"],
    inputs: {
        code: {
            kind: "text",
            header: "Código de barras",
            label: (r) => (r.index === 0 ? `Código — ${r.variant.name}` : `Código ${r.index + 1} — ${r.variant.name}`),
            placeholder: "Escanea o escribe",
        },
    },
})
