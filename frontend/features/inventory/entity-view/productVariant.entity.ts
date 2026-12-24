import { defineEntity } from "@/components/entity-view"
import type { Product } from "@/types/entities"

/**
 * Variants of a product template, in the product record's Variants tab (ADR-0087): SKU, attribute
 * values, price inheritance, effective price, bill of materials and availability. Rows are selected
 * to edit them in the side panel (one or several at once).
 */

/** ADR-0163: modo de la base de la variante (`price_mode` del listado). */
const PRICE_MODE = {
    INHERIT: { label: "Hereda", intent: "neutral" },
    SURCHARGE: { label: "Recargo", intent: "warning" },
    FIXED: { label: "Propio", intent: "primary" },
    OPEN: { label: "Abierto", intent: "info" },
} as const

const stock = (v: Product) => v.current_stock ?? 0
const fixed = { sortable: false } as const

export const productVariantEntity = defineEntity<Product>()((f) => ({
    title: "Variante",
    fields: {
        sku: f.code((v) => v.internal_code || v.code || "Sin SKU", { ...fixed, label: "SKU" }),
        name: f.text((v) => v.name, { ...fixed, label: "Variante" }),
        attributes: f.tags((v) => (v.attribute_values_data ?? []).map((av) => String(av.value)), { ...fixed, label: "Atributos" }),
        priceMode: f.status((v) => {
            const mode = v.price_mode ?? "INHERIT"
            const shown = PRICE_MODE[mode as keyof typeof PRICE_MODE] ?? PRICE_MODE.INHERIT
            return { status: mode, label: shown.label, intent: shown.intent }
        }, { ...fixed, label: "Modo de precio" }),
        // Bruto de lista (ADR-0151); un precio abierto no tiene monto.
        price: f.money((v) => (v.list_price_gross == null ? null : Number(v.list_price_gross)), { ...fixed, label: "Precio c/IVA" }),
        bom: f.status((v) => {
            if (v.has_active_bom) return { status: "WITH_BOM", label: "Con LDM", intent: "success" }
            // Auto-finishing manufacture needs a bill of materials: missing one is a problem.
            return v.allows_immediate_delivery ? { status: "WITHOUT_BOM", label: "Sin LDM", intent: "destructive" } : null
        }, { ...fixed, label: "LDM" }),
        availability: f.status((v) => {
            // Made to order without a BOM: available on demand, not from stock.
            if (!v.has_active_bom && v.product_type === "MANUFACTURABLE") {
                return { status: "ON_DEMAND", label: "Disponible", intent: "primary" }
            }
            return { status: stock(v) > 0 ? "IN_STOCK" : "OUT_OF_STOCK", label: `Stock: ${stock(v)}`, intent: stock(v) > 0 ? "success" : "destructive" }
        }, { ...fixed, label: "Disp." }),
    },
}))

export const productVariantViews = productVariantEntity.views({
    table: { columns: ["sku", "attributes", "priceMode", "price", "bom", "availability"], primary: "sku" },
})
