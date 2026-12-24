import * as z from "zod"

// ── Precio de venta como reglas (ADR-0163) ─────────────────────────────
const numericText = z.union([z.string(), z.number()])
const optionalNumericText = numericText.nullable().optional()

/** Un ajuste de precio editable en `pricing.adjustments[i]` (layer=ADJUSTMENT). */
export const adjustmentSchema = z.object({
    id: z.number().optional(),
    name: z.string().min(2, "El nombre debe tener al menos 2 caracteres"),
    uom: z.number().nullable().refine((v): boolean => v !== null, "La unidad es obligatoria"),
    operator: z.enum(["GT", "LT", "EQ", "GE", "LE", "BT"]),
    min_quantity: numericText.refine((v) => String(v).trim() !== "" && !Number.isNaN(Number(v)), "Cantidad requerida"),
    max_quantity: optionalNumericText,
    rule_type: z.enum(["FIXED", "DISCOUNT_PERCENTAGE", "PACKAGE_FIXED"]),
    fixed_price_gross: optionalNumericText,
    discount_percentage: optionalNumericText,
    start_date: z.string().nullable().optional(),
    end_date: z.string().nullable().optional(),
    priority: z.number(),
    active: z.boolean(),
}).superRefine((rule, ctx) => {
    const hasValue = (v: unknown) => v !== null && v !== undefined && String(v).trim() !== "" && Number(v) > 0
    if (rule.rule_type === "DISCOUNT_PERCENTAGE") {
        if (!hasValue(rule.discount_percentage)) {
            ctx.addIssue({ code: "custom", path: ["discount_percentage"], message: "El descuento es obligatorio" })
        }
    } else if (!hasValue(rule.fixed_price_gross)) {
        ctx.addIssue({ code: "custom", path: ["fixed_price_gross"], message: "El precio debe ser mayor a 0" })
    }
    if (rule.operator === "BT" && !hasValue(rule.max_quantity)) {
        ctx.addIssue({ code: "custom", path: ["max_quantity"], message: "La cantidad máxima es obligatoria" })
    }
})

/** Base de un producto: el monto > 0 se exige solo si es vendible (ver `productSchema`). */
const productBaseSchema = z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("FIXED"), id: z.number().optional(), gross: z.coerce.number() }),
    z.object({ mode: z.literal("OPEN"), id: z.number().optional() }),
])

export const productPricingSchema = z.object({
    base: productBaseSchema.nullable(),
    adjustments: z.array(adjustmentSchema),
})

/** Base de una variante: hereda la de la plantilla, propia (fija) o recargo sobre la plantilla. */
export const variantPricingBaseSchema = z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("INHERIT"), id: z.number().nullable().optional() }),
    z.object({
        mode: z.literal("FIXED"), id: z.number().nullable().optional(),
        gross: z.coerce.number().positive("El precio debe ser mayor a 0"),
    }),
    z.object({
        mode: z.literal("SURCHARGE"), id: z.number().nullable().optional(),
        gross: z.coerce.number().refine((v) => v !== 0, "El recargo no puede ser 0"),
    }),
])

/** Lo editado de una variante desde la ficha de su plantilla. */
const variantEditSchema = z.object({
    base: variantPricingBaseSchema.optional(),
    /** Vacío vuelve al nombre automático (ADR-0238). */
    name: z.string().max(255, "Máximo 255 caracteres").optional(),
    /** Lista completa de la variante. Admite filas vacías mientras se escanea: no se envían. */
    barcodes: z.array(z.object({ code: z.string().trim().max(50, "Máximo 50 caracteres"), description: z.string() })).optional(),
})

/** Códigos de barras (ADR-0221): la unicidad la valida el backend. */
const barcodesSchema = z.array(z.object({
    code: z.string().trim().min(1, "Escribe el código o quita la fila").max(50, "Máximo 50 caracteres"),
    description: z.string().max(100, "Máximo 100 caracteres"),
})).default([])

export type ProductBarcodesFormValues = { barcodes: z.infer<typeof barcodesSchema> }

/** Edición rápida de una variante: SKU, códigos de barras y base de precio. */
export const variantQuickEditSchema = z.object({
    code: z.string().optional(),
    barcodes: barcodesSchema,
    base: variantPricingBaseSchema,
})

/** Edición en bloque de variantes: la base es opcional («mantener actual»). */
export const variantBulkEditSchema = z.object({
    base: variantPricingBaseSchema.nullable(),
})

export type VariantQuickEditValues = z.infer<typeof variantQuickEditSchema>
export type VariantBulkEditValues = z.infer<typeof variantBulkEditSchema>
export type PricingAdjustmentFormValues = z.infer<typeof adjustmentSchema>
export type ProductPricingFormValues = z.infer<typeof productPricingSchema>
export type VariantPricingBase = z.infer<typeof variantPricingBaseSchema>
export type VariantEdits = Record<string, z.infer<typeof variantEditSchema>>

/** El nombre es lo único que cambia entre un producto y una variante. */
const buildProductSchema = (name: z.ZodString) => z.object({
    code: z.string().optional().or(z.literal("")),
    internal_code: z.string().optional().or(z.literal("")),
    barcodes: barcodesSchema,
    name,
    category: z.string().min(1, "Categoría requerida"),
    product_type: z.string().min(1, "Tipo requerido"),
    pricing: productPricingSchema.default({ base: { mode: "FIXED", gross: 0 }, adjustments: [] }),
    uom: z.string().optional().or(z.literal("")),
    sale_uom: z.string().optional().or(z.literal("")),
    purchase_uom: z.string().optional().or(z.literal("")),
    allowed_sale_uoms: z.array(z.string()).default([]),
    receiving_warehouse: z.string().optional().or(z.literal("")),
    preferred_supplier: z.string().optional().or(z.literal("")).nullable(),
    image: z.union([
        z.instanceof(File).refine((f) => {
            const ext = "." + f.name.split(".").pop()?.toLowerCase()
            return [".jpg", ".jpeg", ".png", ".webp"].includes(ext)
        }, "Formato no permitido. Usa JPG, PNG o WEBP.").refine((f) => {
            return f.size <= 10 * 1024 * 1024
        }, "La imagen supera los 10MB."),
        z.null(),
        z.undefined(),
    ]).optional(),
    track_inventory: z.boolean(),
    can_be_sold: z.boolean().default(true),
    can_be_purchased: z.boolean().default(true),
    // Manufacturing fields
    has_bom: z.boolean().default(false),
    has_variants: z.boolean().default(false),
    parent_template: z.string().optional().or(z.literal("")).nullable(),
    attribute_values: z.array(z.string()).default([]),
    variant_display_name: z.string().optional().or(z.literal("")),
    /** Cambios pendientes de las variantes, por `variantKey(id)`: solo las que se editaron. */
    variant_edits: z.record(z.string(), variantEditSchema).default({}),
    /** Alta: variantes que se crean junto con el producto (ADR-0239). `name` vacío: automático. */
    new_variants: z.array(z.object({ values: z.array(z.number()), name: z.string() })).default([]),
    allows_immediate_delivery: z.boolean().default(false),
    // Print Shop Workflow
    mfg_enable_prepress: z.boolean().default(false),
    mfg_enable_press: z.boolean().default(false),
    mfg_enable_postpress: z.boolean().default(false),
    mfg_prepress_design: z.boolean().default(false),
    mfg_prepress_specs: z.boolean().default(false),
    mfg_prepress_folio: z.boolean().default(false),
    mfg_press_offset: z.boolean().default(false),
    mfg_press_digital: z.boolean().default(false),
    mfg_press_special: z.boolean().default(false),
    mfg_postpress_finishing: z.boolean().default(false),
    mfg_postpress_binding: z.boolean().default(false),
    // El contrato recurrente (proveedor, monto, calendario) vive en la suscripción (ADR-0215).
    boms: z.array(z.object({
        id: z.number().optional(),
        name: z.string().min(1, "Nombre requerido"),
        active: z.boolean().default(false),
        lines: z.array(z.object({
            id: z.number().optional(),
            component: z.string().min(1, "Componente requerido"),
            quantity: z.preprocess((v) => Number(v) || 0, z.number().min(0.0001, "Mínimo 0.0001")),
            uom: z.string().optional(),
            notes: z.string().optional(),
        })).default([]),
    })).default([]),
}).superRefine((data, ctx) => {
    // I3 (ADR-0163): un vendible tiene base; una base fija vale más que 0.
    // Una variante no edita su precio aquí (Hereda/Propio/Recargo se editan en la plantilla).
    if (!data.can_be_sold || data.parent_template) return
    const base = data.pricing.base
    if (base === null) {
        ctx.addIssue({ code: "custom", path: ["pricing", "base"], message: "Defina un precio base (fijo o abierto)" })
    } else if (base.mode === "FIXED" && !(base.gross > 0)) {
        ctx.addIssue({ code: "custom", path: ["pricing", "base", "gross"], message: "El precio debe ser mayor a 0" })
    }
}).refine((data) => {
    // UoM is required for goods (STORABLE, MANUFACTURABLE)
    // and for SERVICE when can_be_sold is true
    const requiresUom =
        ['STORABLE', 'MANUFACTURABLE'].includes(data.product_type) ||
        (data.product_type === 'SERVICE' && data.can_be_sold);

    if (requiresUom && (!data.uom || data.uom === "")) {
        return false;
    }
    return true;
}, {
    message: "Unidad de Medida Stock requerida",
    path: ["uom"]
}).refine((data) => {
    // If can_be_sold is true, sale_uom must be selected
    // EXCEPTION: If has_variants is true, sale_uom might be defined per variant
    if (data.can_be_sold && !data.has_variants && (!data.sale_uom || data.sale_uom === "")) {
        return false;
    }
    return true;
}, {
    message: "Debe seleccionar una unidad de venta",
    path: ["sale_uom"]
}).refine((data) => {
    // If can_be_sold is true, at least 1 allowed_sale_uom must be selected
    // EXCEPTION: If has_variants is true, this might be handled per variant.
    // However, usually allowed UoMs are global? If the user request implies they are per variant or just hidden, we skip.
    // The user said: "Unidad de medida de venta deberia asignarse a cada variante".
    if (data.can_be_sold && !data.has_variants && (!data.allowed_sale_uoms || data.allowed_sale_uoms.length === 0)) {
        return false;
    }
    return true;
}, {
    message: "Debe seleccionar al menos una unidad de venta permitida",
    path: ["allowed_sale_uoms"]
}).refine((data) => {
    // If express production is enabled, at least one BOM must exist
    // EXCEPTION: If has_variants is true, BOMs are on the variants, not the parent. A variant is
    // born without one (ADR-0238): it can be saved, and the server blocks its orders until then.
    if (data.allows_immediate_delivery && !data.has_variants && !data.parent_template && (!data.boms || data.boms.length === 0)) {
        return false;
    }
    return true;
}, {
    message: "Debe asignar al menos una lista de materiales para producción Express",
    path: ["boms"]
}).refine((data) => {
    // If express production is enabled, BOMs must have lines
    if (data.allows_immediate_delivery && !data.has_variants && !data.parent_template && data.boms && data.boms.some(bom => !bom.lines || bom.lines.length === 0)) {
        return false;
    }
    return true;
}, {
    message: "La lista de materiales debe tener al menos un componente",
    path: ["boms"]
})

export const productSchema = buildProductSchema(z.string().min(2, "Nombre requerido"))

/** Variante (ADR-0238): el nombre vacío vuelve al automático, «Plantilla (Valor, Valor)». */
export const variantSchema = buildProductSchema(z.string())

export type ProductFormValues = z.infer<typeof productSchema>
