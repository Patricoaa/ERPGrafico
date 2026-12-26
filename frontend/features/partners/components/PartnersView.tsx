"use client"

import type React from "react"
import { PartnersClientView } from "./PartnersClientView"
import { ProfitDistributionsTab } from "./ProfitDistributionsTab"

interface PartnersViewProps {
    activeTab?: string
    createAction?: React.ReactNode
}

export function PartnersView({
    activeTab = "composition",
    createAction
}: PartnersViewProps) {
    return (
        <div className="h-full flex flex-col overflow-y-auto">
            {activeTab === "composition" && (
                <PartnersClientView
                    createAction={createAction}
                />
            )}

            {activeTab === "distributions" && (
                <ProfitDistributionsTab
                    createAction={createAction}
                />
            )}
        </div>
    )
}
