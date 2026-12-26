"use client"

import { usePathname } from "next/navigation"
import { PageHeader } from "@/components/shared"
import { useDebugToolsAccess, visibleSettingsTabs } from "@/features/settings"

export const SETTINGS_TABS = [
    {
        value: "overview",
        label: "Resumen",
        iconName: "layout-dashboard",
        href: "/settings",
    },
    {
        value: "company",
        label: "Empresa",
        iconName: "building-2",
        href: "/settings/company",
        subTabs: [
            { value: "general", label: "General", iconName: "building", href: "/settings/company/general" },
            { value: "branding", label: "Identidad Visual", iconName: "palette", href: "/settings/company/branding" },
        ]
    },
    {
        value: "accounts",
        label: "Cuentas Contables",
        iconName: "book-open",
        href: "/settings/accounts/ventas",
        subTabs: [
            {
                value: "cuentas",
                label: "Cuentas",
                href: "/settings/accounts/ventas",
                subTabs: [
                    { value: "estructura", label: "Estructura", href: "/settings/accounts/estructura" },
                    { value: "ventas", label: "Ventas", href: "/settings/accounts/ventas" },
                    { value: "facturacion", label: "Facturación", href: "/settings/accounts/facturacion" },
                    { value: "compras", label: "Compras", href: "/settings/accounts/compras" },
                    { value: "inventario", label: "Inventario", href: "/settings/accounts/inventario" },
                    { value: "tesoreria", label: "Tesorería", href: "/settings/accounts/tesoreria" },
                    { value: "rrhh", label: "RRHH", href: "/settings/accounts/rrhh" },
                    { value: "socios", label: "Socios", href: "/settings/accounts/socios" },
                    { value: "impuestos", label: "Impuestos", href: "/settings/accounts/impuestos" },
                ]
            }
        ]
    },
    {
        value: "workflow",
        label: "Workflow",
        iconName: "git-branch",
        href: "/settings/workflow",
        subTabs: [
            { value: "approvals", label: "Aprobaciones", iconName: "check-circle-2", href: "/settings/workflow/approvals" },
            { value: "tasks", label: "Tareas", iconName: "list-todo", href: "/settings/workflow/tasks" },
            { value: "notifications", label: "Notificaciones", iconName: "bell", href: "/settings/workflow/notifications" },
            { value: "policies", label: "Políticas", iconName: "shield-check", href: "/settings/workflow/policies" },
        ]
    },
    {
        value: "integrations",
        label: "Integraciones",
        iconName: "plug",
        href: "/settings/integrations",
        subTabs: [
            { value: "simpleapi", label: "SimpleAPI", iconName: "plug", href: "/settings/integrations/simpleapi" },
            { value: "tuu", label: "TUU", iconName: "credit-card", href: "/settings/integrations/tuu" },
            { value: "nextcloud", label: "Nextcloud", iconName: "cloud", href: "/settings/integrations/nextcloud" },
        ]
    },
]

export function SettingsHeader() {
    const pathname = usePathname()
    const canDebug = useDebugToolsAccess()

    const segments = pathname.split('/').filter(Boolean)
    const currentSegment = segments[1] || 'overview'

    const activeValue = currentSegment
    const subActiveValue = activeValue === 'accounts'
        ? 'cuentas'
        : segments[2] ?? undefined

    const navigation = {
        moduleName: "Configuración Global",
        moduleHref: "/settings",
        tabs: visibleSettingsTabs(SETTINGS_TABS, canDebug),
        activeValue,
        subActiveValue,
    }

    const getHeaderConfig = () => {
        switch (activeValue) {
            case 'company':
                if (subActiveValue === 'branding') {
                    return { 
                        title: "Identidad Visual", 
                        description: "Logotipos, colores corporativos y apariencia de documentos.", 
                        iconName: "palette" 
                    }
                }
                return { 
                    title: "Datos de la Empresa", 
                    description: "Configure la información fiscal, logotipos y presencia de su organización.", 
                    iconName: "building-2" 
                }
            case 'accounts':
                return {
                    title: "Cuentas Contables",
                    description: "Configure las cuentas contables por defecto de cada módulo del sistema.",
                    iconName: "book-open"
                }
            case 'workflow':
                if (subActiveValue === 'tasks') return { title: "Tareas Automáticas", description: "Configuración de responsables y disparadores de tareas.", iconName: "list-todo" }
                if (subActiveValue === 'notifications') return { title: "Notificaciones", description: "Reglas de envío de alertas y correos del sistema.", iconName: "bell" }
                if (subActiveValue === 'approvals') return { title: "Aprobaciones", description: "Quién aprueba cada tipo de documento, por persona o grupo.", iconName: "check-circle-2" }
                if (subActiveValue === 'policies') return { title: "Políticas", description: "Reglas de negocio que el sistema aplica a los documentos.", iconName: "shield-check" }
                return { 
                    title: "Flujos de Trabajo", 
                    description: "Automatización de procesos y reglas de negocio transversales.", 
                    iconName: "git-branch" 
                }
            case 'integrations':
                if (subActiveValue === 'tuu') return { title: "TUU", description: "API keys por proveedor y sincronización de ventas.", iconName: "credit-card" }
                if (subActiveValue === 'nextcloud') return { title: "Nextcloud", description: "Conexión con el almacenamiento de archivos y documentos.", iconName: "cloud" }
                return { title: "SimpleAPI", description: "Credenciales SII, importación del RCV y API keys.", iconName: "plug" }
            default:
                return { 
                    title: "Configuración Global", 
                    description: "Panel de administración y parámetros transversales del sistema.", 
                    iconName: "settings" 
                }
        }
    }

    const config = getHeaderConfig()

    return (
        <PageHeader 
            title={config.title} 
            description={config.description} 
            iconName={config.iconName} 
            variant="minimal" 
            navigation={navigation} 
        />
    )
}
