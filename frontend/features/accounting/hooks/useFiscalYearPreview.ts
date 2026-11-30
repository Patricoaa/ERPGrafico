"use client"

/**
 * useFiscalYearPreview
 *
 * Datos del preview de cierre de un ejercicio fiscal (`/accounting/fiscal-years/<year>/preview-closing/`).
 * El año lo elige la página (estado local): cerrar un ejercicio es una acción, no un enlace (ADR-0168).
 * `onUnavailable` se llama si el ejercicio no existe o no hay permiso, para que la página suelte la selección.
 */

import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import api from '@/lib/api'
import { type FiscalYearPreviewResult } from '../types'

export function useFiscalYearPreview(year: number | null, onUnavailable: () => void) {
    const { data: entity = null, isLoading } = useQuery<FiscalYearPreviewResult | null>({
        queryKey: ['fiscal-year-preview-closing', year],
        queryFn: async () => {
            if (!year) return null

            try {
                const response = await api.get<FiscalYearPreviewResult>(
                    `/accounting/fiscal-years/${year}/preview-closing/`
                )
                return response.data
            } catch (err: unknown) {
                const status = (err as { response?: { status?: number } })?.response?.status

                if (status === 404) {
                    toast.error('No encontrado', {
                        description: 'El ejercicio fiscal solicitado no existe.',
                    })
                    onUnavailable()
                    return null
                }

                if (status === 403) {
                    toast.error('Sin permiso', {
                        description: 'No tienes permiso para ver este ejercicio fiscal.',
                    })
                    onUnavailable()
                    return null
                }

                toast.error('Error al cargar el preview del cierre', {
                    description: 'Intenta de nuevo o recarga la página.',
                })
                throw err
            }
        },
        staleTime: 0,
        gcTime: 0,
        enabled: !!year,
        retry: (failureCount, err: unknown) => {
            const status = (err as { response?: { status?: number } })?.response?.status
            if (status === 404 || status === 403) return false
            return failureCount < 2
        },
    })

    return {
        entity: year ? (entity ?? null) : null,
        isLoading: !!year && isLoading,
    }
}
