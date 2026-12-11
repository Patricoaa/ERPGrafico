"use client"

import { Wallet, Landmark, CreditCard, HandCoins, ArrowRightLeft, FileText, type LucideIcon } from "lucide-react"
import { DataCell, EntityBadge } from "@/components/shared"
import { defineEntity, registerValueKind, type ValueRenderProps, type CardTone } from "@/components/entity-view"
import type { TreasuryAccount } from "../types"

const ACCOUNT_TYPE_ICON: Record<string, LucideIcon> = {
    CASH: Wallet,
    CHECKING: Landmark,
    CREDIT_CARD: CreditCard,
    LOAN: HandCoins,
    BRIDGE: ArrowRightLeft,
    CHECK_PORTFOLIO: FileText,
    ISSUED_CHECKS: FileText,
}

const ACCOUNT_TYPE_TONE: Record<string, CardTone> = {
    CASH: "success",
    CHECKING: "info",
    CREDIT_CARD: "warning",
    LOAN: "destructive",
    BRIDGE: "primary",
    CHECK_PORTFOLIO: "muted",
    ISSUED_CHECKS: "warning",
}

function accountTypeKey(a: TreasuryAccount): string {
    return a.account_type?.toUpperCase() ?? ""
}

function accountTypeBadge(a: TreasuryAccount): string | undefined {
    if (!a.is_active) return "Archivada"
    return a.account_type_display || a.account_type || undefined
}

function ledgerAccountLabel(a: TreasuryAccount): string {
    if (!a.account_name) return ""
    return [a.account_code, a.account_name].filter(Boolean).join(" - ")
}

/** Bank or POS provider linked to the account; the card shows it only when there is one. */
function externalEntityLabel(a: TreasuryAccount): string | undefined {
    const names = [a.bank_name, ...(a.terminal_providers ?? []).map((p) => p.name)].filter(Boolean) as string[]
    if (names.length === 0) return undefined
    return names.length <= 2 ? names.join(" · ") : `${names.slice(0, 2).join(" · ")} +${names.length - 2}`
}

/** Feature extension: the bank + POS terminal providers linked to a treasury account — 0..N badges. */
declare module "@/components/entity-view/core/value-kinds" {
    interface ValueKinds {
        treasuryAccountLinks: { value: TreasuryAccount; options: Record<never, never> }
    }
}

function TreasuryAccountLinksCell({ value: acc }: ValueRenderProps<"treasuryAccountLinks">) {
    const providers = acc.terminal_providers ?? []
    if (!acc.bank && providers.length === 0) {
        return (
            <div className="flex justify-center w-full">
                <DataCell.Secondary>Sin entidad externa</DataCell.Secondary>
            </div>
        )
    }
    return (
        <div className="flex flex-col items-center justify-center gap-1 w-full">
            {acc.bank && <EntityBadge label="treasury.bank" data={{ id: acc.bank, name: acc.bank_name }} size="sm" showIcon />}
            {providers.map((p) => (
                <EntityBadge key={p.id} label="treasury.terminalprovider" data={p} size="sm" showIcon />
            ))}
        </div>
    )
}

let registered = false
function registerTreasuryAccountValueKinds(): void {
    if (registered) return
    registered = true
    registerValueKind("treasuryAccountLinks", {
        format: (acc) => acc.bank_name ?? (acc.terminal_providers?.map((p) => p.name).join(", ") ?? ""),
        render: TreasuryAccountLinksCell,
    })
}

// The entity owns its extension: loading this module registers it (no app bootstrap needed).
registerTreasuryAccountValueKinds()

/** Treasury accounts (ADR-0087 oleada C1). Replaces accountFields.tsx (1 computed). */
export const treasuryAccountEntity = defineEntity<TreasuryAccount>()((f) => ({
    label: "treasury.treasuryaccount",
    fields: {
        name: f.text("name", { label: "Nombre de Cuenta" }),
        // The name leads; the type qualifies it instead of taking a column.
        identity: f.stack((a) => ({ primary: a.name, secondary: a.account_type_display || a.account_type }), { label: "Cuenta", orderBy: "name" }),
        accountType: f.text((a) => a.account_type_display || a.account_type, { label: "Tipología", tone: "secondary" }),
        linkedAccount: f.text((a) => (a.account_name ? `${a.account_code} - ${a.account_name}` : "Sin vincular"), { label: "Cuenta Contable", tone: "secondary" }),
        ledgerAccount: f.text(ledgerAccountLabel, { label: "Cuenta Contable", tone: "secondary" }),
        links: f.value("treasuryAccountLinks", (a) => a, { label: "Entidad Externa" }),
        balance: f.money("current_balance", { label: "Saldo", currency: (a) => a.currency }),
        isActive: f.status((a) => (a.is_active ? { status: "active", label: "Activo" } : { status: "inactive", label: "Archivado" }), { label: "Estado" }),
    },
    // ADR-0158 §3, client mode: the server filters, the browser sorts.
    query: {
        search: { placeholder: "Buscar cuenta…", scopes: [{ field: "name", param: "name" }] },
        filters: {
            account_type: {
                field: "accountType",
                control: "single",
                options: [
                    { value: "CASH", label: "Caja Física (Efectivo)" },
                    { value: "CHECKING", label: "Cuenta Bancaria" },
                    { value: "CREDIT_CARD", label: "T. Crédito Empresa" },
                    { value: "LOAN", label: "Préstamo Bancario" },
                    { value: "BRIDGE", label: "Puente" },
                    { value: "CHECK_PORTFOLIO", label: "Cheques en Cartera" },
                ],
            },
            is_active: { field: "isActive", control: "single", options: [{ value: "true", label: "Activo" }, { value: "false", label: "Archivado" }] },
        },
        sort: { fields: ["name", "accountType", "isActive", "linkedAccount", "balance"] },
        groupBy: { fields: ["accountType"] },
        views: [
            { id: "all", label: "Todas" },
            { id: "active", label: "Activas", filters: { is_active: "true" } },
            { id: "archived", label: "Archivadas", filters: { is_active: "false" } },
        ],
    },
}))

export const treasuryAccountViews = treasuryAccountEntity.views({
    table: { columns: ["identity", "linkedAccount", "links", "balance"], primary: "identity" },
    card: {
        code: "ledgerAccount",
        title: "name",
        footer: { value: "balance" },
        muted: (a) => !a.is_active,
        media: {
            placement: "top",
            iconFor: (a) => ACCOUNT_TYPE_ICON[accountTypeKey(a)] ?? Wallet,
            tone: (a) => ACCOUNT_TYPE_TONE[accountTypeKey(a)] ?? "default",
            badge: (a) => [accountTypeBadge(a), externalEntityLabel(a)].filter((label): label is string => Boolean(label)),
        },
    },
})
