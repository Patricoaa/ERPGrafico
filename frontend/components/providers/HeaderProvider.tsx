"use client"

import type React from "react";
import { createContext, useContext, useState, useCallback, useMemo } from "react"

import { type LucideIcon } from "lucide-react"
 
export interface SubTabConfig {
    value: string
    label: string
    href: string
    iconName?: string
    permission?: string
    subTabs?: SubTabConfig[]
}

export interface NavigationTabConfig {
    value: string
    label: string
    iconName?: string
    href: string
    permission?: string
    subTabs?: SubTabConfig[]
}

export interface NavigationConfig {
    /** Optional module name to display at the root of the breadcrumbs */
    moduleName?: string
    /** Optional href for the module name */
    moduleHref?: string
    tabs: NavigationTabConfig[]
    activeValue: string
    subActiveValue?: string
    /** Optional deep breadcrumbs added after the dropdowns */
    breadcrumbs?: { label: string; href?: string }[]
}

/** Configuración del módulo: la abre el ⚙ de las herramientas de la barra de pestañas. */
export interface ModuleSettingsAction {
    label: string
    open: () => void
}

export interface HeaderConfig {
    title: string
    description?: string
    iconName?: string
    icon?: LucideIcon
    titleActions?: React.ReactNode
    isLoading?: boolean
    status?: {
        label: string
        type?: 'synced' | 'saving' | 'error' | 'warning' | 'info'
        iconName?: string
        icon?: LucideIcon
    }
    children?: React.ReactNode
    navigation?: NavigationConfig
    settings?: ModuleSettingsAction
}

/** Configuración publicada por el header del módulo + segmento raíz de la ruta donde se publicó. */
export interface ModuleSettings {
    moduleId: string
    settings: ModuleSettingsAction
}

/** Navegación del módulo + segmento raíz de la ruta donde se publicó. */
export interface ModuleNavigation {
    moduleId: string
    navigation: NavigationConfig
}

interface HeaderContextType {
    config: HeaderConfig | null
    /**
     * Última navegación de módulo publicada. A diferencia de `config`, NO se limpia en
     * `clearHeader`: una vista que monta su propio PageHeader sin `navigation`
     * (p. ej. solo para titleActions) no vacía el sidebar (ADR-0079).
     */
    moduleNavigation: ModuleNavigation | null
    /** Igual que `moduleNavigation`: sobrevive a PageHeaders anidados sin `settings`; se descarta al cambiar de módulo. */
    moduleSettings: ModuleSettings | null
    setHeader: (config: HeaderConfig | null) => void
    clearHeader: () => void
}

/** Analítica de la colección en pantalla: su botón vive en las herramientas de la barra de pestañas (ADR-0158). */
export interface AnalyticsAction {
    open: boolean
    onOpen: () => void
}

type RegisterAnalytics = (id: string, action: AnalyticsAction) => () => void

const HeaderContext = createContext<HeaderContextType | undefined>(undefined)
// Contextos aparte: registrar no re-renderiza a quien registra.
const AnalyticsRegisterContext = createContext<RegisterAnalytics | null>(null)
const AnalyticsActionContext = createContext<AnalyticsAction | null>(null)

/** `null` fuera del shell: la colección muestra entonces su propio botón. */
export const useRegisterAnalytics = () => useContext(AnalyticsRegisterContext)
export const useAnalyticsAction = () => useContext(AnalyticsActionContext)

export function HeaderProvider({ children }: { children: React.ReactNode }) {
    const [config, setConfig] = useState<HeaderConfig | null>(null)
    const [moduleNavigation, setModuleNavigation] = useState<ModuleNavigation | null>(null)
    const [moduleSettings, setModuleSettings] = useState<ModuleSettings | null>(null)

    const [analytics, setAnalytics] = useState<readonly (AnalyticsAction & { id: string })[]>([])
    const registerAnalytics = useCallback<RegisterAnalytics>((id, action) => {
        setAnalytics(prev => [...prev.filter(item => item.id !== id), { id, ...action }])
        return () => setAnalytics(prev => prev.filter(item => item.id !== id))
    }, [])

    const setHeader = useCallback((newConfig: HeaderConfig | null) => {
        setConfig(newConfig)
        // setHeader corre en efectos (cliente, tras el commit de la navegación)
        const moduleId = window.location.pathname.split('/').filter(Boolean)[0] || 'dashboard'
        const navigation = newConfig?.navigation
        if (navigation) {
            setModuleNavigation({ moduleId, navigation })
        }
        const settings = newConfig?.settings
        if (settings) {
            setModuleSettings({ moduleId, settings })
        } else if (newConfig) {
            setModuleSettings(prev => (prev && prev.moduleId !== moduleId ? null : prev))
        }
    }, [])

    const clearHeader = useCallback(() => {
        setConfig(null)
    }, [])

    // Header clearing is now handled by PageHeader's cleanup function
    // to avoid race conditions during navigation.

    const value = useMemo(() => ({
        config,
        moduleNavigation,
        moduleSettings,
        setHeader,
        clearHeader
    }), [config, moduleNavigation, moduleSettings, setHeader, clearHeader])

    return (
        <HeaderContext.Provider value={value}>
            <AnalyticsRegisterContext.Provider value={registerAnalytics}>
                <AnalyticsActionContext.Provider value={analytics.at(-1) ?? null}>
                    {children}
                </AnalyticsActionContext.Provider>
            </AnalyticsRegisterContext.Provider>
        </HeaderContext.Provider>
    )
}

export function useHeader() {
    const context = useContext(HeaderContext)
    if (context === undefined) {
        throw new Error("useHeader must be used within a HeaderProvider")
    }
    return context
}
