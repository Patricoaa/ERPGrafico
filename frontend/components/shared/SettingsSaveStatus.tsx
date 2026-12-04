"use client"

import React, { createContext, useContext, useEffect, useMemo, useState } from "react"
import { AutoSaveStatusBadge, type AutoSaveStatusBadgeProps } from "./AutoSaveStatusBadge"

interface SettingsSaveStatusValue {
  status: AutoSaveStatusBadgeProps["status"]
  invalidReason: string | null
  lastSavedAt: Date | null
  retry: () => void
}

interface SettingsSaveStatusContextValue extends SettingsSaveStatusValue {
  setStatus: (value: SettingsSaveStatusValue) => void
}

const SettingsSaveStatusContext = createContext<SettingsSaveStatusContextValue | null>(null)

export function SettingsSaveStatusProvider({ children }: { children: React.ReactNode }) {
  const [value, setValue] = useState<SettingsSaveStatusValue>({ status: "idle", invalidReason: null, lastSavedAt: null, retry: () => undefined })
  const setStatus = React.useCallback((next: SettingsSaveStatusValue) => {
    // Bail out when nothing changed: context identity changes on every state
    // write, so redundant writes here would cascade into render loops.
    setValue((prev) =>
      prev.status === next.status &&
      prev.invalidReason === next.invalidReason &&
      prev.lastSavedAt === next.lastSavedAt &&
      prev.retry === next.retry
        ? prev
        : next,
    )
  }, [])
  const context = useMemo(() => ({ ...value, setStatus }), [value, setStatus])
  return <SettingsSaveStatusContext.Provider value={context}>{children}</SettingsSaveStatusContext.Provider>
}

export function useSettingsSaveStatus(value: SettingsSaveStatusValue) {
  const context = useContext(SettingsSaveStatusContext)
  const setStatus = context?.setStatus
  const { status, invalidReason, lastSavedAt, retry } = value
  useEffect(() => {
    setStatus?.({ status, invalidReason, lastSavedAt, retry })
  }, [setStatus, status, invalidReason, lastSavedAt, retry])
}

function SettingsSaveFooter() {
  const context = useContext(SettingsSaveStatusContext)
  if (!context) return null
  return (
    <div className="grid shrink-0">
      <AutoSaveStatusBadge
        status={context.status}
        invalidReason={context.invalidReason}
        lastSavedAt={context.lastSavedAt}
        onRetry={context.retry}
        className="flex-1 rounded-none"
      />
    </div>
  )
}

/**
 * Workspace de un modal de configuración: la vista hace scroll y el estado de
 * guardado queda fijo bajo ella como franja a sangre, sin cubrir el riel. El contenedor padre no debe
 * hacer scroll ni aplicar padding.
 */
export function SettingsSaveBody({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto custom-scrollbar p-4 sm:p-8">
        {children}
      </div>
      <SettingsSaveFooter />
    </>
  )
}
