import { defineEntity, type StatusValue } from "@/components/entity-view"
import type { RcvApiKey } from "../types/rcv"

export function rcvApiKeyActive(apiKey: Pick<RcvApiKey, "is_active">): StatusValue {
    return apiKey.is_active
        ? { status: "active", label: "Activa", intent: "success" }
        : { status: "inactive", label: "Inactiva", intent: "neutral" }
}

const fixed = { sortable: false } as const

/** API keys de SimpleAPI. La key completa nunca llega al cliente: solo `masked_key`. */
export const rcvApiKeyEntity = defineEntity<RcvApiKey>()((f) => ({
    title: "API keys de SimpleAPI",
    fields: {
        label: f.text((k) => k.label || "Sin etiqueta", { ...fixed, label: "Etiqueta" }),
        maskedKey: f.code("masked_key", { ...fixed, label: "API key" }),
        active: f.status((k) => rcvApiKeyActive(k), { ...fixed, label: "Estado" }),
        usage: f.text((k) => `${k.used_this_month} este mes`, { ...fixed, label: "Consumo" }),
    },
}))

export const rcvApiKeyViews = rcvApiKeyEntity.views({
    table: {
        columns: ["label", "maskedKey", "active", "usage"],
        primary: "label",
    },
})
