"use client"

import { useRef, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { showApiError } from "@/lib/errors"
import { staleTime } from "@/lib/query-config"
import { nextcloudApi, type NextcloudBrowseScope, type NextcloudSettingsPayload } from "./nextcloudApi"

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
export function useNextcloudBrowse(path: string, enabled: boolean, scope: NextcloudBrowseScope = "root") {
    const { data, isFetching, error, refetch } = useQuery({
        queryKey: ["nextcloud-browse", scope, path],
        queryFn: () => nextcloudApi.browse(path, scope),
        enabled,
        staleTime: staleTime.volatile,
        retry: false,
    })
    return { entries: data?.entries ?? [], isLoading: isFetching, error, refetch }
}

export const NEXTCLOUD_ACCOUNT_QUERY_KEY = ["nextcloud-account"]
const POLL_EVERY_MS = 2000
const POLL_GIVE_UP_MS = 5 * 60 * 1000

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))

/** Mi conexión con Nextcloud (ADR-0228): estado, conectar con Login Flow v2 y desconectar. */
export function useNextcloudAccount() {
    const queryClient = useQueryClient()
    const [isWaiting, setIsWaiting] = useState(false)
    // Cada intento tiene su número: cancelar o empezar otro invalida el bucle anterior.
    const attempt = useRef(0)

    const { data: account, isLoading } = useQuery({
        queryKey: NEXTCLOUD_ACCOUNT_QUERY_KEY,
        queryFn: nextcloudApi.getAccount,
        staleTime: staleTime.stable,
    })

    const waitForGrant = async (mine: number) => {
        const deadline = Date.now() + POLL_GIVE_UP_MS
        try {
            while (attempt.current === mine && Date.now() < deadline) {
                await wait(POLL_EVERY_MS)
                if (attempt.current !== mine) return
                const { status } = await nextcloudApi.pollConnect()
                if (status === "connected") {
                    await queryClient.invalidateQueries({ queryKey: NEXTCLOUD_ACCOUNT_QUERY_KEY })
                    toast.success("Nextcloud conectado")
                    return
                }
            }
            if (attempt.current === mine) toast.error("La conexión con Nextcloud caducó. Vuelve a intentarlo.")
        } catch (error) {
            if (attempt.current === mine) showApiError(error, "No se pudo completar la conexión con Nextcloud")
        } finally {
            if (attempt.current === mine) setIsWaiting(false)
        }
    }

    const start = useMutation({
        mutationFn: nextcloudApi.startConnect,
        onSuccess: () => {
            attempt.current += 1
            setIsWaiting(true)
            void waitForGrant(attempt.current)
        },
        onError: (error) => showApiError(error, "No se pudo iniciar la conexión con Nextcloud"),
    })

    const disconnect = useMutation({
        mutationFn: nextcloudApi.disconnect,
        onSuccess: () => {
            queryClient.setQueryData(NEXTCLOUD_ACCOUNT_QUERY_KEY, { connected: false, login_name: "", connected_at: null, last_used_at: null })
            toast.success("Nextcloud desconectado")
        },
        onError: (error) => showApiError(error, "No se pudo desconectar Nextcloud"),
    })

    return {
        account,
        isLoading,
        /** Devuelve la URL donde la persona concede el acceso; empieza a consultar hasta que lo haga. */
        startConnect: start.mutateAsync,
        isStarting: start.isPending,
        isWaiting,
        cancelWaiting: () => {
            attempt.current += 1
            setIsWaiting(false)
        },
        disconnect: disconnect.mutateAsync,
        isDisconnecting: disconnect.isPending,
    }
}

/** Enlaces para abrir un archivo de Nextcloud: web siempre, `nc://` si la persona está conectada. */
export function useOpenNextcloudFile() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: (fileId: number) => nextcloudApi.openLocal(fileId),
        onSuccess: (links) => {
            // Una credencial revocada ya se borró en el servidor: que la pantalla lo refleje.
            if (links.reason === "revoked") void queryClient.invalidateQueries({ queryKey: NEXTCLOUD_ACCOUNT_QUERY_KEY })
        },
    })
}
