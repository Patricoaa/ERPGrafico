import type { RcvSettings } from "@/features/accounting"

/** Datos de relleno mientras cargan los ajustes del RCV y del Cuadre: la silueta es el propio formulario (ADR-0247). */
export const RCV_SETTINGS_PLACEHOLDER: RcvSettings = {
    company_rut: "",
    user_rut: "",
    has_sii_password: true,
    enabled: true,
    interval_days: 1,
    run_hour: 3,
    include_purchases: true,
    include_sales: true,
    next_period: { year: 2026, month: 1 },
    estimated_monthly_queries: 0,
    fiscal_match_start_date: null,
    terminal_match_window_minutes: 30,
}
