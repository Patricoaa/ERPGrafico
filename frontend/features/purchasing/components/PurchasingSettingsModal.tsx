"use client"

import { useState } from "react"
import { Settings, FileText } from "lucide-react"
import { BaseModal, DrawerLayout, RailNav, SettingsSaveHeaderBadge, SettingsSaveStatusProvider, type RailNavSection } from "@/components/shared"
import { DteSettingsView } from "@/features/settings"

interface PurchasingSettingsModalProps {
    open?: boolean
    onOpenChange: (open: boolean) => void
    initialSection?: string
}

const sections: RailNavSection[] = [
    {
        label: "Compras",
        items: [
            { label: "DTEs a Recibir", value: "dtes", icon: FileText },
        ],
    },
]

export function PurchasingSettingsModal({
    open = true,
    onOpenChange,
    initialSection = "dtes",
}: PurchasingSettingsModalProps) {
    const [activeSection, setActiveSection] = useState(initialSection)

    return (
        <SettingsSaveStatusProvider>
        <BaseModal
            open={open}
            onOpenChange={onOpenChange}
            title="Configuración de Compras"
            description="Documentos tributarios electrónicos para recepción"
            icon={<Settings className="h-6 w-6 text-primary" />}
            size="full"
            variant="raw"
            hideScrollArea
            className="w-[calc(100vw-1rem)] max-w-[1200px] h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)] rounded-md p-0 gap-0"
            contentClassName="p-0 overflow-hidden"
            headerClassName="px-4 py-3 sm:px-6"
            titleClassName="text-base font-semibold tracking-tight"
            headerActions={<SettingsSaveHeaderBadge />}
        >
            <DrawerLayout
                    leftRail={
                        <RailNav
                            sections={sections}
                            value={activeSection}
                            onValueChange={setActiveSection}
                            ariaLabel="Secciones de configuración de compras"
                        />
                    }
                    leftRailWidth="w-14 sm:w-56"
                    noPadding
                    contentClassName="p-4 sm:p-8 overflow-y-auto custom-scrollbar"
                >
                    <div className="flex-1 min-h-0 min-w-0 flex flex-col">
                        {activeSection === "dtes" && (
                            <DteSettingsView side="receive" />
                        )}
                    </div>
                </DrawerLayout>
        </BaseModal>
        </SettingsSaveStatusProvider>
    )
}
