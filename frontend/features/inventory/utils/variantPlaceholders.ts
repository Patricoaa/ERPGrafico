import type { Product } from "@/types/entities"

/** Filas de relleno de las tablas de variantes mientras llegan las reales, bajo su silueta (ADR-0247). */
export const VARIANT_PLACEHOLDERS: Product[] = [-1, -2, -3].map((id) => ({
    id, code: "PT-0000-000", name: "Nombre de la variante", product_type: "STORABLE",
}))
