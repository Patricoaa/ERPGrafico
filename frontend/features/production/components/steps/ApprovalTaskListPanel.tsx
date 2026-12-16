"use client"

import { TaskActionCard } from '@/features/workflow'
import type { WorkOrderTask } from '../../types'
import type { Task } from '@/features/workflow'
import type { AttachmentValue } from '@/components/shared'

interface ApprovalTaskListPanelProps {
  tasks: WorkOrderTask[]
  taskType: string
  canComplete: (task: WorkOrderTask) => boolean
  taskNotes: Record<string | number, string>
  taskAttachments: Record<string | number, AttachmentValue[]>
  onNoteChange: (taskId: string | number, note: string) => void
  onAttachmentsChange: (taskId: string | number, value: AttachmentValue[]) => void
}

/** Renders the approval TaskActionCards for a given task_type filter. */
export function ApprovalTaskListPanel({
  tasks, taskType, canComplete, taskNotes, taskAttachments, onNoteChange, onAttachmentsChange,
}: ApprovalTaskListPanelProps) {
  const filtered = tasks.filter((t) => t.task_type === taskType)
  if (!filtered.length) return null

  return (
    <>
      {filtered.map((task) => (
        <TaskActionCard
          key={task.id}
          task={task as unknown as Task}
          canComplete={canComplete(task)}
          notesValue={taskNotes[task.id] ?? ''}
          attachments={taskAttachments[task.id] ?? []}
          onNotesChange={(val) => onNoteChange(task.id, val)}
          onAttachmentsChange={(value) => onAttachmentsChange(task.id, value)}
        />
      ))}
    </>
  )
}
