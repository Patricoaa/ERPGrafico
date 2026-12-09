import { defineEntity, type StatusValue } from "@/components/entity-view"
import type { PaymentTerminalProvider } from "../types"

function apiKeyStatus(provider: PaymentTerminalProvider): StatusValue {
    return provider.has_api_key
        ? { status: "active", label: "Activa", intent: "success" }
        : { status: "inactive", label: "Sin API key", intent: "neutral" }
}

const fixed = { sortable: false } as const

/** API key por proveedor TUU. La key completa nunca llega al cliente: solo `masked_key`. */
export const terminalProviderApiKeyEntity = defineEntity<PaymentTerminalProvider>()((f) => ({
    title: "API keys de TUU",
    fields: {
        name: f.text("name", { ...fixed, label: "Proveedor" }),
        maskedKey: f.code((p) => p.masked_key ?? "", { ...fixed, label: "API key" }),
        status: f.status((p) => apiKeyStatus(p), { ...fixed, label: "Estado" }),
        usage: f.text((p) => `${p.used_this_month} este mes`, { ...fixed, label: "Consumo" }),
    },
}))

export const terminalProviderApiKeyViews = terminalProviderApiKeyEntity.views({
    table: { columns: ["name", "maskedKey", "status", "usage"], primary: "name" },
})
