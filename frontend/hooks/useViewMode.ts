"use client"

import { useCallback, useEffect, useRef } from "react"
import { useSearchParams, useRouter, usePathname } from "next/navigation"
import { useViewModePreference } from "./useViewModePreference"
import { useAuth } from "@/contexts/AuthContext"

/**
 * useViewMode — view mode in the URL with per-user persistence via server-side preferences.
 *
 * Priority: URL param (?view=) > saved preference > `defaultView` (the page's choice, ADR-0210).
 *
 * @param entityLabel - Preference key (e.g. 'sales.saleorder')
 * @param defaultView - View shown with no `?view=` and no saved preference. Default: 'list' (the table)
 */
export function useViewMode(entityLabel: string, defaultView: string = 'list') {
  const searchParams = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const { isAuthenticated } = useAuth()
  const { getSavedView, saveViewMode } = useViewModePreference()
  const hasInitialized = useRef(false)

  const urlView = searchParams.get('view')
  const savedView = getSavedView(entityLabel)

  // Priority: URL param > saved preference > default
  const currentView = (urlView ?? savedView ?? defaultView) as string

  // Write the saved preference to the URL once. The preference arrives from a query, so it can
  // resolve after mount: the effect reacts to `savedView`, not only to the first render. An explicit
  // `?view=` always wins and also closes the window, so a later URL change never gets overwritten.
  useEffect(() => {
    if (hasInitialized.current) return
    if (urlView) {
      hasInitialized.current = true
      return
    }
    if (!savedView || !isAuthenticated) return
    hasInitialized.current = true
    const params = new URLSearchParams(searchParams.toString())
    params.set('view', savedView)
    router.replace(`${pathname}?${params.toString()}`, { scroll: false })
  }, [urlView, savedView, isAuthenticated, searchParams, router, pathname])

  // Write to URL without scroll jump, preserving all other params
  const handleViewChange = useCallback((view: string) => {
    const params = new URLSearchParams(searchParams.toString())
    params.set('view', view)
    router.push(`${pathname}?${params.toString()}`, { scroll: false })

    // Persist preference for authenticated users
    if (isAuthenticated) {
      saveViewMode(entityLabel, view)
    }
  }, [searchParams, router, pathname, entityLabel, isAuthenticated, saveViewMode])

  return {
    /** Current active view (read from URL, saved preference, or default) */
    currentView,
    /** Update the view in the URL and persist the preference */
    handleViewChange,
    /** Whether the current view is a custom (non-list) view */
    isCustomView: currentView !== 'list',
  }
}
