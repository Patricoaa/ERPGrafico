/**
 * Claves raíz de las consultas que varias features invalidan entre sí. Viven aquí para que una feature
 * pueda invalidar a otra sin importarla en ejecución (ADR-0180); la feature dueña las usa como su `all`.
 */
export const SALES_ROOT_KEY = ['sales'] as const
export const PROFILE_ROOT_KEY = ['profile'] as const
export const PURCHASING_ROOT_KEY = ['purchasing'] as const
export const FINANCE_ROOT_KEY = ['finance'] as const
export const INVOICES_ROOT_KEY = ['invoices'] as const
export const PAYMENTS_ROOT_KEY = ['payments'] as const
export const MOVEMENTS_ROOT_KEY = ['treasury', 'movements'] as const
