export { ApprovalPoliciesView, TaskActionCard, TaskEvidenceControl, TaskInbox, WorkflowSettings } from './components'

export { getTask, completeTask, rejectTask, getTasks, getNotifications, getUnreadNotificationCount, markNotificationRead, markAllNotificationsRead, getApprovalPolicies, saveApprovalPolicy, deleteApprovalPolicy } from './api/workflowApi'
export type { Task, TaskEvent, TaskAttachment, TaskDecisionResult, Notification, ApprovalPolicy, ApprovalPolicyPayload } from './api/workflowApi'

export { useApprovalPolicies, useCanApprove } from './hooks/useWorkflowQueries'
export { usePendingTasksCount } from './hooks/usePendingTasksCount'
export { useSaveApprovalPolicy, useDeleteApprovalPolicy, useCompleteTask, useRejectTask } from './hooks/useWorkflowMutations'
