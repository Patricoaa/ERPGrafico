"use client"

import { useMutation, useQuery } from '@tanstack/react-query'
import type { OperatorPurpose } from '@/lib/pos-operator'
import { posApi } from '../api/posApi'
import type { IdentifyOperatorPayload, OperatorPassResponse, PosOperator } from '../types'

export const posOperatorsQueryKey = (sessionId: number | null, purpose: OperatorPurpose | null) =>
    ['posOperators', sessionId, purpose] as const

/** Operadores elegibles para el propósito (ADR-0193); solo consulta mientras el selector está abierto. */
export function useOperators(sessionId: number | null, purpose: OperatorPurpose | null) {
    return useQuery<PosOperator[]>({
        queryKey: posOperatorsQueryKey(sessionId, purpose),
        queryFn: () => posApi.listOperators(sessionId as number, purpose as OperatorPurpose),
        enabled: purpose !== null && sessionId !== null,
        staleTime: 30_000,
    })
}

/** Identifica al operador y devuelve el pase (token en claro, una sola vez). */
export function useIdentifyOperator() {
    return useMutation<OperatorPassResponse, unknown, { sessionId: number; payload: IdentifyOperatorPayload }>({
        mutationFn: ({ sessionId, payload }) => posApi.identifyOperator(sessionId, payload),
    })
}
