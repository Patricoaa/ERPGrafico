"use client"

import { useState, useCallback, type ReactNode } from 'react'
import { LockOpen } from 'lucide-react'
import { BaseModal, CancelButton, FormFooter, SubmitButton } from '@/components/shared'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

interface UseReopenConfirmOptions {
  periodType: 'contable' | 'tributario (F29)'
}

interface UseReopenConfirmReturn {
  confirmAndExecute: (id: number) => void
  dialog: ReactNode
}

export function useReopenConfirm(
  mutationFn: (params: { id: number; reason?: string }) => Promise<unknown>,
  options: UseReopenConfirmOptions,
): UseReopenConfirmReturn {
  const [open, setOpen] = useState(false)
  const [pendingId, setPendingId] = useState<number | null>(null)
  const [reason, setReason] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const confirmAndExecute = useCallback((id: number) => {
    setPendingId(id)
    setReason('')
    setOpen(true)
  }, [])

  const handleConfirm = useCallback(async () => {
    if (pendingId === null) return
    setIsSubmitting(true)
    try {
      await mutationFn({ id: pendingId, reason: reason || undefined })
    } finally {
      setIsSubmitting(false)
      setOpen(false)
      setPendingId(null)
    }
  }, [pendingId, reason, mutationFn])

  const close = useCallback(() => {
    setOpen(false)
    setPendingId(null)
  }, [])

  const dialog = (
    <BaseModal
      open={open}
      onOpenChange={(next) => { if (!next) close() }}
      icon={LockOpen}
      title={`Reabrir período ${options.periodType}`}
      description="Está a punto de reabrir un período cerrado. Esto permitirá modificar documentos en ese período."
      size="sm"
      footer={
        <FormFooter
          actions={
            <>
              <CancelButton onClick={close} disabled={isSubmitting} />
              <SubmitButton onClick={handleConfirm} loading={isSubmitting}>
                Confirmar reapertura
              </SubmitButton>
            </>
          }
        />
      }
    >
      <div className="space-y-2 py-1">
        <Label htmlFor="reopen-reason">Motivo de la reapertura</Label>
        <Input
          id="reopen-reason"
          placeholder="Opcional: indique la razón..."
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          autoFocus
        />
      </div>
    </BaseModal>
  )

  return { confirmAndExecute, dialog }
}
