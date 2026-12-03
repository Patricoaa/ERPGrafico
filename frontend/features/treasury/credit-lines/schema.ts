import { z } from 'zod'

export const creditLineSchema = z.object({
    treasury_account: z.number(),
    code: z.string().optional(),
    currency: z.string().default('CLP'),
    credit_limit: z.string().min(1, 'Requerido'),
    interest_rate: z.string().optional(),
    rate_basis: z.enum(['MONTHLY', 'ANNUAL']).optional(),
    spread: z.string().optional(),
    commitment_fee: z.string().optional(),
    valid_from: z.string().min(1, 'Requerido'),
    valid_until: z.string().optional().nullable(),
    auto_renewal: z.boolean().default(false),
    renewal_term_months: z.coerce.number().optional().nullable(),
    collateral_notes: z.string().optional(),
    notes: z.string().optional(),
    status: z.enum(['ACTIVE', 'EXPIRED', 'CANCELED', 'SUSPENDED']).default('ACTIVE'),
})

export type CreditLineFormValues = z.infer<typeof creditLineSchema>
