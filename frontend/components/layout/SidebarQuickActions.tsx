"use client"

import { ArrowUpRight, Store } from "lucide-react"
import { Can } from "@/components/auth"
import { SidebarNavItem } from "./SidebarNavItem"

/**
 * Acceso al Punto de Venta en el pie del panel, sobre Configuración (ADR-0162 Enmienda 3).
 * Las herramientas de apoyo (Buscar, Calculadora, Bandeja) viven en la barra de pestañas.
 */
export function SidebarQuickActions({ collapsed = false }: { collapsed?: boolean }) {
    return (
        <Can permission="sales.view_dashboard_sales">
            <SidebarNavItem
                label="Punto de Venta"
                icon={Store}
                collapsed={collapsed}
                trailing={<ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />}
                onClick={() => window.open("/pos", "_blank")}
            />
        </Can>
    )
}
