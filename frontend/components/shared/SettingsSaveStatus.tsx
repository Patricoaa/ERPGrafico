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

export function SettingsSaveHeaderBadge() {
  const context = useContext(SettingsSaveStatusContext)
  if (!context) return null
  return (
    <AutoSaveStatusBadge
      status={context.status}
      invalidReason={context.invalidReason}
      lastSavedAt={context.lastSavedAt}
      onRetry={context.retry}
    />
  )
}
