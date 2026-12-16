import { z } from "zod"
import type { ManufacturingData } from "@/components/shared"

const text = z.string().nullish().transform((value) => value ?? "")
const flag = z.boolean().nullish().transform((value) => !!value)

/** `SaleLine.manufacturing_data` as the POS / checkout stores it. */
const saleLineConfigSchema = z.object({
    phases: z.object({ prepress: flag, press: flag, postpress: flag }).nullish(),
    specifications: z.object({ prepress: text, press: text, postpress: text }).nullish(),
    design_needed: flag,
    design_filenames: z.array(z.string()).nullish(),
    folio_enabled: flag,
    folio_start: text,
    print_type: z.enum(["offset", "digital", "especial"]).nullish().catch(null),
    description: text,
    product_description: text,
    contact: z.object({ id: z.number(), name: z.string(), tax_id: text }).nullish(),
})

/**
 * The wizard draft for a sale line configured at sale time, so creating the OT by hand keeps
 * it: what the wizard sends replaces what the server takes from the line.
 */
export function configFromSaleLine(manufacturingData: unknown): {
    mfgData: ManufacturingData
    contact: { id: number; name: string; tax_id: string } | null
} | null {
    if (!manufacturingData || typeof manufacturingData !== "object" || !Object.keys(manufacturingData).length) return null
    const parsed = saleLineConfigSchema.safeParse(manufacturingData)
    if (!parsed.success) return null
    const saved = parsed.data
    return {
        contact: saved.contact ?? null,
        mfgData: {
            phases: saved.phases ?? { prepress: false, press: false, postpress: false },
            specifications: saved.specifications ?? { prepress: "", press: "", postpress: "" },
            design_needed: saved.design_needed,
            design_files: [],
            existing_design_files: saved.design_filenames ?? [],
            folio_enabled: saved.folio_enabled,
            folio_start: saved.folio_start,
            print_type: saved.print_type ?? null,
            internal_notes: saved.description,
            product_description: saved.product_description,
        },
    }
}
