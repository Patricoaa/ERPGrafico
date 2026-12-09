import type { PaymentTerminalProvider } from "@/features/treasury"

export type TuuSetupState = "no-providers" | "no-key" | "ready"

/** Proveedores activos de tipo TUU: los que se listan en Integraciones → TUU. */
export function tuuListedProviders(providers: PaymentTerminalProvider[]): PaymentTerminalProvider[] {
    return providers.filter((p) => p.is_active && p.provider_type === "TUU")
}

/** A quién se puede asociar una key. Otros tipos no se ofrecen para no cambiarles el tipo (ADR-0198). */
export function tuuAssignableProviders(providers: PaymentTerminalProvider[]): PaymentTerminalProvider[] {
    return providers.filter((p) => p.is_active && !p.has_api_key && (p.provider_type === "MANUAL" || p.provider_type === "TUU"))
}

export function tuuSetupState(providers: PaymentTerminalProvider[]): TuuSetupState {
    if (!providers.some((p) => p.is_active)) return "no-providers"
    return tuuListedProviders(providers).some((p) => p.has_api_key) ? "ready" : "no-key"
}
