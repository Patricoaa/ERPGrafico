import type { NavTabConfig } from "@/lib/navigation-types"
import { ACCOUNTING_TABS } from "@/lib/navigation/accounting"
import { FINANCES_TABS } from "@/lib/navigation/finances"
import { HR_TABS } from "@/lib/navigation/hr"
import { INVENTORY_TABS } from "@/lib/navigation/inventory"
import { PURCHASING_TABS } from "@/lib/navigation/purchasing"
import { SALES_TABS } from "@/lib/navigation/sales"
import { SECURITY_TABS } from "@/lib/navigation/security"
import { TREASURY_TABS } from "@/lib/navigation/treasury"

/** Dos módulos del registro no tienen `navigation.ts`: sus pestañas viven en su header. */
const LOCAL_TABS: Record<string, NavTabConfig[]> = {
    contacts: [{
        value: "contacts",
        label: "Directorio",
        href: "/contacts",
        iconName: "users",
        headerTitle: "Contactos",
        headerDescription: "Directorio de clientes, proveedores y contactos.",
        metadataTitle: "Contactos | ERPGrafico",
    }],
    production: [
        {
            value: "orders",
            label: "Órdenes de Trabajo",
            href: "/production/orders",
            iconName: "clipboard-list",
            headerTitle: "Órdenes de Trabajo",
            headerDescription: "Planificación y seguimiento de procesos fabriles.",
            metadataTitle: "Órdenes de Trabajo | ERPGrafico",
        },
    ],
}

/** Vistas de cada módulo, por id de `MODULE_REGISTRY`. */
export const MODULE_TABS: Record<string, NavTabConfig[]> = {
    accounting: ACCOUNTING_TABS,
    sales: SALES_TABS,
    contacts: LOCAL_TABS.contacts,
    inventory: INVENTORY_TABS,
    production: LOCAL_TABS.production,
    treasury: TREASURY_TABS,
    purchasing: PURCHASING_TABS,
    finances: FINANCES_TABS,
    hr: HR_TABS,
    security: SECURITY_TABS,
}
