import api from "@/lib/api"

export interface AgingBuckets {
    current: number
    overdue_30: number
    overdue_60: number
    overdue_90: number
    overdue_90plus: number
}

export interface CreditContact {
    id: number
    code: string
    display_id: string
    name: string
    tax_id: string
    email: string
    phone: string
    credit_enabled: boolean
    credit_blocked: boolean
    credit_limit: string | null
    credit_days: number
    credit_balance_used: string
    credit_available: string
    credit_aging: AgingBuckets
    credit_auto_blocked: boolean
    credit_risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
    credit_last_evaluated: string | null
    is_default_customer: boolean
}

export interface CreditSummary {
    total_debt: string;
    total_exposure: string;
    potential_loss: string;
    utilization_rate: string;
    current: string;
    overdue_30: string;
    overdue_60: string;
    overdue_90: string;
    overdue_90plus: string;
    count_with_credit: number;
    count_debtors: number;
    count_overdue: number;
    risk_distribution: {
        LOW: number;
        MEDIUM: number;
        HIGH: number;
        CRITICAL: number;
    };
}

export interface CreditPortfolioResponse {
    contacts: CreditContact[]
    summary: CreditSummary
}

export interface CreditLedgerEntry {
    id: number
    number: string
    date: string
    effective_total: string
    paid_amount: string
    balance: string
    due_date: string
    days_overdue: number
    aging_bucket: 'current' | 'overdue_30' | 'overdue_60' | 'overdue_90' | 'overdue_90plus'
    status: string
    credit_assignment_origin?: string
    credit_assignment_origin_display?: string
    /** DocumentRef de la OV (identidad de fila, ADR-0086). */
    document?: unknown | null
    credit_approval_task_details?: {
        id: number
        status: string
        status_display: string
        completed_at: string | null
        completed_by_name: string | null
    } | null
}

export interface CreditHistoryEntry {
    id: number
    customer_id?: number
    customer?: number
    number: string
    display_id: string
    customer_name: string
    date: string
    total: string
    effective_total: string
    credit_assignment_origin: string
    credit_assignment_origin_display: string
    /** DocumentRef de la OV (identidad de fila, ADR-0086). */
    document?: unknown | null
    credit_approval_task_details: {
        id: number
        status: string
        status_display: string
        completed_at: string | null
        completed_by_name: string | null
    } | null
    created_at: string
}

export async function getCreditPortfolio(): Promise<CreditPortfolioResponse> {
    const res = await api.get<CreditPortfolioResponse>("/contacts/credit_portfolio/")
    // eslint-disable-next-line pagination/no-raw-response-data
    return res.data
}

export async function getBlacklistedPortfolio(): Promise<CreditPortfolioResponse> {
    const res = await api.get<CreditPortfolioResponse>("/contacts/credit_portfolio/?blacklist=true")
    // eslint-disable-next-line pagination/no-raw-response-data
    return res.data
}

export async function getContactCreditLedger(contactId: number, includeAll = false): Promise<CreditLedgerEntry[]> {
    const res = await api.get<CreditLedgerEntry[]>(`/contacts/${contactId}/credit_ledger/${includeAll ? '?include_all=true' : ''}`)
    return res.data
}

export async function getContactCreditHistory(contactId: number): Promise<CreditHistoryEntry[]> {
    const res = await api.get<CreditHistoryEntry[]>(`/contacts/${contactId}/credit_history/`)
    return res.data
}

export async function getGlobalCreditHistory(): Promise<CreditHistoryEntry[]> {
    const res = await api.get<{ results: CreditHistoryEntry[] }>("/sales/credit_history/")
    return res.data.results
}

export async function writeOffDebt(contactId: number): Promise<{ message: string, journal_entry: string, amount: string }> {
    const res = await api.post<{ message: string, journal_entry: string, amount: string }>(`/contacts/${contactId}/write_off_debt/`)
    return res.data
}

export async function writeOffSaleOrder(orderId: number): Promise<{ message: string, journal_entry: string, amount: string }> {
    const res = await api.post<{ message: string, journal_entry: string, amount: string }>(`/sales/orders/${orderId}/write_off/`)
    return res.data
}

export async function unblockContact(contactId: number): Promise<{ message: string }> {
    const res = await api.post<{ message: string }>(`/contacts/${contactId}/unblock_credit/`)
    return res.data
}

export async function recoverDebt(contactId: number, amount: string): Promise<{ message: string, journal_entry: string }> {
    const res = await api.post<{ message: string, journal_entry: string }>(`/contacts/${contactId}/recover_written_off_debt/`, { amount })
    return res.data
}
