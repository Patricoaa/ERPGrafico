"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { showApiError } from "@/lib/errors"
import { staleTime } from "@/lib/query-config"
import { nextcloudApi, type NextcloudSettingsPayload } from "./nextcloudApi"

export const NEXTCLOUD_SETTINGS_QUERY_KEY = ["nextcloud-settings"]
export const NEXTCLOUD_STATUS_QUERY_KEY = ["nextcloud-status"]

/** Integraciones → Nextcloud (ADR-0227). Lo usa solo quien administra la configuración. */
export function useNextcloudSettings() {
    const queryClient = useQueryClient()
    const { data: settings, isLoading } = useQuery({
        queryKey: NEXTCLOUD_SETTINGS_QUERY_KEY,
        queryFn: nextcloudApi.getSettings,
        staleTime: staleTime.slow,
    })
    const update = useMutation({
        mutationFn: (payload: NextcloudSettingsPayload) => nextcloudApi.updateSettings(payload),
        onSuccess: (saved) => {
            queryClient.setQueryData(NEXTCLOUD_SETTINGS_QUERY_KEY, saved)
            void queryClient.invalidateQueries({ queryKey: NEXTCLOUD_STATUS_QUERY_KEY })
            toast.success("Configuración de Nextcloud guardada")
        },
        onError: (error) => showApiError(error, "No se pudo guardar la configuración de Nextcloud"),
    })
    const test = useMutation({
        mutationFn: nextcloudApi.test,
        onError: (error) => showApiError(error, "No se pudo probar la conexión"),
    })
    return {
        settings,
        isLoading,
        updateSettings: update.mutateAsync,
        isUpdating: update.isPending,
        testConnection: test.mutateAsync,
        isTesting: test.isPending,
    }
}

/** ¿Hay integración activa y a qué servidor apuntan los enlaces? Disponible para cualquier usuario. */
export function useNextcloudStatus() {
    const { data, isLoading } = useQuery({
        queryKey: NEXTCLOUD_STATUS_QUERY_KEY,
        queryFn: nextcloudApi.getStatus,
        staleTime: staleTime.stable,
    })
    return { enabled: data?.enabled ?? false, baseUrl: data?.base_url ?? "", isLoading }
}

/** Contenido de una carpeta de Nextcloud. Solo corre con `enabled` (el explorador abierto). */
export function useNextcloudBrowse(path: string, enabled: boolean) {
    const { data, isFetching, error, refetch } = useQuery({
        queryKey: ["nextcloud-browse", path],
        queryFn: () => nextcloudApi.browse(path),
        enabled,
        staleTime: staleTime.volatile,
        retry: false,
    })
    return { entries: data?.entries ?? [], isLoading: isFetching, error, refetch }
}
