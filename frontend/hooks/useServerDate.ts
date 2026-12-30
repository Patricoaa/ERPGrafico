"use client"

import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import api from '@/lib/api'
import { BUSINESS_TIME_ZONE, businessNow, businessToday, msUntilNextBusinessDay, syncServerClock } from '@/lib/business-date'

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
                syncServerClock(response.data.datetime)
                return response.data
            } catch (err: unknown) {
                // If the server fails or rate limits, fallback to this machine's clock, in the business timezone.
                // This prevents the application from breaking over a minor utility endpoint.
                console.warn('Could not fetch server time, falling back to local time', err instanceof Error ? err.message : err)
                const date = businessToday()
                const [year, month, day] = date.split('-').map(Number)
                return {
                    datetime: businessNow().toISOString(),
                    date,
                    year,
                    month,
                    day,
                    timezone: BUSINESS_TIME_ZONE
                } as ServerDateResponse
            }
        },
        staleTime: 30 * 1000,
        // El POS queda abierto toda la noche: se vuelve a pedir al cambiar el día.
        // Con herramientas de depuración (dev), cada minuto: detecta cambios del reloj hechos por CLI.
        refetchInterval: (query) => (query.state.data?.debug_tools ? 60 * 1000 : msUntilNextBusinessDay() + 1000),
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
