'use client'

import { useEffect, useEffectEvent, useState } from 'react'
import { toast } from 'sonner'
import { useInvoices } from '@/features/billing'
import { getTask } from '@/features/workflow'
import { showApiError } from '@/lib/errors'

const POLL_MS = 5000

/**
 * - `none`: no hace falta o aún no se sabe.
 * - `required`: el cupo no alcanza; falta aprobarla aquí o pedirla.
 * - `waiting`: pedida; `taskId` es nulo mientras se envía.
 * - `approved`: con `taskId` si la aprobó otra persona; sin él, si la aprobó quien cobra.
 */
interface CreditApproval {
    status: 'none' | 'required' | 'waiting' | 'approved'
    taskId: number | null
    reason: string | null
}

export interface InitialCreditApproval {
    taskId?: number | null
    isWaiting?: boolean
    isApproved?: boolean
}

const NONE: CreditApproval = { status: 'none', taskId: null, reason: null }

function initialApproval({ taskId = null, isWaiting, isApproved }: InitialCreditApproval): CreditApproval {
    if (isApproved) return { ...NONE, status: 'approved', taskId }
    return isWaiting && taskId ? { ...NONE, status: 'waiting', taskId } : NONE
}

/** Aprobación del crédito de una venta: pedirla, consultarla cada 5 segundos, darla en la caja u olvidarla. */
export function useCreditApproval(initial: InitialCreditApproval) {
    const { requestCredit } = useInvoices()
    const [approval, setApproval] = useState(() => initialApproval(initial))
    const { status, taskId } = approval

    /** Aplica la respuesta solo si aún se espera esa solicitud: pudo cancelarse entretanto. */
    const settle = (id: number, next: CreditApproval['status']) => setApproval((prev) => {
        if (prev.status !== 'waiting' || prev.taskId !== id) return prev
        return { ...prev, status: next, taskId: next === 'approved' ? id : null }
    })

    const applyTaskStatus = (id: number, taskStatus: string) => {
        if (taskStatus === 'COMPLETED') settle(id, 'approved')
        if (taskStatus === 'REJECTED' || taskStatus === 'CANCELLED') {
            toast.error('La solicitud de crédito fue rechazada.')
            settle(id, 'required')
        }
    }
    const onPolled = useEffectEvent(applyTaskStatus)

    useEffect(() => {
        if (status !== 'waiting' || !taskId) return
        let active = true
        const poll = async () => {
            try {
                const task = await getTask<{ status: string }>(taskId)
                if (active) onPolled(taskId, task.status)
            } catch {
                // Se vuelve a intentar en la próxima consulta.
            }
        }
        void poll()
        const timer = setInterval(() => void poll(), POLL_MS)
        return () => {
            active = false
            clearInterval(timer)
        }
    }, [status, taskId])

    /** Consulta pedida por el cajero: informa también si sigue pendiente. */
    const verify = async (id: number) => {
        try {
            const task = await getTask<{ status: string }>(id)
            applyTaskStatus(id, task.status)
            if (task.status === 'COMPLETED') toast.success('¡Crédito aprobado!')
            else if (task.status !== 'REJECTED' && task.status !== 'CANCELLED') toast.info('Aún está pendiente de autorización...')
        } catch (error) {
            showApiError(error, 'Error al consultar la tarea.')
        }
    }

    const request = async (payload: FormData) => {
        const whileSending = (next: Partial<CreditApproval>) =>
            setApproval((prev) => (prev.status === 'waiting' && prev.taskId === null ? { ...prev, ...next } : prev))
        setApproval((prev) => ({ ...prev, status: 'waiting', taskId: null }))
        try {
            const { task_id } = await requestCredit(payload) as { task_id: number }
            whileSending({ taskId: task_id })
        } catch (error) {
            showApiError(error, 'Error al solicitar aprobación')
            whileSending({ status: 'required' })
        }
    }

    const approveHere = () => {
        setApproval({ ...NONE, status: 'approved' })
        toast.success('Venta aprobada directamente')
    }

    return {
        ...approval,
        requireFor: (reason: string) => setApproval({ ...NONE, status: 'required', reason }),
        request,
        verify,
        approveHere,
        /** Olvida la aprobación completa: la solicitud y la marca de aprobada van siempre juntas. */
        reset: () => setApproval(NONE),
    }
}
