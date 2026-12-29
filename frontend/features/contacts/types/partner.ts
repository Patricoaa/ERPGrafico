export interface PartnerSummary {
    total_partners: number;
    total_contributions: string;
    total_withdrawals: string;
    net_equity: string;
    total_net_equity?: string;
}

export interface Partner {
    id: number;
    name: string;
    tax_id: string;
    partner_equity_percentage: string;
    partner_total_contributions: string;
    partner_total_paid_in: string;
    partner_pending_capital: string;
    partner_excess_capital: string;
    partner_provisional_withdrawals_balance: string;
    partner_earnings_balance: string;
    partner_dividends_payable_balance: string;
    partner_net_equity: string;
    partner_account_id?: number | null;
}

export interface PartnerStatement {
    contact: {
        id: number;
        name: string;
        tax_id: string;
        partner_since?: string;
        created_at?: string;
    };
    summary: {
        equity_percentage: string;
        balance: string;
        total_contributions: string;
        total_paid_in: string;
        pending_capital: string;
        provisional_withdrawals: string;
        total_formal_withdrawals: string;
        earnings_balance: string;
    };
    partner_account_detail?: {
        id: number;
        name: string;
        code: string;
    };
    transactions: PartnerTransaction[];
}

export interface PartnerTransaction {
    id: number;
    partner: number;
    partner_name: string;
    transaction_type: string;
    transaction_type_display: string;
    amount: string;
    date: string;
    description: string;
    journal_entry_id: number;
    journal_entry_display: string;
    treasury_movement?: number;
    stock_move?: number;
    distribution_resolution?: number;
    created_by: number;
    created_by_name: string;
    created_at: string;
}

export interface ProfitDistributionLine {
    id: number;
    partner: number;
    partner_name: string;
    destination?: 'DIVIDEND' | 'REINVEST' | 'RETAINED';
    net_amount: string;
    gross_amount: string;
    provisional_withdrawals_offset: string;
    percentage_at_date: string;
    paid_dividend_amount?: string;
    unpaid_dividend_amount?: string;
    /** Participación tras ejecutar la distribución; solo si el socio tuvo un nuevo porcentaje vigente en esa fecha. */
    percentage_after?: string | null;
    destinations?: {
        id: number;
        destination: 'DIVIDEND' | 'REINVEST' | 'RETAINED';
        amount: string;
    }[];
}

export interface ProfitDistribution {
    id: number;
    display_id: string;
    fiscal_year: number;
    net_result: string;
    resolution_date: string;
    acta_number?: string;
    status: 'DRAFT' | 'APPROVED' | 'EXECUTED' | 'CANCELLED';
    lines?: ProfitDistributionLine[];
    is_profit?: boolean;
    is_loss?: boolean;
    fiscal_year_obj?: number;
    total_paid_dividend_amount?: string;
    total_unpaid_dividend_amount?: string;
    /** Suma de retiros provisorios que la distribución absorbe (descuenta del bruto de los socios). */
    provisional_offset_total?: string;
    /** El ejercicio guardó la copia congelada de su estado de resultados: se puede descargar el PDF. */
    result_snapshot_available?: boolean;
    notes?: string;
}

/** Proyección de una socio al ejecutar la distribución (GET impact_preview). Montos como string decimal. */
export interface ProfitDistributionImpactPartner {
    partner: number;
    partner_name: string;
    percentage_before: string;
    percentage_after: string;
    percentage_changes: boolean;
    gross_amount: string;
    provisional_withdrawals_offset: string;
    provisional_balance_before: string;
    provisional_balance_after: string;
    net_amount: string;
    dividend: string;
    reinvest: string;
    retained: string;
    loss: string;
    equity_before: string;
    equity_after: string;
}

export interface ProfitDistributionImpact {
    resolution: number;
    is_profit: boolean;
    partners: ProfitDistributionImpactPartner[];
    totals: Record<'gross' | 'provisional_offset' | 'net' | 'dividend' | 'reinvest' | 'retained' | 'loss', string>;
    percentages_change: boolean;
}

export interface PartnerEvolutionPeriod {
    period: string
    net_equity: string
    total_contributions: string
    total_withdrawals: string
    total_earnings: string
    total_dividends: string
    period_contributions: string
    period_withdrawals: string
    period_earnings: string
    period_dividends: string
    period_net_flow: string
    partner_count: number
}

export interface PartnerTransactionPayload {
    transaction_type: 'CAPITAL_CASH' | 'CAPITAL_INVENTORY' | 'SUBSCRIPTION' | 'REDUCTION' | 'TRANSFER' | 'PROV_WITHDRAWAL' | 'DIVIDEND_PAYMENT' | 'REINVESTMENT' | 'LOSS_ABSORPTION' | 'WITHDRAWAL' | 'LOAN_IN' | 'LOAN_OUT';
    amount: string | number;
    date: string;
    description: string;
    treasury_account_id?: number | null;
}

/** Aporte o retiro en productos. `unit_cost` va en la unidad de `uom_id` y solo rige en aportes. */
export interface PartnerGoodsMovementPayload {
    direction: 'CONTRIBUTION' | 'WITHDRAWAL';
    product_id: number;
    warehouse_id: number;
    quantity: number;
    uom_id?: number;
    unit_cost?: number;
    description?: string;
}

export interface PartnerEquityStake {
    id: number;
    partner: number;
    partner_name: string;
    percentage: string;
    effective_from: string;
    effective_until: string | null;
    is_active: boolean;
    source_transaction: number | null;
    notes: string;
    created_at: string;
}

export type PartnerAlertCode = 'excess_capital' | 'pending_capital' | 'dividends_payable' | 'retained_earnings'

export interface PartnerOverviewAlert {
    code: PartnerAlertCode
    severity: 'info' | 'warning'
    amount: string
    target_tab: 'capital'
    action: 'subscription' | 'contribution' | 'dividend' | 'mobilize'
}

/** Resumen de la ficha de un socio (`GET /contacts/{id}/partner_overview/`). Importes como string decimal. */
export interface PartnerOverview {
    alerts: PartnerOverviewAlert[]
    kpis: {
        equity_percentage: string
        total_contributions: string
        total_paid_in: string
        pending_capital: string
        excess_capital: string
        net_equity: string
    }
    info: {
        partner_since: string | null
        tax_id: string
        contact_id: number
    }
    composition: {
        capital: string
        earnings_balance: string
        dividends_payable: string
        provisional_withdrawals: string
    }
}
