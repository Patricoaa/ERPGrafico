"use client"

import { Chip, DataCell } from "@/components/shared"
import { Blobatar } from "@/components/ui/blobatar"
import { defineEntity, registerValueKind, type ValueRenderProps } from "@/components/entity-view"
import { resolveCategory } from "@/lib/badge-resolvers"
import { formatRUT } from "@/lib/utils/format"
import type { Contact } from "../types"

/**
 * Feature extension: contact name with its Blobatar (replaces the `computed` name column).
 * Used by one entity → lives with it.
 */
declare module "@/components/entity-view/core/value-kinds" {
    interface ValueKinds {
        contactName: { value: Contact; options: Record<never, never> }
        contactCreditAlert: { value: { blocked: boolean } | null; options: Record<never, never> }
    }
}

function ContactNameCell({ value: contact, align }: ValueRenderProps<"contactName">) {
    return (
        <div className={`flex w-full items-center gap-2 ${align === "center" ? "justify-center" : ""}`}>
            <Blobatar name={contact.name} blobatar={{ animate: undefined }} className="size-6 shrink-0 rounded-md" />
            <DataCell.Text>{contact.name}</DataCell.Text>
        </div>
    )
}

function ContactAvatar({ row }: { row: Contact }) {
    return <Blobatar name={row.name} className="h-12 w-12 shrink-0 rounded-md" />
}

function roleBadges(contact: Contact): string[] {
    if (!contact.is_active) return ["Archivado"]
    const roles = [...new Set((contact.active_roles ?? []).map((role) => role.toUpperCase()))]
        .filter((role) => role !== "NONE")
    if (roles.length === 0) return [resolveCategory("contact_type", contact.contact_type).label]
    return roles.map((role) => resolveCategory("contact_type", role).label)
}

function ContactCreditAlert({ value }: ValueRenderProps<"contactCreditAlert">) {
    return value?.blocked
        ? <Chip size="sm" intent="destructive">Crédito bloqueado</Chip>
        : <DataCell.Empty />
}

let registered = false
function registerContactValueKinds(): void {
    if (registered) return
    registered = true
    registerValueKind("contactName", {
        format: (c) => c.name,
        shrink: true,
        render: ContactNameCell,
    })
    registerValueKind("contactCreditAlert", {
        format: (v) => (v?.blocked ? "Crédito bloqueado" : ""),
        render: ContactCreditAlert,
        inline: ({ value }) => (value?.blocked ? <DataCell.Text inline>Crédito bloqueado</DataCell.Text> : <DataCell.Empty inline />),
    })
}

// The entity owns its extension: loading this module registers it (no app bootstrap needed).
registerContactValueKinds()

const RISK_LABEL: Record<NonNullable<Contact["credit_risk_level"]>, string> = {
    LOW: "Bajo Riesgo",
    MEDIUM: "Riesgo Medio",
    HIGH: "Alto Riesgo",
    CRITICAL: "Riesgo Crítico / Incobrable",
}

/** Contact (ADR-0087 oleada A4). Replaces contactFields.tsx (1 computed) + renderCard. */
export const contactEntity = defineEntity<Contact>()((f) => ({
    label: "contacts.contact",
    fields: {
        name: f.value("contactName", (c) => c, { label: "Nombre" }),
        taxId: f.text((c) => (c.tax_id ? formatRUT(c.tax_id) : ""), { label: "RUT / Identificación" }),
        displayId: f.code("display_id", { label: "Código Interno" }),
        // Table identity: Blobatar + name, tax id underneath. The internal code is its own `displayId` column.
        identity: f.stack((c) => ({ primary: c.name, secondary: c.tax_id ? formatRUT(c.tax_id) : null, avatarKey: c.name }), { label: "Nombre", leading: "avatar" }),
        // How to reach the contact: email first, phone under it (or the phone alone).
        reach: f.stack((c) => ({ primary: c.email || c.phone || "", secondary: c.email ? c.phone : null }), { label: "Contacto" }),
        email: f.text("email", { label: "Email" }),
        phone: f.text("phone", { label: "Teléfono" }),
        // Neutral chips (first two + "+N"), like the groups of /security/users.
        roles: f.tags((c) => [...new Set((c.active_roles ?? []).map((r) => r.toUpperCase()))].filter((r) => r !== "NONE").map((r) => resolveCategory("contact_type", r).label), { label: "Roles", sortable: false }),
        // Grouping dimension only (search "Tipo"): the readable type, not the enum code.
        contactType: f.text((c) => resolveCategory("contact_type", c.contact_type).label, { label: "Tipo" }),
        // Grouping dimension only (search "Riesgo").
        riskLevel: f.text((c) => (c.credit_risk_level ? RISK_LABEL[c.credit_risk_level] : null), { label: "Riesgo" }),
        creditAlert: f.value(
            "contactCreditAlert",
            (c) => ((c.credit_blocked || c.credit_auto_blocked) ? { blocked: true } : null),
            { label: "Crédito" },
        ),
        isActive: f.status((c) => (c.is_active ? { status: "active", label: "Activo" } : { status: "inactive", label: "Archivado" }), { label: "Estado", emphasis: "exception" }),
    },
    // ADR-0158 §3, client mode: the server filters, the browser sorts.
    query: {
        search: { placeholder: "Buscar por nombre, RUT o email…" },
        filters: {
            role: {
                label: "Rol",
                control: "single",
                options: [
                    { value: "CUSTOMER", label: "Cliente" },
                    { value: "SUPPLIER", label: "Proveedor" },
                    { value: "RELATED", label: "Relacionado" },
                    { value: "PARTNER", label: "Socio" },
                    { value: "EMPLOYEE", label: "Empleado" },
                    { value: "USER", label: "Usuario Sistema" },
                ],
            },
            is_active: { field: "isActive", control: "single", options: [{ value: "true", label: "Activo" }, { value: "false", label: "Archivado" }] },
        },
        sort: { fields: ["name", "identity", "taxId", "displayId", "email", "phone", "contactType", "riskLevel", "isActive"], default: "name" },
        groupBy: { fields: ["contactType", "riskLevel"] },
        views: [
            { id: "all", label: "Todos" },
            { id: "customers", label: "Clientes", filters: { role: "CUSTOMER" } },
            { id: "suppliers", label: "Proveedores", filters: { role: "SUPPLIER" } },
        ],
    },
}))

export const contactViews = contactEntity.views({
    table: { columns: ["displayId", "identity", "reach", "roles", "isActive"], defaultSort: "identity" },
    card: {
        code: "displayId",
        title: "name",
        meta: ["email", "phone"],
        highlights: ["creditAlert"],
        footer: {
            value: "taxId",
            visible: (c) => Boolean(c.tax_id),
        },
        muted: (c) => !c.is_active,
        media: {
            placement: "top",
            avatar: ContactAvatar,
            badge: roleBadges,
        },
    },
})
