"use client"

import type React from "react"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { FadeIn } from "@/components/shared"
import { POSSessionsClientView } from "./POSSessionsClientView"
import PosTerminalClientView from "./PosTerminalClientView"

interface SalesPosLayoutProps {
    activeTab: string
    createAction?: React.ReactNode
}

// Imports normales: es el contenido principal de la ruta, y su carga la dibuja la colección (ADR-0247).
export const SalesPosLayout: React.FC<SalesPosLayoutProps> = ({ activeTab, createAction }) => {
    return (
        <Tabs value={activeTab} className="h-full flex flex-col">
            <TabsContent value="cajas" className="mt-0 outline-none flex-1 min-h-0">
                <FadeIn className="h-full">
                    <PosTerminalClientView createAction={activeTab === "cajas" ? createAction : undefined} />
                </FadeIn>
            </TabsContent>

            <TabsContent value="sessions" className="mt-0 outline-none flex-1 min-h-0">
                <FadeIn className="h-full">
                    <POSSessionsClientView hideHeader />
                </FadeIn>
            </TabsContent>
        </Tabs>
    )
}

export default SalesPosLayout
