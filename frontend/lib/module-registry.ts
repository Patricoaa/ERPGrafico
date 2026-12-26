import { BookOpen, BookUser, Factory, Package, Receipt, Settings, ShieldCheck, ShoppingCart, TrendingUp, UserCheck, Wallet, type LucideIcon } from "lucide-react"
import { todayBlocks } from "@/lib/today-blocks"
import { getEntityIcon, getEntityIconName, getEntityMetadata } from "@/lib/entity-registry"

export interface ModuleConfig {
  id: string
  label: string
  icon: LucideIcon
  iconName: string
  primaryEntityLabel: string | null
  permission: string | null
  /** Permiso de escritura que indica que la persona trabaja en el módulo, no solo que lo consulta. */
  workPermission?: string
  defaultUrl: string
  /** Título en TopBar/PageHeader para el módulo (ej: "Tesorería") */
  headerTitle: string
  /** Descripción en TopBar/PageHeader para el módulo */
  headerDescription: string
}

export const MODULE_REGISTRY: Record<string, ModuleConfig> = {
  accounting:  { id: "accounting",  label: "Contabilidad",  icon: BookOpen,      iconName: "book-open",      primaryEntityLabel: 'accounting.account',                   permission: "accounting.view_dashboard_accounting", workPermission: "accounting.add_journalentry", defaultUrl: "/accounting/ledger?view=list", headerTitle: "Contabilidad", headerDescription: "Gestión centralizada del plan de cuentas, asientos, periodos y cumplimiento tributario." },
  sales:       { id: "sales",       label: "Ventas",        icon: Receipt,       iconName: "receipt-text",   primaryEntityLabel: 'sales.saleorder',                      permission: "sales.view_dashboard_sales", workPermission: "sales.add_saleorder", defaultUrl: "/sales/docs", headerTitle: "Ventas", headerDescription: "Gestión integral de pedidos, cobranza y cajas POS." },
  contacts:    { id: "contacts",    label: "Contactos",     icon: BookUser,      iconName: "book-user",      primaryEntityLabel: 'contacts.contact',                     permission: "contacts.view_dashboard_contacts",           defaultUrl: "/contacts?view=list", headerTitle: "Contactos", headerDescription: "Gestión de clientes, proveedores y contactos comerciales." },
  inventory:   { id: "inventory",   label: "Inventario",    icon: Package,        iconName: "package",        primaryEntityLabel: 'inventory.product',                    permission: "inventory.view_dashboard_inventory", workPermission: "inventory.add_stockmove", defaultUrl: "/inventory/products?view=card", headerTitle: "Inventario", headerDescription: "Gestión centralizada de productos, existencias, almacenes y configuración." },
  production:  { id: "production",  label: "Producción",    icon: Factory,       iconName: "factory",        primaryEntityLabel: 'production.workorder',                  permission: "production.view_dashboard_production", workPermission: "production.change_workorder", defaultUrl: "/production/orders?view=card", headerTitle: "Producción", headerDescription: "Gestión de órdenes de producción, listas de materiales y control de fabricación." },
  treasury:    { id: "treasury",    label: "Tesorería",     icon: Wallet,        iconName: "wallet",        primaryEntityLabel: null,                                   permission: "treasury.view_dashboard_treasury", workPermission: "treasury.add_treasurymovement", defaultUrl: "/treasury/operaciones/movements?view=card", headerTitle: "Tesorería", headerDescription: "Gestión centralizada de cuentas, movimientos y conciliación bancaria." },
  purchasing:  { id: "purchasing",  label: "Compras",       icon: ShoppingCart,  iconName: "shopping-cart",  primaryEntityLabel: 'purchasing.purchaseorder',             permission: "purchasing.view_dashboard_purchasing", workPermission: "purchasing.add_purchaseorder", defaultUrl: "/purchasing/docs", headerTitle: "Compras", headerDescription: "Gestión integral de órdenes de compra, notas y configuración." },
  finances:    { id: "finances",    label: "Finanzas",      icon: TrendingUp,    iconName: "trending-up",    primaryEntityLabel: null,                                   permission: "finances.view_dashboard_finances",          defaultUrl: "/finances/statements/bs", headerTitle: "Finanzas", headerDescription: "Análisis financiero, presupuestos y estados de resultados." },
  hr:          { id: "hr",          label: "RRHH",          icon: UserCheck,     iconName: "user-check",     primaryEntityLabel: 'hr.employee',                          permission: "hr.view_dashboard_hr", workPermission: "hr.add_employee", defaultUrl: "/hr/employees?view=list", headerTitle: "Recursos Humanos", headerDescription: "Gestión centralizada de personal, inasistencias, anticipos y liquidaciones." },
  security:    { id: "security",    label: "Seguridad",     icon: ShieldCheck,   iconName: "shield-check",  primaryEntityLabel: 'core.user',                            permission: "core.view_user",                            defaultUrl: "/security/users", headerTitle: "Seguridad y Control", headerDescription: "Gestión centralizada de usuarios, roles, permisos y auditoría del sistema." },
  settings:    { id: "settings",    label: "Configuración", icon: Settings,      iconName: "settings",      primaryEntityLabel: null,                                   permission: "core.change_companysettings",              defaultUrl: "/settings", headerTitle: "Configuración Global", headerDescription: "Panel de administración y parámetros transversales del sistema." },
} as const

/** Pantalla «Hoy» (ADR-0246). */
export const TODAY_URL = "/hoy"

/**
 * Prioridad para elegir el inicio. El taller va primero: quien opera varios módulos
 * (gerencia, superusuario) empieza en las órdenes de trabajo.
 */
const HOME_MODULE_ORDER = ["production", "inventory", "sales", "purchasing", "accounting", "treasury", "hr", "finances", "contacts", "security", "settings"] as const

/**
 * Pantalla de inicio según los permisos: el primer módulo donde la persona trabaja y, si solo
 * consulta, el primero que puede ver. `null` si no tiene acceso a ninguno.
 */
export function getHomeUrl(can: (permission: string) => boolean): string | null {
  // ADR-0246: quien tiene bloques de trabajo empieza en «Hoy».
  if (todayBlocks(can).length > 0) return TODAY_URL
  const visible = HOME_MODULE_ORDER.map((id) => MODULE_REGISTRY[id]).filter(
    (mod) => !mod.permission || can(mod.permission),
  )
  const home = visible.find((mod) => mod.workPermission && can(mod.workPermission)) ?? visible[0]
  return home?.defaultUrl ?? null
}

export function getModuleConfig(id: string): ModuleConfig | undefined {
  return MODULE_REGISTRY[id]
}

export function getModuleDefaultUrl(id: string): string {
  return MODULE_REGISTRY[id]?.defaultUrl ?? "/"
}

export function getModuleIcon(id: string): LucideIcon {
  const mod = MODULE_REGISTRY[id]
  if (mod?.primaryEntityLabel) return getEntityIcon(mod.primaryEntityLabel)
  return mod?.icon ?? Package
}

export function getModuleIconName(id: string): string {
  const mod = MODULE_REGISTRY[id]
  if (mod?.primaryEntityLabel) return getEntityIconName(mod.primaryEntityLabel)
  return mod?.iconName ?? 'package'
}

/** Obtiene config para Header del módulo (moduleName, moduleHref, headerTitle, headerDescription) */
export function getModuleHeaderConfig(id: string) {
  const mod = MODULE_REGISTRY[id]
  if (!mod) return null
  return {
    moduleName: mod.label,
    moduleHref: mod.defaultUrl,
    headerTitle: mod.headerTitle,
    headerDescription: mod.headerDescription,
    iconName: mod.iconName,
  }
}
/** Id de módulo al que pertenece la ruta (`/sales/...` → `sales`), o `undefined` si no es un módulo. */
export function getModuleIdFromPath(pathname: string | null | undefined): string | undefined {
  const segment = (pathname ?? "").split("/").filter(Boolean)[0]
  return segment && segment in MODULE_REGISTRY ? segment : undefined
}

/**
 * Módulo donde "vive" una entidad: el primer segmento de su `listUrl` en el registro de entidades
 * (`sales.saleorder` → `/sales/dtes/orders` → Ventas). `undefined` si la ruta no pertenece a un módulo.
 */
export function getEntityModule(label: string): ModuleConfig | undefined {
  const id = getModuleIdFromPath(getEntityMetadata(label)?.listUrl)
  return id ? MODULE_REGISTRY[id] : undefined
}
