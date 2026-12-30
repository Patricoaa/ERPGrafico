"use client"

import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import api from '@/lib/api'
import { toDateOnlyISO } from '@/lib/utils'

interface ServerDateResponse {
    datetime: string
    date: string
    year: number
    month: number
    day: number
    timezone: string
    debug_clock?: boolean
    debug_tools?: boolean
}

export function useServerDate() {
    const { data, isLoading, isError } = useQuery({
        queryKey: ['server-time'],
        queryFn: async () => {
            try {
                const response = await api.get<ServerDateResponse>('/core/server-time/')
                return response.data
            } catch (err: unknown) {
                // If the server fails or rate limits, fallback to the local machine time.
                // This prevents the application from breaking over a minor utility endpoint.
                console.warn('Could not fetch server time, falling back to local time', err instanceof Error ? err.message : err)
                const now = new Date()
                return {
                    datetime: now.toISOString(),
                    date: toDateOnlyISO(now),
                    year: now.getFullYear(),
                    month: now.getMonth() + 1,
                    day: now.getDate(),
                    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
                } as ServerDateResponse
            }
        },
        staleTime: 30 * 1000,
        // Solo donde existen herramientas de depuración (dev): detecta cambios del reloj hechos por CLI.
        refetchInterval: (query) => (query.state.data?.debug_tools ? 60 * 1000 : false),
        refetchOnWindowFocus: false,
    })

    const year = data?.year
    const month = data?.month
    const day = data?.day
    const serverDate = useMemo(
        () => (year !== undefined && month !== undefined && day !== undefined ? new Date(year, month - 1, day) : null),
        [year, month, day]
    )

    return {
        serverDate,
        isLoading,
        isError,
        dateString: data?.date || '',
        year: data?.year || null,
        month: data?.month || null,
        datetime: data?.datetime ?? null,
        timezone: data?.timezone ?? null,
        debugClock: data?.debug_clock === true,
        debugTools: data?.debug_tools === true,
    }
}
