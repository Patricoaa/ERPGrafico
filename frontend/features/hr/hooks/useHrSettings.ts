import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
    getGlobalHRSettings,
    updateGlobalHRSettings,
    getPayrollConcepts,
    createPayrollConcept,
    updatePayrollConcept,
    deletePayrollConcept,
    getAFPs,
    createAFP,
    updateAFP,
    deleteAFP,
} from '../api/hrApi'
import type { AFP, PayrollConcept } from '@/types/hr'
import { useRealtime } from '@/features/realtime'
import { staleTime } from '@/lib/query-config'

export const HR_SETTINGS_KEYS = {
    all: ['hr'] as const,
    settings: () => [...HR_SETTINGS_KEYS.all, 'settings'] as const,
    concepts: () => [...HR_SETTINGS_KEYS.all, 'concepts'] as const,
    afps: () => [...HR_SETTINGS_KEYS.all, 'afps'] as const,
}

interface GlobalHRSettings {
    uf_current_value: string
    utm_current_value: string
    min_wage_value: string
    loan_deduction_cap_percent: string
}

export function useHrSettings() {
    const queryClient = useQueryClient()
    const { markLocalMutation } = useRealtime()

    const settingsQuery = useQuery<GlobalHRSettings>({
        queryKey: HR_SETTINGS_KEYS.settings(),
        queryFn: () => getGlobalHRSettings(),
        staleTime: staleTime.slow,
    })

    const conceptsQuery = useQuery<PayrollConcept[]>({
        queryKey: HR_SETTINGS_KEYS.concepts(),
        queryFn: () => getPayrollConcepts(),
        staleTime: staleTime.slow,
    })

    const afpsQuery = useQuery<AFP[]>({
        queryKey: HR_SETTINGS_KEYS.afps(),
        queryFn: () => getAFPs(),
        staleTime: staleTime.reference,
    })

    const updateSettingsMutation = useMutation({
        mutationFn: (data: Record<string, unknown>) => updateGlobalHRSettings(data),
        onSuccess: () => {
            markLocalMutation()
            queryClient.invalidateQueries({ queryKey: HR_SETTINGS_KEYS.settings() })
        },
    })

    const createConceptMutation = useMutation({
        mutationFn: (data: Record<string, unknown>) => createPayrollConcept(data),
        onSuccess: () => {
            markLocalMutation()
            queryClient.invalidateQueries({ queryKey: HR_SETTINGS_KEYS.concepts() })
        },
    })

    const updateConceptMutation = useMutation({
        mutationFn: ({ id, data }: { id: number; data: Record<string, unknown> }) =>
            updatePayrollConcept(id, data),
        onSuccess: () => {
            markLocalMutation()
            queryClient.invalidateQueries({ queryKey: HR_SETTINGS_KEYS.concepts() })
            // Detail loaded by id for the drawer (useRecordById, ADR-0170).
            queryClient.invalidateQueries({ queryKey: ['/hr/concepts'] })
        },
    })

    const deleteConceptMutation = useMutation({
        mutationFn: (id: number) => deletePayrollConcept(id),
        onSuccess: () => {
            markLocalMutation()
            queryClient.invalidateQueries({ queryKey: HR_SETTINGS_KEYS.concepts() })
            queryClient.invalidateQueries({ queryKey: ['/hr/concepts'] })
        },
    })

    const createAfpMutation = useMutation({
        mutationFn: (data: Record<string, unknown>) => createAFP(data),
        onSuccess: () => {
            markLocalMutation()
            queryClient.invalidateQueries({ queryKey: HR_SETTINGS_KEYS.afps() })
        },
    })

    const updateAfpMutation = useMutation({
        mutationFn: ({ id, data }: { id: number; data: Record<string, unknown> }) =>
            updateAFP(id, data),
        onSuccess: () => {
            markLocalMutation()
            queryClient.invalidateQueries({ queryKey: HR_SETTINGS_KEYS.afps() })
        },
    })

    const deleteAfpMutation = useMutation({
        mutationFn: (id: number) => deleteAFP(id),
        onSuccess: () => {
            markLocalMutation()
            queryClient.invalidateQueries({ queryKey: HR_SETTINGS_KEYS.afps() })
        },
    })

    const isLoading = settingsQuery.isLoading || conceptsQuery.isLoading || afpsQuery.isLoading

    return {
        settings: settingsQuery.data ?? null,
        concepts: conceptsQuery.data ?? [],
        afps: afpsQuery.data ?? [],
        isLoading,

        updateSettings: updateSettingsMutation.mutateAsync,
        createConcept: createConceptMutation.mutateAsync,
        updateConcept: (id: number, data: Record<string, unknown>) =>
            updateConceptMutation.mutateAsync({ id, data }),
        deleteConcept: deleteConceptMutation.mutateAsync,
        createAfp: createAfpMutation.mutateAsync,
        updateAfp: (id: number, data: Record<string, unknown>) =>
            updateAfpMutation.mutateAsync({ id, data }),
        deleteAfp: deleteAfpMutation.mutateAsync,

        refetch: () => {
            settingsQuery.refetch()
            conceptsQuery.refetch()
            afpsQuery.refetch()
        },
    }
}
