import { defineEntity, type StatusValue } from "@/components/entity-view"
import type { PaymentTerminalProvider } from "../types"

function apiKeyStatus(provider: PaymentTerminalProvider): StatusValue {
    return provider.has_api_key
        ? { status: "active", label: "Configurada", intent: "success" }
        : { status: "inactive", label: "Sin API key", intent: "neutral" }
}

const fixed = { sortable: false } as const

/** API key por proveedor TUU. La key nunca llega al cliente: solo `has_api_key`. */
export const terminalProviderApiKeyEntity = defineEntity<PaymentTerminalProvider>()((f) => ({
    title: "API keys de TUU",
    fields: {
        name: f.text("name", { ...fixed, label: "Proveedor" }),
        apiKey: f.status((p) => apiKeyStatus(p), { ...fixed, label: "API key" }),
    },
}))

export const terminalProviderApiKeyViews = terminalProviderApiKeyEntity.views({
    table: { columns: ["name", "apiKey"], primary: "name" },
})
