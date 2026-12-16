import { User } from "lucide-react"
import { defineEntity } from "@/components/entity-view"
import type { AppUser } from "@/types/entities"

const groupNames = (u: AppUser): string[] => (u.groups ?? []).map((g) => (typeof g === "string" ? g : g.name))
const roleNames = (u: AppUser): string[] =>
    (u.groups ?? []).filter((g) => typeof g !== "string" && g.kind === "ROLE").map((g) => (typeof g === "string" ? g : g.name))
const teamNames = (u: AppUser): string[] =>
    (u.groups ?? []).filter((g) => typeof g !== "string" && g.kind === "TEAM").map((g) => (typeof g === "string" ? g : g.name))
const fullName = (u: AppUser): string => `${u.first_name ?? ""} ${u.last_name ?? ""}`.trim()

/** System user (ADR-0087 oleada A1). Replaces userFields.tsx (1 computed) + the inline contact column + renderCard. */
export const userEntity = defineEntity<AppUser>()((f) => ({
    label: "core.user",
    fields: {
        // One identity: the name leads, the email qualifies (the username stays searchable and sortable).
        identity: f.stack((u) => ({ primary: fullName(u) || u.username, secondary: u.email || u.username, avatarKey: u.username }), { label: "Usuario", orderBy: "display_name", leading: "avatar" }),
        username: f.text("username", { label: "Usuario" }),
        email: f.text("email", { label: "Email" }),
        fullName: f.text((u) => fullName(u) || null, { label: "Nombre" }),
        role: f.tags((u) => {
            if (u.is_superuser) return ["Superusuario"]
            const roles = roleNames(u)
            return roles.length > 0 ? roles : groupNames(u).slice(0, 1)
        }, { label: "Rol", domain: "user_role" }),
        groups: f.tags((u) => {
            // Prefer kind-based team filtering; fall back to all groups if kind info is absent
            const teams = teamNames(u)
            if (teams.length > 0) return teams
            const all = groupNames(u)
            return all.length > 1 ? all.slice(1) : []
        }, { label: "Grupos", sortable: false }),
        isActive: f.status((u) => (u.is_active ? { status: "active", label: "Activo" } : { status: "inactive", label: "Inactivo" }), { label: "Estado", orderBy: "is_active" }),
        contact: f.contact((u) => (u.contact ? { id: u.contact, name: fullName(u) || u.username } : null), { label: "Contacto", sortable: false, avatar: false }),
    },
    query: {
        sort: { fields: ["identity", "isActive"] },
        search: { placeholder: "Buscar usuario por nombre, email o username…" },
        views: [{ id: "all", label: "Todos" }],
    },
}))

export const userViews = userEntity.views({
    table: { columns: ["identity", "role", "groups"] },
    card: {
        title: "username",
        subtitle: ["fullName", "email"],
        meta: ["role", "groups"],
        muted: (u) => !u.is_active,
        media: { placement: "top", icon: User, badge: (u) => (u.is_active ? undefined : "Inactivo") },
    },
})
