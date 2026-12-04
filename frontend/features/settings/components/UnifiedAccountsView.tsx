"use client"

import React, { useCallback, useState } from "react"
import { useForm, useWatch, type ControllerRenderProps, type Path } from "react-hook-form"
import { Database, Loader2 } from "lucide-react"
import { zodResolver } from "@hookform/resolvers/zod"

import { Form, FormField } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ActionConfirmModal, SkeletonShell, useSettingsSaveStatus, Section } from "@/components/shared"
import { AccountRow } from "./AccountRow"
import { useAutoSaveForm } from "@/hooks/useAutoSaveForm"
import { useInitializeForm } from "@/hooks/useInitializeForm"
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard"
import { settingsApi } from "@/features/settings/api/settingsApi"

import { structureSchema, type StructureFormValues } from "@/features/settings/schemas/structure"
import { salesAccountsSchema, type SalesAccountsFormValues } from "@/features/settings/schemas/sales"
import { billingAccountsSchema, type BillingAccountsFormValues } from "@/features/settings/schemas/billing"
import { inventoryAccountsSchema, type InventoryAccountsFormValues } from "@/features/settings/schemas/inventory"
import { hrSchema, type HRSettingsFormValues } from "@/features/settings/schemas/hr"
import { taxSchema, type TaxFormValues } from "@/features/settings/schemas/tax"
import { partnerAccountsSchema, type PartnerAccountsFormValues } from "@/features/settings/schemas/partner"
import { useAccountingSettings } from "@/features/settings/hooks/useAccountingSettings"
import { useSalesSettings } from "@/features/settings/hooks/useSalesSettings"
import { useBillingSettings } from "@/features/settings/hooks/useBillingSettings"
import { useInventorySettings } from "@/features/settings/hooks/useInventorySettings"
import { useTreasurySettings } from "@/features/settings/hooks/useTreasurySettings"
import { usePartnerSettings } from "@/features/settings/hooks/usePartnerSettings"
interface UnifiedAccountsViewProps {
    activeTab: string
}

export function UnifiedAccountsView({ activeTab }: UnifiedAccountsViewProps) {
    return (
        <div className="w-full flex-1 min-h-0 flex flex-col">
            {activeTab === "estructura" && <EstructuraForm />}
            {activeTab === "ventas" && <VentasForm />}
            {activeTab === "facturacion" && <FacturacionForm />}
            {activeTab === "compras" && <ComprasForm />}
            {activeTab === "inventario" && <InventarioForm />}
            {activeTab === "tesoreria" && <TesoreriasForm />}
            {activeTab === "rrhh" && <RRHHForm />}
            {activeTab === "socios" && <SociosForm />}
            {activeTab === "impuestos" && <ImpuestosForm />}
        </div>
    )
}

/* ───────── Ventas ───────── */

const VENTAS_DEFAULTS: SalesAccountsFormValues = {
    default_revenue_account: null,
    default_service_revenue_account: null,
    default_subscription_revenue_account: null,
    default_uncollectible_expense_account: null,
}

function VentasForm() {
    const { settings, isLoading, updateSettings } = useSalesSettings()

    const form = useForm<SalesAccountsFormValues>({
        resolver: zodResolver(salesAccountsSchema),
        defaultValues: VENTAS_DEFAULTS,
    })

    useInitializeForm({
        form,
        data: settings,
        mapData: (s) => ({
            default_revenue_account: (s as unknown as Record<string, unknown>).default_revenue_account?.toString() ?? null,
            default_service_revenue_account: (s as unknown as Record<string, unknown>).default_service_revenue_account?.toString() ?? null,
            default_subscription_revenue_account: (s as unknown as Record<string, unknown>).default_subscription_revenue_account?.toString() ?? null,
            default_uncollectible_expense_account: (s as unknown as Record<string, unknown>).default_uncollectible_expense_account?.toString() ?? null,
        }),
    })

    const onSave = useCallback(async (data: SalesAccountsFormValues) => {
        await updateSettings(data)
    }, [updateSettings])

    const { status, invalidReason, lastSavedAt, retry } = useAutoSaveForm({ form, onSave, enabled: true })
    useUnsavedChangesGuard(status)
    useSettingsSaveStatus({ status, invalidReason, lastSavedAt, retry })

    return (
        <SkeletonShell isLoading={isLoading && !settings} ariaLabel="Cargando configuración de ventas...">
            <div className="space-y-6">
                <Form {...form}>
                    <form className="space-y-6">
                        <Section title="Cuentas de Ingresos Naturales" description="Cuentas contables para registrar los distintos tipos de ingresos por venta">
                            <AccountRow form={form} name="default_revenue_account" label="Ingreso General (Productos)" accountType="INCOME" />
                            <AccountRow form={form} name="default_service_revenue_account" label="Ingresos por Servicios" accountType="INCOME" />
                            <AccountRow form={form} name="default_subscription_revenue_account" label="Ingresos por Suscripciones" accountType="INCOME" />
                        </Section>

                        <Section title="Cuenta de Castigo (Incobrables)" description="Cuenta donde se cargarán las pérdidas al castigar deudas de clientes">
                            <AccountRow form={form} name="default_uncollectible_expense_account" label="Cuenta Gasto Incobrables" accountType="EXPENSE" />
                        </Section>
                    </form>
                </Form>
            </div>
        </SkeletonShell>
    )
}

/* ───────── Facturación ───────── */

const FACTURACION_DEFAULTS: BillingAccountsFormValues = {
    default_receivable_account: null,
    default_payable_account: null,
    default_advance_payment_account: null,
    default_prepayment_account: null,
}

function FacturacionForm() {
    const { settings, isLoading, updateSettings } = useBillingSettings()

    const form = useForm<BillingAccountsFormValues>({
        resolver: zodResolver(billingAccountsSchema),
        defaultValues: FACTURACION_DEFAULTS,
    })

    useInitializeForm({
        form,
        data: settings,
        mapData: (s) => ({
            default_receivable_account: (s as unknown as Record<string, unknown>).default_receivable_account?.toString() ?? null,
            default_payable_account: (s as unknown as Record<string, unknown>).default_payable_account?.toString() ?? null,
            default_advance_payment_account: (s as unknown as Record<string, unknown>).default_advance_payment_account?.toString() ?? null,
            default_prepayment_account: (s as unknown as Record<string, unknown>).default_prepayment_account?.toString() ?? null,
        }),
    })

    const onSave = useCallback(async (data: BillingAccountsFormValues) => {
        await updateSettings(data)
    }, [updateSettings])

    const { status, invalidReason, lastSavedAt, retry } = useAutoSaveForm({ form, onSave, enabled: true })
    useUnsavedChangesGuard(status)
    useSettingsSaveStatus({ status, invalidReason, lastSavedAt, retry })

    return (
        <SkeletonShell isLoading={isLoading && !settings} ariaLabel="Cargando configuración de facturación...">
            <div className="space-y-6">
                <Form {...form}>
                    <form className="space-y-6">
                        <Section title="Cuentas por Cobrar" description="Gestión de clientes y anticipos recibidos">
                            <AccountRow form={form} name="default_receivable_account" label="CxC Clientes (Activo)" accountType="ASSET" />
                            <AccountRow form={form} name="default_advance_payment_account" label="Anticipos de Clientes (Pasivo)" accountType="LIABILITY" />
                        </Section>

                        <Section title="Cuentas por Pagar" description="Gestión de proveedores y anticipos entregados">
                            <AccountRow form={form} name="default_payable_account" label="CxP Proveedores (Pasivo)" accountType="LIABILITY" />
                            <AccountRow form={form} name="default_prepayment_account" label="Anticipos a Proveedores (Activo)" accountType="ASSET" />
                        </Section>
                    </form>
                </Form>
            </div>
        </SkeletonShell>
    )
}

/* ───────── Compras ───────── */

import { purchasingSchema, type PurchasingFormValues } from "@/features/settings/schemas/purchasing"

function ComprasForm() {
    const { purchasing: settings, isLoading, updateSettings } = useAccountingSettings()

    const form = useForm<PurchasingFormValues>({
        resolver: zodResolver(purchasingSchema),
        defaultValues: {
            default_expense_account: null,
            default_consumable_account: null,
            default_service_expense_account: null,
            default_subscription_expense_account: null,
        },
    })

    useInitializeForm({
        form,
        data: settings,
        mapData: (s) => {
            const formatted: Partial<PurchasingFormValues> = {}
            const keys = Object.keys(purchasingSchema.shape) as (keyof PurchasingFormValues)[]
            keys.forEach((key) => {
                const val = (s as unknown as Record<string, unknown>)[key]
                    ; (formatted as Record<string, unknown>)[key] = val ? val.toString() : null
            })
            return formatted as PurchasingFormValues
        },
    })

    const onSave = useCallback(async (data: PurchasingFormValues) => {
        await updateSettings(data as Record<string, unknown>)
    }, [updateSettings])

    const { status, invalidReason, lastSavedAt, retry } = useAutoSaveForm({ form, onSave, enabled: true })
    useUnsavedChangesGuard(status)
    useSettingsSaveStatus({ status, invalidReason, lastSavedAt, retry })

    return (
        <SkeletonShell isLoading={isLoading && !settings} ariaLabel="Cargando configuración de compras...">
            <div className="space-y-6">
                <Form {...form}>
                    <form className="space-y-6">
                        <Section title="Cuentas de Gastos Predeterminadas" description="Configuración de contrapartidas contables para compras y gastos operativos">
                            <AccountRow form={form} name="default_expense_account" label="Gastos Generales / Insumos (STORABLE)" accountType="EXPENSE" />
                            <AccountRow form={form} name="default_consumable_account" label="Gastos Materiales Consumibles (CONSUMABLE)" accountType="EXPENSE" />
                            <AccountRow form={form} name="default_service_expense_account" label="Gastos por Servicios (SERVICE)" accountType="EXPENSE" />
                            <AccountRow form={form} name="default_subscription_expense_account" label="Gastos por Suscripciones (SUBSCRIPTION)" accountType="EXPENSE" />
                        </Section>
                    </form>
                </Form>
            </div>
        </SkeletonShell>
    )
}

/* ───────── Inventario ───────── */

const INVENTARIO_DEFAULTS: InventoryAccountsFormValues = {
    storable_inventory_account: null,
    manufacturable_inventory_account: null,
    default_consumable_account: null,
    stock_input_account: null,
    stock_output_account: null,
    adjustment_income_account: null,
    adjustment_expense_account: null,
    revaluation_account: null,
    merchandise_cogs_account: null,
    manufactured_cogs_account: null,
}

function InventarioForm() {
    const { settings, isLoading, updateSettings } = useInventorySettings()

    const form = useForm<InventoryAccountsFormValues>({
        resolver: zodResolver(inventoryAccountsSchema),
        defaultValues: INVENTARIO_DEFAULTS,
    })

    useInitializeForm({
        form,
        data: settings,
        mapData: (s) => {
            const formatted: Partial<InventoryAccountsFormValues> = {}
            const keys = Object.keys(inventoryAccountsSchema.shape) as (keyof InventoryAccountsFormValues)[]
            keys.forEach((key) => {
                const val = (s as unknown as Record<string, unknown>)[key]
                    ; (formatted as Record<string, unknown>)[key] = val ? val.toString() : null
            })
            return formatted as InventoryAccountsFormValues
        },
    })

    const onSave = useCallback(async (data: InventoryAccountsFormValues) => {
        await updateSettings(data)
    }, [updateSettings])

    const { status, invalidReason, lastSavedAt, retry } = useAutoSaveForm({ form, onSave, enabled: true })
    useUnsavedChangesGuard(status)
    useSettingsSaveStatus({ status, invalidReason, lastSavedAt, retry })

    return (
        <SkeletonShell isLoading={isLoading && !settings} ariaLabel="Cargando configuración de inventario...">
            <div className="space-y-6">
                <Form {...form}>
                    <form className="space-y-6">
                        <Section title="Cuentas por Tipo de Producto" description="Cuentas de inventario según el tipo de producto">
                            <AccountRow form={form} name="storable_inventory_account" label="Almacenables (STORABLE)" accountType="ASSET" />
                            <AccountRow form={form} name="manufacturable_inventory_account" label="Fabricables (MANUFACTURABLE)" accountType="ASSET" />
                            <AccountRow form={form} name="default_consumable_account" label="Consumibles (Gasto)" accountType="EXPENSE" />
                        </Section>

                        <Section title="Cuentas Puente" description="Cuentas intermedias para movimientos de stock">
                            <AccountRow form={form} name="stock_input_account" label="Recepciones" accountType="LIABILITY" />
                            <AccountRow form={form} name="stock_output_account" label="Despachos" accountType="ASSET" />
                        </Section>

                        <Section title="Cuentas de Ajuste" description="Cuentas para diferencias de inventario">
                            <AccountRow form={form} name="adjustment_income_account" label="Sobrantes" accountType="INCOME" />
                            <AccountRow form={form} name="adjustment_expense_account" label="Mermas" accountType="EXPENSE" />
                            <AccountRow form={form} name="revaluation_account" label="Revalorización de Stock" accountType="INCOME" />
                        </Section>

                        <Section title="Costo de Ventas (COGS)" description="Cuentas de gasto para el costo de productos vendidos">
                            <AccountRow form={form} name="merchandise_cogs_account" label="Costo Mercaderías (STORABLE)" accountType="EXPENSE" />
                            <AccountRow form={form} name="manufactured_cogs_account" label="Costo Producción (MANUFACTURABLE)" accountType="EXPENSE" />
                        </Section>
                    </form>
                </Form>
            </div>
        </SkeletonShell>
    )
}

/* ───────── Tesorería ───────── */

import { treasurySchema, type TreasuryFormValues } from "@/features/settings/schemas/treasury"

const TESORERIA_DEFAULTS: TreasuryFormValues = {
    bank_commission_account: null,
    interest_income_account: null,
    exchange_difference_account: null,
    rounding_adjustment_account: null,
    error_adjustment_account: null,
    miscellaneous_adjustment_account: null,
    tax_withholding_account: null,
    pos_cash_difference_gain_account: null,
    pos_cash_difference_loss_account: null,
    pos_tip_account: null,
    pos_other_inflow_account: null,
    pos_counting_error_account: null,
    pos_system_error_account: null,
    pos_partner_withdrawal_account: null,
    pos_theft_account: null,
    pos_rounding_adjustment_account: null,
    pos_cashback_error_account: null,
    pos_other_outflow_account: null,
    terminal_commission_bridge_account: null,
    terminal_iva_bridge_account: null,
    check_portfolio_account: null,
    issued_checks_account: null,
    interest_expense_account: null,
    insurance_expense_account: null,
    interest_payable_account: null,
    loan_penalty_expense_account: null,
    loan_commission_expense_account: null,
    loan_stamp_tax_expense_account: null,
}

function TesoreriasForm() {
    const { settings, isLoading, updateSettings } = useTreasurySettings()

    const form = useForm<TreasuryFormValues>({
        resolver: zodResolver(treasurySchema),
        defaultValues: TESORERIA_DEFAULTS,
    })

    useInitializeForm({
        form,
        data: settings,
        mapData: (s) => {
            const formatted: Partial<TreasuryFormValues> = {}
            const keys = Object.keys(treasurySchema.shape) as (keyof TreasuryFormValues)[]
            keys.forEach((key) => {
                const val = (s as unknown as Record<string, unknown>)[key]
                    ; (formatted as Record<string, unknown>)[key] = val ? val.toString() : null
            })
            return formatted as TreasuryFormValues
        },
    })

    const onSave = useCallback(async (data: TreasuryFormValues) => {
        await updateSettings(data)
    }, [updateSettings])

    const { status, invalidReason, lastSavedAt, retry } = useAutoSaveForm({ form, onSave, enabled: true })
    useUnsavedChangesGuard(status)
    useSettingsSaveStatus({ status, invalidReason, lastSavedAt, retry })

    return (
        <SkeletonShell isLoading={isLoading && !settings} ariaLabel="Cargando configuración de tesorería...">
            <div className="space-y-6">
                <Form {...form}>
                    <form className="space-y-6">
                        <Section title="Cuentas de Conciliación Bancaria" description="Identificadores para ajustes automáticos en conciliación por lotes">
                            <AccountRow form={form} name="bank_commission_account" label="Gasto Comisiones Bancarias" accountType="EXPENSE" />
                            <AccountRow form={form} name="interest_income_account" label="Ingreso por Intereses" accountType="INCOME" />
                            <AccountRow form={form} name="exchange_difference_account" label="Diferencia de Cambio (M.E)" accountType="INCOME" />
                            <AccountRow form={form} name="rounding_adjustment_account" label="Ajuste por Redondeo / Centavos" accountType="EXPENSE" />
                            <AccountRow form={form} name="error_adjustment_account" label="Ajustes por Errores Operativos" accountType="EXPENSE" />
                            <AccountRow form={form} name="miscellaneous_adjustment_account" label="Otros Ajustes de Tesorería" accountType="EXPENSE" />
                            <AccountRow form={form} name="tax_withholding_account" label="Ajustes por Retenciones de Impuestos" accountType="LIABILITY" />
                        </Section>

                        <Section title="Cuentas de Gasto Financiero" description="Cuentas contables para intereses, seguros y comisiones bancarias">
                            <AccountRow form={form} name="interest_expense_account" label="Gasto por Intereses (Préstamos / Tarjeta)" accountType="EXPENSE" />
                            <AccountRow form={form} name="insurance_expense_account" label="Gasto por Seguros (Desgravamen / Cesantía)" accountType="EXPENSE" />
                            <AccountRow form={form} name="interest_payable_account" label="Intereses por Pagar (Pasivo Devengado)" accountType="LIABILITY" />
                            <AccountRow form={form} name="loan_penalty_expense_account" label="Gasto por Mora (Préstamos)" accountType="EXPENSE" />
                            <AccountRow form={form} name="loan_commission_expense_account" label="Gasto por Comisión de Apertura" accountType="EXPENSE" />
                            <AccountRow form={form} name="loan_stamp_tax_expense_account" label="Gasto por Impuesto de Timbres (ITE)" accountType="EXPENSE" />
                        </Section>

                        <Section title="Ingresos POS" description="Configuración de ingresos, egresos y diferencias de caja del módulo POS">
                            <AccountRow form={form} name="pos_tip_account" label="Recaudación Propinas" accountType="INCOME" />
                            <AccountRow form={form} name="pos_other_inflow_account" label="Otros Ingresos Operativos" accountType="INCOME" />
                            <AccountRow form={form} name="pos_counting_error_account" label="Ajuste Error de Conteo (Sobrante)" accountType="INCOME" />
                            <AccountRow form={form} name="pos_rounding_adjustment_account" label="Redondeo de Pago" accountType="EXPENSE" />
                        </Section>

                        <Section title="Egresos POS">
                            <AccountRow form={form} name="pos_partner_withdrawal_account" label="Retiro de Socios desde POS" accountType="EQUITY" />
                            <AccountRow form={form} name="pos_system_error_account" label="Ajuste Operativo (Corrección)" accountType="EXPENSE" />
                            <AccountRow form={form} name="pos_theft_account" label="Pérdidas / Merma de Efectivo" accountType="EXPENSE" />
                            <AccountRow form={form} name="pos_cashback_error_account" label="Faltante por Vuelto Incorrecto" accountType="EXPENSE" />
                            <AccountRow form={form} name="pos_other_outflow_account" label="Egresos Varios de Caja" accountType="EXPENSE" />
                        </Section>

                        <Section title="Diferencias de Arqueo">
                            <AccountRow form={form} name="pos_cash_difference_gain_account" label="Sobrante de Caja (Ganancia)" accountType="INCOME" />
                            <AccountRow form={form} name="pos_cash_difference_loss_account" label="Faltante de Caja (Pérdida)" accountType="EXPENSE" />
                        </Section>

                        <Section title="Cuentas puente de terminal de cobro" description="Cuentas para comisiones de terminal de cobro sin factura">
                            <AccountRow form={form} name="terminal_commission_bridge_account" label="Puente Comisión Neto" accountType="ASSET" />
                            <AccountRow form={form} name="terminal_iva_bridge_account" label="Puente IVA Comisión" accountType="ASSET" />
                        </Section>

                        <Section title="Cuentas de Cheques" description="Cuentas puente para contabilización de cheques recibidos y emitidos">
                            <AccountRow form={form} name="check_portfolio_account" label="Cheques en Cartera (Documentos por Cobrar)" accountType="ASSET" />
                            <AccountRow form={form} name="issued_checks_account" label="Cheques Girados por Pagar (Pasivo)" accountType="LIABILITY" />
                        </Section>
                    </form>
                </Form>
            </div>
        </SkeletonShell>
    )
}

/* ───────── RRHH ───────── */

const RRHH_DEFAULTS: HRSettingsFormValues = {
    account_remuneraciones_por_pagar: null,
    account_previred_por_pagar: null,
    account_anticipos: null,
    account_prestamos_trabajadores: null,
    account_intereses_prestamos: null,
}

function RRHHForm() {
    const { hr: settings, isLoading, updateSettings } = useAccountingSettings()

    const form = useForm<HRSettingsFormValues>({
        resolver: zodResolver(hrSchema),
        defaultValues: RRHH_DEFAULTS,
    })

    useInitializeForm({
        form,
        data: settings,
        mapData: (s) => {
            const formatted: Partial<HRSettingsFormValues> = {}
            const keys = Object.keys(hrSchema.shape) as (keyof HRSettingsFormValues)[]
            keys.forEach((key) => {
                const val = (s as unknown as Record<string, unknown>)[key]
                    ; (formatted as Record<string, unknown>)[key] = val ? val.toString() : null
            })
            return formatted as HRSettingsFormValues
        },
    })

    const onSave = useCallback(async (data: HRSettingsFormValues) => {
        await updateSettings(data as Record<string, unknown>)
    }, [updateSettings])

    const { status, invalidReason, lastSavedAt, retry } = useAutoSaveForm({ form, onSave, enabled: true })
    useUnsavedChangesGuard(status)
    useSettingsSaveStatus({ status, invalidReason, lastSavedAt, retry })

    return (
        <SkeletonShell isLoading={isLoading && !settings} ariaLabel="Cargando configuración de RRHH...">
            <div className="space-y-6">
                <Form {...form}>
                    <form className="space-y-6">
                        <Section title="Cuentas Consolidadas de Remuneraciones" description="Cuentas contables de cierre de nómina centralizado">
                            <AccountRow form={form} name="account_remuneraciones_por_pagar" label="Remuneraciones por Pagar (Líquido)" accountType="LIABILITY" />
                            <AccountRow form={form} name="account_previred_por_pagar" label="Obligaciones Previred (Pasivo)" accountType="LIABILITY" />
                            <AccountRow form={form} name="account_anticipos" label="Anticipos de Remuneraciones (Activo)" accountType="ASSET" />
                            <AccountRow form={form} name="account_prestamos_trabajadores" label="Préstamos a Trabajadores (Activo)" accountType="ASSET" />
                            <AccountRow form={form} name="account_intereses_prestamos" label="Intereses de Préstamos (Ingreso)" accountType="INCOME" />
                        </Section>
                    </form>
                </Form>
            </div>
        </SkeletonShell>
    )
}

/* ───────── Socios ───────── */

const SOCIOS_DEFAULTS: PartnerAccountsFormValues = {
    partner_capital_social_account: null,
    partner_capital_contribution_account: null,
    partner_withdrawal_account: null,
    partner_provisional_withdrawal_account: null,
    partner_capital_receivable_account: null,
    partner_retained_earnings_account: null,
    partner_current_year_earnings_account: null,
    partner_dividends_payable_account: null,
}

function SociosForm() {
    const { settings, isLoading, updateSettings } = usePartnerSettings()

    const form = useForm<PartnerAccountsFormValues>({
        resolver: zodResolver(partnerAccountsSchema),
        defaultValues: SOCIOS_DEFAULTS,
    })

    useInitializeForm({
        form,
        data: settings,
        mapData: (s) => {
            const formatted: Partial<PartnerAccountsFormValues> = {}
            const keys = Object.keys(partnerAccountsSchema.shape) as (keyof PartnerAccountsFormValues)[]
            keys.forEach((key) => {
                const val = (s as unknown as Record<string, unknown>)[key]
                    ; (formatted as Record<string, unknown>)[key] = val ? val.toString() : null
            })
            return formatted as PartnerAccountsFormValues
        },
    })

    const onSave = useCallback(async (data: PartnerAccountsFormValues) => {
        await updateSettings(data)
    }, [updateSettings])

    const { status, invalidReason, lastSavedAt, retry } = useAutoSaveForm({ form, onSave, enabled: true })
    useUnsavedChangesGuard(status)
    useSettingsSaveStatus({ status, invalidReason, lastSavedAt, retry })

    return (
        <SkeletonShell isLoading={isLoading && !settings} ariaLabel="Cargando configuración de socios...">
            <div className="space-y-6">
                <Form {...form}>
                    <form className="space-y-6">
                        <Section title="Patrimonio y Capital Social" description="Cuentas de patrimonio que registran el capital suscritido, aportes y capital por cobrar">
                            <AccountRow form={form} name="partner_capital_social_account" label="Capital Social" accountType="EQUITY" />
                            <AccountRow form={form} name="partner_capital_contribution_account" label="Aportes de Capital" accountType="EQUITY" />
                            <AccountRow form={form} name="partner_capital_receivable_account" label="Capital por Cobrar" accountType="ASSET" />
                        </Section>

                        <Section title="Retiros y Distribución de Utilidades" description="Cuentas para retiros de socios y dividendos declarados">
                            <AccountRow form={form} name="partner_withdrawal_account" label="Retiros Definitivos" accountType="EQUITY" />
                            <AccountRow form={form} name="partner_provisional_withdrawal_account" label="Retiros Provisorios" accountType="EQUITY" />
                            <AccountRow form={form} name="partner_dividends_payable_account" label="Dividendos por Pagar" accountType="LIABILITY" />
                        </Section>

                        <Section title="Resultados Acumulados" description="Cuentas de patrimonio para utilidades retenidas y resultado del período">
                            <AccountRow form={form} name="partner_retained_earnings_account" label="Utilidades Retenidas" accountType="EQUITY" />
                            <AccountRow form={form} name="partner_current_year_earnings_account" label="Resultado del Ejercicio" accountType="EQUITY" />
                        </Section>
                    </form>
                </Form>
            </div>
        </SkeletonShell>
    )
}

/* ───────── Filas de Estructura ───────── */

function SelectRow({ label, value, onChange, options, error }: {
    label: string
    value: string
    onChange: (value: string) => void
    options: { value: string; label: string }[]
    error?: string
}) {
    return (
        <Section.Row
            stackControl
            title={label}
            control={(
                <div className="w-full @md:w-44">
                    <Select value={value} onValueChange={onChange}>
                        <SelectTrigger aria-label={label} aria-invalid={!!error} className="h-control-md w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                        </SelectContent>
                    </Select>
                    {error && <p role="alert" className="mt-1 text-2xs text-destructive">{error}</p>}
                </div>
            )}
        />
    )
}

function PrefixRow<TName extends Path<StructureFormValues>>({ label, field, error }: {
    label: string
    field: ControllerRenderProps<StructureFormValues, TName>
    error?: string
}) {
    return (
        <Section.Row
            title={label}
            control={(
                <div className="w-24">
                    <Input {...field} value={field.value?.toString() || ""} aria-label={`Prefijo de ${label}`} aria-invalid={!!error} className="h-control-md font-mono" />
                    {error && <p role="alert" className="mt-1 text-2xs text-destructive">{error}</p>}
                </div>
            )}
        />
    )
}

/* ───────── Estructura (Plan de Cuentas) ───────── */

const ESTRUCTURA_DEFAULTS: StructureFormValues = {
    hierarchy_levels: 4,
    code_separator: ".",
    asset_prefix: "",
    liability_prefix: "",
    equity_prefix: "",
    income_prefix: "",
    expense_prefix: "",
}

function generatePreview(values: StructureFormValues) {
    const { hierarchy_levels, code_separator, asset_prefix } = values;
    let code = asset_prefix || "1";
    const levels = [{ padding: 1 }, { padding: 2 }, { padding: 2 }, { padding: 3 }];
    for (let i = 0; i < Math.min(hierarchy_levels - 1, levels.length); i++) {
        code += (code_separator || ".") + "1".padStart(levels[i].padding, "0");
    }
    return code;
}

function EstructuraForm() {
    const { structure: settings, isLoading, updateSettings } = useAccountingSettings()

    const form = useForm<StructureFormValues>({
        resolver: zodResolver(structureSchema),
        defaultValues: ESTRUCTURA_DEFAULTS,
    })

    useInitializeForm({
        form,
        data: settings,
        mapData: (s) => {
            const raw = s as unknown as Record<string, unknown>
            const formatted: Partial<StructureFormValues> = {
                hierarchy_levels: typeof raw.hierarchy_levels === 'number' ? raw.hierarchy_levels : 4,
                code_separator: raw.code_separator?.toString() ?? ".",
                asset_prefix: raw.asset_prefix?.toString() ?? "",
                liability_prefix: raw.liability_prefix?.toString() ?? "",
                equity_prefix: raw.equity_prefix?.toString() ?? "",
                income_prefix: raw.income_prefix?.toString() ?? "",
                expense_prefix: raw.expense_prefix?.toString() ?? "",
            }
            return formatted as StructureFormValues
        },
    })

    const onSave = useCallback(async (data: StructureFormValues) => {
        await updateSettings(data as unknown as Record<string, unknown>)
    }, [updateSettings])

    const { status, invalidReason, lastSavedAt, retry } = useAutoSaveForm({
        form,
        onSave,
        enabled: true,
    })

    useUnsavedChangesGuard(status)
    useSettingsSaveStatus({ status, invalidReason, lastSavedAt, retry })

    const [populating, setPopulating] = useState(false)
    const [confirmOpen, setConfirmOpen] = useState(false)

    const handlePopulateIFRS = () => setConfirmOpen(true)

    const onConfirmPopulate = async () => {
        setPopulating(true)
        try {
            const res = await settingsApi.populateIfrsChart()
            const { toast } = await import("sonner")
            toast.success(res.message)
            window.location.reload()
        } catch {
            const { toast } = await import("sonner")
            toast.error("Error al poblar plan de cuentas")
        } finally {
            setPopulating(false)
        }
    }

    const formValues = useWatch({ control: form.control }) as StructureFormValues

    return (
        <SkeletonShell isLoading={isLoading && !settings} ariaLabel="Cargando estructura contable...">
            <div className="space-y-6">
                <Form {...form}>
                    <form className="space-y-6">
                        <Section title="Estructura del Código" description="Establezca los niveles de jerarquía y el formato del código para su Plan de Cuentas">
                            <Section.Row variant="stat" title="Vista Previa del Formato" value={generatePreview(formValues)} />
                            <FormField
                                control={form.control}
                                name="hierarchy_levels"
                                render={({ field, fieldState }) => (
                                    <SelectRow
                                        label="Niveles de Jerarquía"
                                        value={field.value?.toString() || "4"}
                                        onChange={(val) => field.onChange(parseInt(val))}
                                        error={fieldState.error?.message}
                                        options={[2, 3, 4, 5].map((n) => ({ value: n.toString(), label: `${n} Niveles` }))}
                                    />
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="code_separator"
                                render={({ field, fieldState }) => (
                                    <SelectRow
                                        label="Separador"
                                        value={field.value || "."}
                                        onChange={field.onChange}
                                        error={fieldState.error?.message}
                                        options={[
                                            { value: ".", label: "Punto ( . )" },
                                            { value: "-", label: "Guion ( - )" },
                                            { value: "/", label: "Slash ( / )" },
                                        ]}
                                    />
                                )}
                            />
                        </Section>

                        <Section title="Prefijos de Cuentas" description="Establezca los prefijos del Nivel 1 para clasificar cada tipo de cuenta contable">
                            <FormField control={form.control} name="asset_prefix" render={({ field, fieldState }) => (
                                <PrefixRow label="Activos" field={field} error={fieldState.error?.message} />
                            )} />
                            <FormField control={form.control} name="liability_prefix" render={({ field, fieldState }) => (
                                <PrefixRow label="Pasivos" field={field} error={fieldState.error?.message} />
                            )} />
                            <FormField control={form.control} name="equity_prefix" render={({ field, fieldState }) => (
                                <PrefixRow label="Patrimonio" field={field} error={fieldState.error?.message} />
                            )} />
                            <FormField control={form.control} name="income_prefix" render={({ field, fieldState }) => (
                                <PrefixRow label="Ingresos" field={field} error={fieldState.error?.message} />
                            )} />
                            <FormField control={form.control} name="expense_prefix" render={({ field, fieldState }) => (
                                <PrefixRow label="Gastos" field={field} error={fieldState.error?.message} />
                            )} />
                        </Section>

                        <Section title="Plan de Cuentas IFRS">
                            <Section.Row
                                title="Cargar plan completo"
                                description="Esta acción creará las cuentas detalladas y configurará los mapeos contables por defecto de manera instantánea"
                                actions={<Section.Action variant="outline" icon={populating ? Loader2 : Database} text="Poblar Plan de Cuentas IFRS" onClick={handlePopulateIFRS} loading={populating} />}
                            />
                        </Section>
                    </form>
                </Form>
                <ActionConfirmModal
                    open={confirmOpen}
                    onOpenChange={setConfirmOpen}
                    onConfirm={onConfirmPopulate}
                    title="Cargar Plan de Cuentas IFRS"
                    description="¿Está seguro de cargar el plan de cuentas IFRS? Esto creará las cuentas detalladas y configurará todos los mapeos predeterminados automáticamente."
                    variant="warning"
                    confirmText="Cargar Plan IFRS"
                />
            </div>
        </SkeletonShell>
    )
}

/* ───────── Impuestos ───────── */

const IMPUESTOS_DEFAULTS: TaxFormValues = {
    vat_payable_account: null,
    vat_carryforward_account: null,
    withholding_tax_account: null,
    ppm_account: null,
    second_category_tax_account: null,
    correction_income_account: null,
    default_tax_receivable_account: null,
    default_tax_payable_account: null,
    loan_retention_account: null,
    ila_tax_account: null,
    vat_withholding_account: null,
}

function ImpuestosForm() {
    const { tax: settings, isLoading, updateSettings } = useAccountingSettings()

    const form = useForm<TaxFormValues>({
        resolver: zodResolver(taxSchema),
        defaultValues: IMPUESTOS_DEFAULTS,
    })

    useInitializeForm({
        form,
        data: settings,
        mapData: (s) => {
            const formatted: Partial<TaxFormValues> = {}
            const keys = Object.keys(taxSchema.shape) as (keyof TaxFormValues)[]
            keys.forEach((key) => {
                const val = (s as unknown as Record<string, unknown>)[key]
                    ; (formatted as Record<string, unknown>)[key] = val ? val.toString() : null
            })
            return formatted as TaxFormValues
        },
    })

    const onSave = useCallback(async (data: TaxFormValues) => {
        await updateSettings(data as unknown as Record<string, unknown>)
    }, [updateSettings])

    const { status, invalidReason, lastSavedAt, retry } = useAutoSaveForm({ form, onSave, enabled: true })
    useUnsavedChangesGuard(status)
    useSettingsSaveStatus({ status, invalidReason, lastSavedAt, retry })

    return (
        <SkeletonShell isLoading={isLoading && !settings} ariaLabel="Cargando configuración de impuestos...">
            <div className="space-y-6">
                <Form {...form}>
                    <form className="space-y-6">
                        <Section title="Impuesto al Valor Agregado (IVA)" description="Cuentas para el control mensual de IVA F29">
                            <AccountRow form={form} name="default_tax_payable_account" label="IVA Débito Fiscal (Mensual)" accountType="LIABILITY" />
                            <AccountRow form={form} name="default_tax_receivable_account" label="IVA Crédito Fiscal (Mensual)" accountType="ASSET" />
                            <AccountRow form={form} name="vat_payable_account" label="IVA por Pagar (Cierre)" accountType="LIABILITY" />
                            <AccountRow form={form} name="vat_carryforward_account" label="Remanente IVA" accountType="ASSET" />
                        </Section>

                        <Section title="Otras Contribuciones" description="Retenciones, PPM y corrección monetaria">
                            <AccountRow form={form} name="ppm_account" label="PPM por Pagar / Recuperar" accountType="ASSET" />
                            <AccountRow form={form} name="withholding_tax_account" label="Retenciones Honorarios (10.75%)" accountType="ASSET" />
                            <AccountRow form={form} name="second_category_tax_account" label="Impuesto Único trabajadores" accountType="LIABILITY" />
                            <AccountRow form={form} name="correction_income_account" label="IPCU / Corrección Monetaria" accountType="INCOME" />
                            <AccountRow form={form} name="vat_withholding_account" label="Retención IVA (Cambio Sujeto)" accountType="LIABILITY" />
                            <AccountRow form={form} name="loan_retention_account" label="Retención Préstamo Solidario" accountType="LIABILITY" />
                            <AccountRow form={form} name="ila_tax_account" label="ILA por Pagar (Impuesto Adicional)" accountType="LIABILITY" />
                        </Section>
                    </form>
                </Form>
            </div>
        </SkeletonShell>
    )
}
