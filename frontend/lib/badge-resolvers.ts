/**
 * badge-resolvers.ts
 *
 * Single source of truth for all badge business logic.
 * Resolvers are pure functions: domain data in → badge props out.
 * No JSX, no styles, no side effects.
 *
 * Consumers: StatusBadge, EntityBadge, DataCell.Entity
 * Contract: docs/20-contracts/component-badge.md
 */

import { getEntityMetadata, formatEntityDisplay } from '@/lib/entity-registry'
import type { LucideIcon } from 'lucide-react'

// ─── Intent type ──────────────────────────────────────────────────────────────

export type BadgeIntent =
    | 'neutral'
    | 'info'
    | 'success'
    | 'warning'
    | 'destructive'
    | 'primary'
    | 'cyan'
    | 'magenta'
    | 'yellow'
    | 'black'

// ─── Status resolver ──────────────────────────────────────────────────────────

interface StatusStyle {
    label: string
    intent: BadgeIntent
}

/**
 * STATUS_MAP — canonical mapping of business status strings to visual intent + label.
 * The single authoritative source replacing all local getStatusColor/getStatusVariant helpers.
 *
 * To add a new status: add one entry here. Do NOT add local helpers in feature components.
 */
export const STATUS_MAP: Record<string, StatusStyle> = {
    // ── Lifecycle & Documents ────────────────────────────────────────────
    DRAFT:          { label: 'Borrador',     intent: 'info' },
    APPROVED:       { label: 'Aprobado',     intent: 'warning' },
    CONFIRMED:      { label: 'Confirmado',   intent: 'success' },
    EXECUTED:       { label: 'Ejecutada',    intent: 'success' },
    PAID:           { label: 'Pagado',       intent: 'success' },
    CANCELLED:      { label: 'Cancelado',    intent: 'destructive' },
    VOIDED:         { label: 'Anulado',      intent: 'destructive' },

    // ── Cheques ──────────────────────────────────────────────────────────
    IN_PORTFOLIO:   { label: 'En Cartera',   intent: 'info' },
    DEPOSITED:      { label: 'Depositado',   intent: 'warning' },
    CLEARED:        { label: 'Cobrado',      intent: 'success' },
    BOUNCED:        { label: 'Protestado',   intent: 'destructive' },
    POSTED:         { label: 'Publicado',    intent: 'success' },
    REVERSAL:       { label: 'Reversión',    intent: 'primary' },
    PAYMENT_PENDING:{ label: 'Pago Pendiente', intent: 'warning' },

    // ── Progress / Logistics ─────────────────────────────────────────────
    PARTIAL:        { label: 'Parcial',      intent: 'warning' },
    DELIVERED:      { label: 'Entregado',    intent: 'success' },
    SENT:           { label: 'Enviado',      intent: 'info' },
    RECEIVED:       { label: 'Recibido',     intent: 'success' },

    // ── Production ────────────────────────────────────────────────────────
    IN_PROGRESS:    { label: 'En Proceso',   intent: 'warning' },
    FINISHED:       { label: 'Finalizado',   intent: 'success' },
    REJECTED:       { label: 'Rechazado',    intent: 'destructive' },
    MANUFACTURING:  { label: 'Fabricando',   intent: 'primary' },
    // WorkOrder stages
    MATERIAL_ASSIGNMENT:    { label: 'Asig. Materiales',   intent: 'info' },
    MATERIAL_APPROVAL:      { label: 'Aprob. Stock',       intent: 'warning' },
    OUTSOURCING_ASSIGNMENT: { label: 'Asig. Tercerizados',  intent: 'info' },
    PREPRESS:               { label: 'Pre-Impresión',      intent: 'primary' },
    PRESS:                  { label: 'Impresión',          intent: 'primary' },
    POSTPRESS:              { label: 'Post-Impresión',     intent: 'primary' },
    OUTSOURCING_VERIFICATION:{ label: 'Verif. Tercerizados', intent: 'info' },
    RECTIFICATION:          { label: 'Rectificación',      intent: 'warning' },

    // ── Financial / Treasury / Reconciliation ─────────────────────────────
    COMPLETED:      { label: 'Completado',   intent: 'success' },
    UNRECONCILED:   { label: 'Sin Conciliar',intent: 'info' },
    MATCHED:        { label: 'Sugerido',     intent: 'info' },
    RECONCILED:     { label: 'Conciliado',   intent: 'success' },
    DISPUTED:       { label: 'Disputado',    intent: 'destructive' },
    EXCLUDED:       { label: 'Excluido',     intent: 'neutral' },
    OPEN:           { label: 'Abierto',      intent: 'success' },
    RESOLVED:       { label: 'Resuelto',     intent: 'success' },
    DISMISSED:      { label: 'Descartado',   intent: 'neutral' },
    CLOSED:         { label: 'Cerrado',      intent: 'info' },
    CLOSING:        { label: 'En Cierre',    intent: 'warning' },
    UNDER_REVIEW:   { label: 'En Revisión',  intent: 'warning' },
    SETTLED:        { label: 'Liquidado',    intent: 'success' },
    INVOICED:       { label: 'Facturado',    intent: 'info' },
    PENDING:        { label: 'Pendiente',    intent: 'warning' },
    PROCESSING:     { label: 'Procesando',  intent: 'primary' },
    FAILED:         { label: 'Fallido',     intent: 'destructive' },

    // ── Subscription / Employee ──────────────────────────────────────────
    ACTIVE:         { label: 'Activo',       intent: 'success' },
    INACTIVE:       { label: 'Inactivo',     intent: 'neutral' },
    DESCONTADO:     { label: 'Descontado',   intent: 'success' },
    PAUSED:         { label: 'Pausado',      intent: 'warning' },
    EXPIRED:        { label: 'Vencido/a', intent: 'warning' },

    // ── Semantic universals ───────────────────────────────────────────────
    SUCCESS:        { label: 'Completado',   intent: 'success' },
    INFO:           { label: 'Info',         intent: 'info' },
    WARNING:        { label: 'Advertencia',  intent: 'warning' },
    ERROR:          { label: 'Error',        intent: 'destructive' },
    DESTRUCTIVE:    { label: 'Eliminado',    intent: 'destructive' },
    NEUTRAL:        { label: 'Pendiente',    intent: 'neutral' },
    NOT_APPLICABLE: { label: 'No aplica',    intent: 'neutral' },

    // ── Accounting — Account Types ────────────────────────────────────────
    ASSET:          { label: 'Activo',       intent: 'info' },
    LIABILITY:      { label: 'Pasivo',       intent: 'warning' },
    EQUITY:         { label: 'Patrimonio',   intent: 'neutral' },
    INCOME:         { label: 'Ingreso',      intent: 'success' },
    EXPENSE:        { label: 'Gasto',        intent: 'destructive' },

    // ── Credit / Risk ─────────────────────────────────────────────────────
    RISK_LOW:       { label: 'Riesgo Bajo',  intent: 'success' },
    RISK_MEDIUM:    { label: 'Riesgo Medio', intent: 'warning' },
    RISK_HIGH:      { label: 'Riesgo Alto',  intent: 'warning' },
    RISK_CRITICAL:  { label: 'Riesgo Crítico', intent: 'destructive' },

    ORIGIN_MANUAL:           { label: 'Manual',    intent: 'info' },
    ORIGIN_FALLBACK:         { label: 'Fallback',  intent: 'warning' },
    ORIGIN_CREDIT_PORTFOLIO: { label: 'Cartera',   intent: 'success' },

    WRITTEN_OFF:   { label: 'Castigado',  intent: 'destructive' },
    WRITE_OFF:     { label: 'Castigado',  intent: 'destructive' },
    CURRENT:       { label: 'Vigente',    intent: 'success' },
    OVERDUE_30:    { label: '1-30 Días',  intent: 'warning' },
    OVERDUE_60:    { label: '31-60 Días', intent: 'warning' },
    OVERDUE_90:    { label: '61-90 Días', intent: 'destructive' },
    OVERDUE_90PLUS:{ label: '+90 Días',   intent: 'destructive' },
    OVERDUE:       { label: 'Vencida',    intent: 'destructive' },
    CANCELED:      { label: 'Anulada',    intent: 'neutral' },
    REFINANCED:    { label: 'Refinanciado', intent: 'info' },
    DEFAULTED:     { label: 'En Mora',    intent: 'destructive' },
    SUSPENDED:     { label: 'Suspendida', intent: 'neutral' },

    // ── HR ────────────────────────────────────────────────────────────────
    AUSENTISMO:        { label: 'Ausentismo',     intent: 'destructive' },
    LICENCIA:          { label: 'Licencia',        intent: 'info' },
    PERMISO_SIN_GOCE:  { label: 'Permiso s/Goce', intent: 'warning' },
    AUSENCIA_HORAS:    { label: 'Horas',           intent: 'neutral' },
    DISCOUNTED:        { label: 'Descontado',      intent: 'success' },

    // ── Contact Types ─────────────────────────────────────────────────────
    CUSTOMER: { label: 'Cliente',    intent: 'info' },
    SUPPLIER: { label: 'Proveedor',  intent: 'primary' },
    BOTH:     { label: 'Ambos',      intent: 'success' },
    RELATED:  { label: 'Relacionado',intent: 'warning' },

    // ── Pricing Rules ─────────────────────────────────────────────────────
    RULE_ACTIVE:   { label: 'Activa',   intent: 'success' },
    RULE_EXPIRED:  { label: 'Vencida',  intent: 'neutral' },
    RULE_SCHEDULED: { label: 'Programada', intent: 'info' },
    RULE_INACTIVE: { label: 'Inactiva', intent: 'neutral' },
    VARIANT_NO_PRICE: { label: 'Sin precio', intent: 'warning' },
    VARIANT_NOT_FOR_SALE: { label: 'Fuera de venta', intent: 'neutral' },

    // ── Lowercase fallbacks (legacy support) ──────────────────────────────
    active:   { label: 'Activo',   intent: 'primary' },
    inactive: { label: 'Inactivo', intent: 'neutral' },
}

export interface ResolvedStatus {
    intent: BadgeIntent
    label: string
}

/**
 * resolveStatus — translates a business status string into badge props.
 * Case-insensitive. Falls back to neutral intent + raw status string.
 *
 * Usage:
 *   const { intent, label } = resolveStatus('PAID')
 *   // → { intent: 'success', label: 'Pagado' }
 */
export function resolveStatus(status: string | null | undefined): ResolvedStatus {
    if (!status) return { intent: 'neutral', label: '' }

    const upper = status.toUpperCase()
    const match = STATUS_MAP[upper] ?? STATUS_MAP[status]

    return match
        ? { intent: match.intent, label: match.label }
        : { intent: 'neutral', label: status }
}

// ─── Entity resolver ──────────────────────────────────────────────────────────

export interface ResolvedEntity {
    displayCode: string
    icon: LucideIcon | null
}

/**
 * resolveEntity — translates entity registry label + data into badge props.
 * Reads ENTITY_REGISTRY for icon and display format. The link is built by `EntityBadge` (`documentHref`,
 * ADR-0168): this module is imported by `lib/utils` and must not depend on the drawer registry.
 */
export function resolveEntity(label: string, data: Record<string, unknown>): ResolvedEntity {
    const metadata = getEntityMetadata(label)
    const displayCode = formatEntityDisplay(label, data)

    return {
        displayCode,
        icon: (metadata?.icon as LucideIcon | null) ?? null,
    }
}

// ----------------------------------------------------------------------
// CATEGORY & ENUM MAPPINGS (for Chip.Category)
// ----------------------------------------------------------------------

export type CategoryDomain = 'product_type' | 'tax_type' | 'transaction_type' | 'dte_type' | 'contact_type' | 'payment_method' | 'account_type' | 'channel' | 'absence_type' | 'user_role'

interface CategoryEntry {
    intent: BadgeIntent
    label: string
    icon?: string
}

const CATEGORY_MAP: Record<CategoryDomain, Record<string, CategoryEntry>> = {
    product_type: {
        'STORABLE': { intent: 'info', label: 'Bien' },
        'MANUFACTURABLE': { intent: 'success', label: 'Fabricable' },
        'SERVICE': { intent: 'primary', label: 'Servicio' },
    },
    tax_type: {
        'EXEMPT': { intent: 'success', label: 'Exento' },
        'IVA': { intent: 'info', label: 'IVA' },
        'RETENTION': { intent: 'warning', label: 'Retención' },
    },
    transaction_type: {
        'PAYMENT': { intent: 'success', label: 'Pago' },
        'REFUND': { intent: 'destructive', label: 'Reembolso' },
        'ADJUSTMENT': { intent: 'warning', label: 'Ajuste' },
    },
    contact_type: {
        'CUSTOMER': { intent: 'info', label: 'Cliente' },
        'SUPPLIER': { intent: 'primary', label: 'Proveedor' },
        'RELATED':  { intent: 'warning', label: 'Relacionado' },
        'PARTNER':  { intent: 'warning', label: 'Socio' },
        'EMPLOYEE': { intent: 'success', label: 'Empleado' },
        'USER':     { intent: 'info', label: 'Usuario' },
        'CARRIER':  { intent: 'neutral', label: 'Transportista' },
        'NONE':     { intent: 'neutral', label: 'Sin Roles' },
    },
    dte_type: {
        // Fallback for strings from backend
    },
    payment_method: {
        'CASH':          { intent: 'cyan', label: 'Efectivo', icon: 'Banknote' },
        'CARD':          { intent: 'magenta', label: 'Tarjeta', icon: 'CreditCard' },
        'CARD_TERMINAL': { intent: 'magenta', label: 'Terminal de cobro', icon: 'Smartphone' },
        'DEBIT_CARD':    { intent: 'magenta', label: 'Débito', icon: 'CreditCard' },
        'CREDIT_CARD':   { intent: 'magenta', label: 'Crédito', icon: 'CreditCard' },
        'TRANSFER':      { intent: 'yellow', label: 'Transferencia', icon: 'Landmark' },
        'CHECK':         { intent: 'black', label: 'Cheque', icon: 'FileCheck' },
        'OTHER':         { intent: 'neutral', label: 'Otro', icon: 'MoreHorizontal' },
    },
    account_type: {
        'ASSET':    { intent: 'info',       label: 'Activo' },
        'LIABILITY':{ intent: 'warning',    label: 'Pasivo' },
        'EQUITY':   { intent: 'neutral',    label: 'Patrimonio' },
        'INCOME':   { intent: 'success',    label: 'Ingresos' },
        'EXPENSE':  { intent: 'destructive',label: 'Gastos' },
    },
    channel: {
        'SYSTEM': { intent: 'neutral', label: 'Sistema' },
        'POS':    { intent: 'primary', label: 'Punto de Venta (POS)' },
    },
    absence_type: {
        'AUSENTISMO':       { intent: 'destructive', label: 'Ausentismo' },
        'LICENCIA':         { intent: 'info',        label: 'Licencia' },
        'PERMISO_SIN_GOCE': { intent: 'warning',     label: 'Permiso s/Goce' },
        'AUSENCIA_HORAS':   { intent: 'neutral',     label: 'Horas' },
    },
    // User roles are now dynamic groups (kind=ROLE); unknown names fall through
    // to the default neutral resolver, showing the group name as-is.
    user_role: {} as Record<string, CategoryEntry>,
}

export function resolveCategory(domain: CategoryDomain, value: string): CategoryEntry {
    const map = CATEGORY_MAP[domain]
    const upperValue = value?.toUpperCase() || ''
    
    if (map && map[upperValue]) {
        return map[upperValue]
    }

    return {
        intent: domain === 'dte_type' ? 'primary' : 'neutral',
        label: value || 'Desconocido'
    }
}
