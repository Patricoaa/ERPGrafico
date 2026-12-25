import { useQuery } from "@tanstack/react-query"
import api from "@/lib/api"
import * as workflowApi from '../api/workflowApi'
import { WORKFLOW_KEYS } from './queryKeys'
import { staleTime } from '@/lib/query-config'

export interface WorkflowRecurrentSettings {
    f29_creation_day?: number
    f29_payment_day?: number
    period_close_day?: number
    low_margin_threshold_percent?: number
    [key: string]: number | undefined
}

/** Alias de `WORKFLOW_KEYS`: consultas y mutaciones deben usar la misma clave o la invalidación no llega. */
export const workflowKeys = {
    rules: WORKFLOW_KEYS.assignmentRules,
    notificationRules: WORKFLOW_KEYS.notificationRules,
    recurrentSettings: WORKFLOW_KEYS.workflowSettings,
}

export function useWorkflowRulesQuery() {
    const { data: rules, isLoading, isError } = useQuery({
        queryKey: workflowKeys.rules(),
        queryFn: workflowApi.getAssignmentRules,
        staleTime: staleTime.slow,
    })
    return { rules: rules ?? [], isLoading, isError }
}

/** Decide si se ofrece aprobar en el acto. El servidor vuelve a comprobarlo. */
export function useCanApprove(taskType: string) {
    const { data } = useQuery({
        queryKey: WORKFLOW_KEYS.canApprove(taskType),
        queryFn: () => workflowApi.getCanApprove(taskType),
        staleTime: staleTime.volatile,
    })
    return { canApprove: data ?? false }
}

export function useNotificationRulesQuery() {
    const { data: notificationRules, isLoading, isError } = useQuery({
        queryKey: workflowKeys.notificationRules(),
        queryFn: workflowApi.getNotificationRules,
        staleTime: staleTime.slow,
    })
    return { notificationRules: notificationRules ?? [], isLoading, isError }
}

export function useWorkflowRecurrentSettingsQuery() {
    const { data: recurrentSettings, isLoading, isError } = useQuery({
        queryKey: workflowKeys.recurrentSettings(),
        queryFn: async () => {
            const res = await api.get("/workflow/settings/current/")
            return res.data as WorkflowRecurrentSettings
        },
        staleTime: staleTime.slow,
    })
    return { recurrentSettings: recurrentSettings ?? undefined, isLoading, isError }
}

export function useTask(taskId: number | string) {
    const { data: task, isLoading, isError } = useQuery({
        queryKey: WORKFLOW_KEYS.taskDetail(taskId),
        queryFn: () => workflowApi.getTask(taskId),
        staleTime: staleTime.volatile,
        enabled: !!taskId,
    })
    return { task: task ?? null, isLoading, isError }
}

export const APPROVAL_POLICIES_KEY = ["workflow-approval-policies"] as const

export function useApprovalPolicies() {
    return useQuery({
        queryKey: APPROVAL_POLICIES_KEY,
        queryFn: workflowApi.getApprovalPolicies,
        staleTime: staleTime.slow,
    })
}
