import api from "@/lib/api"
import type { AttachmentValue } from "@/components/shared"
import type { NotificationRule, WorkflowRule } from "@/types/entities"

/**
 * Resolves a media URL from the backend.
 * If the path is relative (starts with /media/), it prepends the backend host.
 * If the path is already absolute, it returns it as-is.
 */
export function resolveMediaUrl(path: string | null | undefined): string | null {
  if (!path) return null
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path
  }

  // Derive backend host from baseURL (stripping /api/ if present)
  const rawBaseURL = process.env.NEXT_PUBLIC_API_URL || ''
  const backendHost = rawBaseURL.replace(/\/api\/?$/, '')

  // Ensure the path starts with a slash
  const normalizedPath = path.startsWith('/') ? path : `/${path}`

  return `${backendHost}${normalizedPath}`
}

// ─── Sub-types ────────────────────────────────────────────

/** Minimal user data embedded in task responses */
export interface TaskUserData {
    id: number
    username: string
    first_name?: string
    last_name?: string
}

/** File attachment returned by the API */
export interface TaskAttachment {
    id: number
    /** `FILE` (por defecto) o una referencia: sin `file` descargable. */
    kind?: 'FILE' | 'ENTITY' | 'NEXTCLOUD'
    target?: { label: string; id: number } | { file_id: number; path: string } | null
    file: string
    original_filename: string
}

/**
 * Freeform context payload that varies per task type.
 * Typed with known keys; unlisted keys use `unknown` via index signature.
 */
export interface TaskContextData {
    // Common
    stage?: string
    order_type?: 'sale' | 'purchase' | string
    order_number?: string | number
    order_total?: number | string
    contact_name?: string
    delivery_date?: string
    is_invoice?: boolean
    prefix?: string
    action_name?: string
    // Tax tasks
    year?: string | number
    month?: string | number
    // Credit POS
    customer_id?: number
    customer_name?: string
    customer_debt?: number | string
    explicit_credit?: number | string
    credit_available?: number | string
    pos_credit?: number | string
    required_credit?: number | string
    is_default_customer?: boolean
    // Hub / sales
    sale_order_id?: number
    [key: string]: unknown
}

// ─── Core Interfaces ──────────────────────────────────────

/** Registro de una tarea o aviso (ADR-0262). `display_id` es su código visible («OCS-4»). */
export interface InboxTarget {
    label: string
    id: number
    /** Falta si el registro ya no existe. */
    display_id?: string
    /** Con qué reconocerlo: cliente de la OV, proveedor de la OCS… `null` sin permiso para verlo. */
    reference?: string | null
}

export interface Task {
    id: number
    title: string
    description: string
    task_type: string
    status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED' | 'CANCELLED'
    priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
    assigned_to: number | null
    assigned_to_data?: TaskUserData
    assigned_group?: number | null
    assigned_group_name?: string
    created_by: number | null
    created_by_data?: TaskUserData
    created_at: string
    due_date?: string
    object_id?: number
    completed_by?: number | null
    completed_by_data?: TaskUserData
    completed_at?: string
    notes?: string
    attachments_data?: TaskAttachment[]
    /** Append-only history (approved, rejected, reopened…), oldest first. */
    events_data?: TaskEvent[]
    data?: TaskContextData
    /** Registro que abre la tarea; `null` en las que no tienen (F29, cierre de período). */
    target?: InboxTarget | null
}

export interface TaskDecisionResult {
    status: 'pending' | 'completed' | 'rejected'
    approvals_received: number
    approvals_required: number
}

export interface TaskEvent {
    id: number
    action: 'COMPLETED' | 'REJECTED' | 'REOPENED'
    user: number | null
    user_name: string | null
    notes: string
    /** Confirmations ticked with this action, e.g. { design_approved: true }. */
    confirmations: Record<string, boolean>
    attachments_data: TaskAttachment[]
    created_at: string
}

export interface Notification {
    id: number
    title: string
    message: string
    type: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR'
    read: boolean
    /** Destino que no es un documento (p. ej. `/sales/pos?draftId=`). */
    link?: string
    /** Registro que abre la notificación (ADR-0168): `navigator.open(target)`. */
    target?: InboxTarget | null
    notification_type?: string
    /** Contexto libre; los comentarios (ADR-0111) envían `{ label, id, comment_id, thread_id }`. */
    data?: Record<string, unknown>
    created_at: string
}

export interface TaskAssignmentRule {
    id: number
    task_type: string
    description: string
    assigned_user: number | null
    assigned_user_data?: TaskUserData
    assigned_group: number | null
    assigned_group_data?: { id: number; name: string } | null
}

// ─── API Param & Payload types ────────────────────────────

export interface TaskQueryParams {
    category?: 'APPROVAL' | 'TASK' | string
    status?: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED' | 'CANCELLED'
    task_type?: string
    assigned_to?: number
    limit?: number
    offset?: number
}

export interface AssignmentRulePayload {
    task_type: string
    assigned_user: number | null
    assigned_group: number | null
}

export interface NotificationRulePayload {
    notification_type: string
    assigned_user?: number | null
    assigned_group?: number | null
    notify_creator?: boolean
    [key: string]: unknown
}

// ─── API Functions ────────────────────────────────────────

// Tasks
export const getTasks = async (params: TaskQueryParams = {}): Promise<Task[]> => {
    const response = await api.get<{ results: Task[] }>('workflow/tasks/', { params })
    return response.data.results
}

/**
 * Total real de tareas que cumplen el filtro (`count` del sobre paginado): `getTasks` solo trae la
 * primera página (50), así que contar sus resultados topaba la insignia de la Bandeja en 50.
 */
export const countTasks = async (params: TaskQueryParams = {}): Promise<number> => {
    const response = await api.get<{ count: number }>('workflow/tasks/', { params: { ...params, page_size: 1 } })
    return response.data.count
}

/**
 * Fetch del detalle de una task. Imperativo, usado en polls de estado
 * (p.ej. wizard de venta esperando aprobación de crédito).
 */
export const getTask = async <T = Task>(taskId: number | string): Promise<T> => {
    const response = await api.get<T>(`workflow/tasks/${taskId}/`)
    return response.data
}

export const completeTask = async (id: number, notes?: string, attachments?: readonly AttachmentValue[], confirmations?: Record<string, boolean>): Promise<TaskDecisionResult> => {
    const formData = new FormData()
    if (notes) formData.append('notes', notes)
    if (confirmations && Object.keys(confirmations).length > 0) formData.append('confirmations', JSON.stringify(confirmations))
    for (const item of attachments ?? []) {
        if (item.kind === 'upload') formData.append('attachments', item.file)
        else if (item.kind === 'nextcloud') formData.append('nextcloud_refs', `${item.fileId}:${item.path}`)
    }
    // Sin declarar multipart, el `Content-Type` JSON del cliente hace que axios serialice el
    // formulario y los archivos se pierdan. Sin nada que enviar va un JSON vacío: el servidor
    // rechaza con 400 un multipart sin campos (la aprobación de stock no lleva evidencia).
    const url = `workflow/tasks/${id}/complete/`
    const response = formData.keys().next().done
        ? await api.post<TaskDecisionResult>(url, {})
        : await api.post<TaskDecisionResult>(url, formData, { headers: { 'Content-Type': 'multipart/form-data' } })
    return response.data
}

export const rejectTask = async (id: number, notes?: string): Promise<TaskDecisionResult> => {
    const response = await api.post<TaskDecisionResult>(`workflow/tasks/${id}/reject/`, { notes })
    return response.data
}

export const updateTask = async (id: number, payload: Record<string, unknown>): Promise<Task> => {
    const response = await api.patch<Task>(`/workflow/tasks/${id}/`, payload)
    return response.data
}

// Notifications
export const getNotifications = async (): Promise<Notification[]> => {
    const response = await api.get<{ results: Notification[] }>('workflow/notifications/')
    return response.data.results
}

export const getUnreadNotificationCount = async (): Promise<number> => {
    const response = await api.get<{ count: number }>('workflow/notifications/unread_count/')
    return response.data.count
}

export const markNotificationRead = async (id: number): Promise<{ status: string }> => {
    const response = await api.post<{ status: string }>(`workflow/notifications/${id}/mark_read/`)
    return response.data
}

export const markAllNotificationsRead = async (): Promise<{ status: string }> => {
    const response = await api.post<{ status: string }>(`workflow/notifications/mark_all_read/`)
    return response.data
}

// Notification Rules
export const getNotificationRules = async (): Promise<NotificationRule[]> => {
    const response = await api.get<NotificationRule[]>('workflow/notification-rules/')
    // eslint-disable-next-line pagination/no-raw-response-data -- master data, no pagination
    return response.data
}

export const updateNotificationRule = async (id: number, data: NotificationRulePayload): Promise<NotificationRule> => {
    const response = await api.patch<NotificationRule>(`workflow/notification-rules/${id}/`, data)
    return response.data
}

export const createNotificationRule = async (data: NotificationRulePayload): Promise<NotificationRule> => {
    const response = await api.post<NotificationRule>(`workflow/notification-rules/`, data)
    return response.data
}

// Rules (Admin)
export const getAssignmentRules = async (): Promise<WorkflowRule[]> => {
    const response = await api.get<WorkflowRule[]>('workflow/assignment-rules/')
    // eslint-disable-next-line pagination/no-raw-response-data -- master data, no pagination
    return response.data
}

/** Si la persona actual figura en la regla de Aprobaciones de ese tipo de tarea. */
export const getCanApprove = async (taskType: string): Promise<boolean> => {
    const response = await api.get<{ can_approve: boolean }>('workflow/tasks/can-approve/', {
        params: { task_type: taskType },
    })
    return response.data.can_approve
}

export const updateAssignmentRule = async (id: number, data: AssignmentRulePayload): Promise<WorkflowRule> => {
    const response = await api.patch<WorkflowRule>(`workflow/assignment-rules/${id}/`, data)
    return response.data
}

export const createAssignmentRule = async (data: AssignmentRulePayload): Promise<WorkflowRule> => {
    const response = await api.post<WorkflowRule>(`workflow/assignment-rules/`, data)
    return response.data
}

// Workflow Settings
export const updateWorkflowSettings = async (data: Record<string, unknown>): Promise<Record<string, unknown>> => {
    const response = await api.patch<Record<string, unknown>>("/workflow/settings/current/", data)
    return response.data
}

// ─── ApprovalPolicy ───────────────────────────────────────

export interface ApprovalPolicy {
    id: number
    document_type: string
    min_amount: string | null
    required_permission: string
    forbid_self_approval: boolean
    approvals_required: number
    created_at: string
    updated_at: string
}

export interface ApprovalPolicyPayload {
    document_type: string
    min_amount?: string | null
    required_permission?: string
    forbid_self_approval?: boolean
    approvals_required?: number
}

export const getApprovalPolicies = async (): Promise<ApprovalPolicy[]> => {
    const response = await api.get<ApprovalPolicy[]>("/workflow/approval-policies/")
    // eslint-disable-next-line pagination/no-raw-response-data -- ApprovalPolicyViewSet has pagination_class=None (master data).
    return response.data
}

export const saveApprovalPolicy = async (
    payload: ApprovalPolicyPayload & { id?: number }
): Promise<ApprovalPolicy> => {
    if (payload.id) {
        const response = await api.patch<ApprovalPolicy>(`/workflow/approval-policies/${payload.id}/`, payload)
        return response.data
    }
    const response = await api.post<ApprovalPolicy>("/workflow/approval-policies/", payload)
    return response.data
}

export const deleteApprovalPolicy = async (id: number): Promise<void> => {
    await api.delete(`/workflow/approval-policies/${id}/`)
}
