import { defineEditable } from "@/components/entity-view"
import { variantStorageEntity } from "./variantStorage.entity"

/**
 * Una fila por variante: su primer código de barras (solo se escribe si aún no tiene) y sus existencias.
 * Los demás códigos, la bodega y el proveedor van en la fila extendida.
 */
export const variantStorageEditable = defineEditable(variantStorageEntity, {
    frame: "none",
    rowKey: (r) => r.key,
    context: ["name"],
    trailing: ["more", "onHand", "reserved", "available"],
    inputs: {
        code: {
            kind: "text",
            header: "Código de barras",
            label: (r) => `Código — ${r.variant.variant_display_name || r.variant.name}`,
            placeholder: "Escanea o escribe",
            // Mientras se escribe sigue siendo un campo: solo un código ya guardado se muestra como texto.
            readOnly: (r) => (r.variant.barcodes ?? []).some((b) => b.code.trim() !== ""),
        },
    },
})
