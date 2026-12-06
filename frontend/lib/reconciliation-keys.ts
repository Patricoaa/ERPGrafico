/** Claves de consulta de la conciliación bancaria. Viven en `lib` porque `treasury` y `finance` las comparten (ADR-0180). */
export const reconciliationKeys = {
    all: ['reconciliation'] as const,
    statements: (params?: Record<string, string>) => [...reconciliationKeys.all, 'statements', params ?? {}] as const,
    statement: (id: number) => [...reconciliationKeys.statements(), id] as const,
    accounts: () => [...reconciliationKeys.all, 'accounts'] as const,
    settings: (accountId?: number) => [...reconciliationKeys.all, 'settings', accountId] as const,

    unreconciledLines: (statementId: number, params: Record<string, unknown> = {}) => [...reconciliationKeys.all, 'unreconciled-lines', statementId, params] as const,
    unreconciledPayments: (accountId: number, params: Record<string, unknown> = {}) => [...reconciliationKeys.all, 'unreconciled-payments', accountId, params] as const,
    lineSuggestions: (lineId: number) => [...reconciliationKeys.all, 'line-suggestions', lineId] as const,
    paymentSuggestions: (paymentId: number) => [...reconciliationKeys.all, 'payment-suggestions', paymentId] as const,
    reconciledLines: (statementId: number, params: Record<string, unknown> = {}) => [...reconciliationKeys.all, 'reconciled-lines', statementId, params] as const,
    simulation: (rule: Record<string, unknown>) => [...reconciliationKeys.all, 'simulation', rule] as const,
}
