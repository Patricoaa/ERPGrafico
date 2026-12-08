"use client"

import { useState, useMemo } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import dynamic from "next/dynamic"
import { PageHeader } from "@/components/shared"
import { useViewModePreference } from "@/hooks/useViewModePreference"
import {
  ACCOUNTING_TABS,
  getAccountingTab,
  getRcvSubTab,
  resolveAccountingNav,
} from "@/features/accounting/navigation"
import { buildHeaderConfigFromTab } from "@/lib/navigation-helpers"
import { getModuleHeaderConfig } from "@/lib/module-registry"

const AccountingSettingsModal = dynamic(
  () => import("@/features/accounting").then(m => ({ default: m.AccountingSettingsModal })),
  { ssr: false },
)

export function AccountingHeader() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { getViewModeUrl } = useViewModePreference()
  const router = useRouter()
  const wantsSettings = searchParams.get("modal") === "settings"
  const [isSettingsOpen, setIsSettingsOpen] = useState(wantsSettings)
  // El encabezado no se remonta al navegar dentro del módulo: un enlace con `modal=settings` lo abre igual.
  const [seenWantsSettings, setSeenWantsSettings] = useState(wantsSettings)
  if (wantsSettings !== seenWantsSettings) {
    setSeenWantsSettings(wantsSettings)
    if (wantsSettings) setIsSettingsOpen(true)
  }
  const handleSettingsOpenChange = (open: boolean) => {
    setIsSettingsOpen(open)
    if (open || !wantsSettings) return
    // Sin estos parámetros, el mismo enlace puede volver a abrirlo.
    const params = new URLSearchParams(searchParams.toString())
    params.delete("modal")
    params.delete("tab")
    const query = params.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
  }
  const settingsAction = useMemo(() => ({ label: "Configuración de Contabilidad", open: () => setIsSettingsOpen(true) }), [])
  const initialSection = searchParams.get("tab") || undefined

  const { activeValue, subActiveValue } = resolveAccountingNav(pathname)

  const moduleConfig = getModuleHeaderConfig("accounting")

  const tabs = ACCOUNTING_TABS.map((tab) => ({
    value: tab.value,
    label: tab.label,
    iconName: tab.iconName,
    href: tab.href,
    subTabs: tab.subTabs?.map((st) => ({
      value: st.value,
      label: st.label,
      iconName: st.iconName,
      href: st.href,
    })),
  }))

  const navigation = {
    moduleName: moduleConfig?.moduleName ?? "Contabilidad",
    moduleHref: moduleConfig?.moduleHref ?? getViewModeUrl("accounting.account", "/accounting/ledger"),
    tabs,
    activeValue,
    subActiveValue,
  }

  const getHeaderConfig = () => {
    const mainTab = getAccountingTab(activeValue)
    if (!mainTab) {
      return { title: moduleConfig?.headerTitle ?? "Contabilidad", description: moduleConfig?.headerDescription ?? "", iconName: moduleConfig?.iconName ?? "calculator" as const }
    }

    if (activeValue === "rcv" && subActiveValue) {
      const subTab = getRcvSubTab(subActiveValue)
      if (subTab) return buildHeaderConfigFromTab(subTab)
    }

    return buildHeaderConfigFromTab(mainTab)
  }

  const config = getHeaderConfig()

  return (
    <>
      <PageHeader
        title={config.title}
        description={config.description}
        iconName={config.iconName}
        variant="minimal"
        navigation={navigation}
        settings={settingsAction}
      />
      {isSettingsOpen && (
        <AccountingSettingsModal onOpenChange={handleSettingsOpenChange} initialSection={initialSection} />
      )}
    </>
  )
}
