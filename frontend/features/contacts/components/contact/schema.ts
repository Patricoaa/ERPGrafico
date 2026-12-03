import * as z from "zod"
import { validateRUT } from "@/lib/utils/format"
import type { Contact } from "../../types"

export const contactSchema = z.object({
    name: z.string().min(2, "El nombre es requerido"),
    tax_id: z.string().min(1, "El RUT es requerido").refine(validateRUT, "RUT inválido"),
    email: z.string().email("Email inválido").optional().or(z.literal("")),
    phone: z.string().optional(),
    address: z.string().optional(),
    city: z.string().optional(),
    is_default_customer: z.boolean(),
    is_default_vendor: z.boolean(),
    payment_terms: z.string().optional(),
})

export type ContactFormValues = z.infer<typeof contactSchema>

/** Fields the form declares (the footer shows only if one is still editable on a locked record). */
export const CONTACT_FORM_FIELDS = ["name", "tax_id", "email", "phone", "address", "city", "payment_terms", "is_default_customer", "is_default_vendor"]

export function contactDefaults(): ContactFormValues {
    return {
        name: "", tax_id: "", email: "", phone: "", address: "", city: "",
        payment_terms: "CONTADO", is_default_customer: false, is_default_vendor: false,
    }
}

export function contactToFormValues(data: Partial<Contact>): ContactFormValues {
    return {
        name: data.name || "",
        tax_id: data.tax_id || "",
        email: data.email || "",
        phone: data.phone || "",
        address: data.address || "",
        city: data.city || "",
        payment_terms: data.payment_terms || "CONTADO",
        is_default_customer: !!data.is_default_customer,
        is_default_vendor: !!data.is_default_vendor,
    }
}
