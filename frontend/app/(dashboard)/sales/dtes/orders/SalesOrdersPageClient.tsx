"use client"

import { SalesOrdersClientView } from "@/features/sales"

// El enlace profundo `?open=sales.saleorder:{id}` lo abre GlobalModalProvider (ADR-0168).
export default function SalesOrdersPageClient() {
    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <div className="flex-1 min-h-0 flex flex-col">
                <SalesOrdersClientView viewMode="orders" />
            </div>
        </div>
    )
}
