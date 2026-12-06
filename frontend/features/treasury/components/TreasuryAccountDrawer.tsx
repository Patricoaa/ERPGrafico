"use client"

import React, { useId, useState, useEffect } from "react"
import { frozenFieldsOf } from "@/lib/edit-policy"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { showApiError } from "@/lib/errors"

import { Landmark, CreditCard, Lock, ScrollText, Plus, Pencil, Archive } from "lucide-react"
import { Button } from "@/components/ui/button"
import { EntityDrawer, useRecordActions } from "@/features/_shared"
import { AccountSelector } from "@/components/selectors/AccountSelector"
import { useCreditLineRecordActions } from "../hooks/useCreditLineRecordActions"
import { useTreasuryAccountRecordActions } from "../hooks/useTreasuryAccountRecordActions"
import { treasuryAccountActions } from "../treasuryAccountActions"
import { useTreasuryAccounts } from "../hooks/useTreasuryAccounts"
import { treasuryApi } from "../api/treasuryApi"
import { CreditLineDrawer } from "../credit-lines/CreditLineDrawer"
import type { Bank, TreasuryAccount, TreasuryAccountCreatePayload, TreasuryAccountUpdatePayload } from "../types"
import type { CreditLine } from "../credit-lines/types"

import { LabeledInput, LabeledSelect, Chip, StatusBadge, MoneyDisplay, Section, fadeInClass, FormStack } from "@/components/shared"
import { Form, FormField } from "@/components/ui/form"
import { cn } from "@/lib/utils"

const treasuryAccountSchema = z.object({
    name: z.string().min(1, "El nombre es requerido"),
    account_type: z.string().min(1, "El tipo es requerido"),
    currency: z.string().min(1, "La moneda es requerida"),
    account: z.string().nullable().optional(), // Accounting account ID
    bank: z.string().nullable().optional(),
    account_number: z.string().optional(),
    card_number: z.string().optional(),
    credit_limit: z.string().optional(),
})

type TreasuryAccountFormValues = z.infer<typeof treasuryAccountSchema>

interface TreasuryAccountDrawerProps {
    open: boolean
    onOpenChange: (o: boolean) => void
    /** Absent → create. */
    account?: TreasuryAccount | null
    /** The detail (with `edit_lock`) is still loading (ADR-0170): the form stays disabled. */
    recordPending?: boolean
    onSuccess?: () => void
}

const SYSTEM_MANAGED_TYPES = new Set(['BRIDGE'])

const TREASURY_ACCOUNT_FORM_FIELDS = ["name", "account_type", "currency", "account", "bank", "account_number", "card_number", "credit_limit"]

/** Ficha de una cuenta de tesorería: datos, banco y línea de crédito — arquetipo maestro (ADR-0170). */
export function TreasuryAccountDrawer({ open, onOpenChange, account: entityData = null, recordPending = false, onSuccess }: TreasuryAccountDrawerProps) {
    const accountId = entityData?.id ?? null
    const { createAccount, updateAccount, isCreating, isUpdating } = useTreasuryAccounts()
    const [loading, setLoading] = useState(false)
    const [banks, setBanks] = useState<Bank[]>([])
    const [creditLineData, setCreditLineData] = useState<CreditLine | null>(null)
    const [creditLineDrawerOpen, setCreditLineDrawerOpen] = useState(false)
    // Same confirmation and mutation as the credit-lines list (ADR-0171).
    const creditLineActions = useCreditLineRecordActions({ onArchived: () => setCreditLineData(null) })
    // Unique per instance: the page keeps a closed creation drawer mounted next to the record's one.
    const formId = useId()

    const form = useForm<TreasuryAccountFormValues>({
        resolver: zodResolver(treasuryAccountSchema),
        defaultValues: {
            name: "",
            account_type: "CASH",
            currency: "CLP",
            account: null,
            bank: null,
            account_number: "",
            card_number: "",
            credit_limit: "",
        },
    })

    const type = useWatch({ control: form.control, name: "account_type" })
    const isSubmitting = isCreating || isUpdating
    const isSystemManaged = SYSTEM_MANAGED_TYPES.has(type)
    const frozen = frozenFieldsOf(entityData)

    useInitializeDrawerForm({
        form,
        open,
        initialData: entityData,
        recordPending,
        defaultValues: () => ({
            name: "",
            account_type: "CASH",
            currency: "CLP",
            account: null,
            bank: null,
            account_number: "",
            card_number: "",
            credit_limit: "",
        }),
        mapData: (accountData) => ({
            name: accountData.name,
            account_type: accountData.account_type,
            currency: accountData.currency,
            account: accountData.account ? accountData.account.toString() : null,
            bank: accountData.bank ? accountData.bank.toString() : null,
            account_number: accountData.account_number || "",
            card_number: accountData.card_number || "",
            credit_limit: accountData.credit_limit?.toString() ?? "",
        }),
    })

    useEffect(() => {
        if (!open) return
        const fetchData = async () => {
            try {
                setLoading(true)
                setBanks(await treasuryApi.getBanks())
                // Load the credit line if it is a CHECKING account
                if (entityData?.account_type === 'CHECKING') {
                    try {
                        const response = await import('@/lib/api').then(m =>
                            m.default.get<CreditLine[]>('/treasury/credit-lines/', { params: { treasury_account_id: entityData.id } })
                        )
                        setCreditLineData(response.data[0] || null)
                    } catch {
                        setCreditLineData(null)
                    }
                } else {
                    setCreditLineData(null)
                }
            } catch (err) {
                showApiError(err, "Error al cargar datos de la cuenta")
            } finally {
                setLoading(false)
            }
        }
        fetchData()
    }, [open, entityData?.id, entityData?.account_type])

    const requiresBank = (accountType: string) => {
        return ['CHECKING', 'CREDIT_CARD', 'LOAN'].includes(accountType)
    }
    const isLiabilityType = (accountType: string) => ['CREDIT_CARD', 'LOAN'].includes(accountType)

    const onSubmit = async (data: TreasuryAccountFormValues) => {
        if (isSystemManaged) return
        try {
            const allowsCash = data.account_type === 'CASH'
            const allowsCard = ['CHECKING', 'CREDIT_CARD'].includes(data.account_type)
            const allowsTransfer = ['CHECKING'].includes(data.account_type)
            const allowsCheck = ['CHECKING'].includes(data.account_type)

            const payload = {
                ...data,
                account: data.account ? parseInt(data.account) : null,
                bank: requiresBank(data.account_type) ? (data.bank ? parseInt(data.bank) : null) : null,
                account_number: requiresBank(data.account_type) ? data.account_number : null,
                card_number: data.account_type === 'CREDIT_CARD' ? data.card_number : null,
                credit_limit: data.credit_limit ? Number(data.credit_limit) : null,
                allows_cash: allowsCash,
                allows_card: allowsCard,
                allows_transfer: allowsTransfer,
                allows_check: allowsCheck,
            }

            if (accountId) {
                await updateAccount({ id: accountId, payload: payload as unknown as TreasuryAccountUpdatePayload })
            } else {
                await createAccount(payload as unknown as TreasuryAccountCreatePayload)
            }

            if (onSuccess) onSuccess()
            onOpenChange(false)
        } catch (error: unknown) {
            showApiError(error, "Error al guardar cuenta")
        }
    }

    // Record actions: same definition, confirmation and permission as the row (ADR-0171).
    const recordActions = useTreasuryAccountRecordActions()
    const { forDrawer } = useRecordActions(treasuryAccountActions, recordActions.ctx, "treasury.treasuryaccount")

    const renderForm = (locked: boolean) => (
                        <Form {...form}>
                            <form id={formId} onSubmit={form.handleSubmit(onSubmit)}>
                                                                    {isSystemManaged && (
                                        <div className="flex items-start gap-3 p-3 rounded-md border border-warning/20 bg-warning/5 text-xs text-warning-text">
                                            <Lock className="h-4 w-4 mt-0.5 shrink-0" />
                                            <p>Esta cuenta es gestionada automáticamente por el sistema. Para modificarla, actualice el proveedor de terminal de cobro correspondiente.</p>
                                        </div>
                                    )}

                                    {/* Section 1: General Info */}
                                    <FormStack>
                                        <Section.Header title="Datos Generales" icon={Landmark} />
                                        <FormField
                                            control={form.control}
                                            name="name"
                                            render={({ field, fieldState }) => (
                                                <LabeledInput
                                                    label="Nombre de la Cuenta"
                                                    placeholder="Ej: Caja Principal"
                                                    required
                                                    disabled={isSystemManaged}
                                                    error={fieldState.error?.message}
                                                    {...field}
                                                />
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name="account_type"
                                            render={({ field, fieldState }) => (
                                                <LabeledSelect
                                                    label="Tipo de Cuenta"
                                                    required
                                                    value={field.value}
                                                    onChange={field.onChange}
                                                    disabled={isSystemManaged || !!accountId}
                                                    error={fieldState.error?.message}
                                                    options={[
                                                        { value: "CASH", label: "Caja Física (Efectivo)" },
                                                        { value: "CHECKING", label: "Cuenta Bancaria (Corriente/Vista)" },
                                                        { value: "CREDIT_CARD", label: "Tarjeta de Crédito (Cta. Propia)" },
                                                        { value: "LOAN", label: "Préstamo Bancario (Pasivo)" },
                                                        { value: "BRIDGE", label: "Cuenta Puente" }
                                                    ]}
                                                />
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name="currency"
                                            render={({ field, fieldState }) => (
                                                <LabeledSelect
                                                    label="Moneda"
                                                    required
                                                    value={field.value}
                                                    onChange={field.onChange}
                                                    disabled={isSystemManaged || frozen.has("currency")}
                                                    error={fieldState.error?.message}
                                                    options={[
                                                        { value: "CLP", label: "Pesos (CLP)" },
                                                        { value: "USD", label: "Dólar (USD)" }
                                                    ]}
                                                />
                                            )}
                                        />
                                    </FormStack>

                                    {/* Credit limit (solo CREDIT_CARD) */}
                                    {type === "CREDIT_CARD" && (
                                        <FormStack>
                                            <Section.Header title="Datos de la Tarjeta" icon={CreditCard} />
                                            <FormField
                                                control={form.control}
                                                name="card_number"
                                                render={({ field, fieldState }) => (
                                                    <LabeledInput
                                                        label="Número de Tarjeta"
                                                        placeholder="1234 5678 9012 3456"
                                                        disabled={isSystemManaged}
                                                        error={fieldState.error?.message}
                                                        {...field}
                                                    />
                                                )}
                                            />
                                            <FormField
                                                control={form.control}
                                                name="credit_limit"
                                                render={({ field }) => (
                                                    <LabeledInput
                                                        label="Cupo Total"
                                                        placeholder="5000000"
                                                        type="number"
                                                        disabled={isSystemManaged}
                                                        {...field}
                                                    />
                                                )}
                                            />
                                        </FormStack>
                                    )}

                                    {/* Section 2: Bank Info (Conditional) */}
                                    {requiresBank(type) && (
                                        <div className={fadeInClass({ from: "top", duration: 300 })}>
                                            <FormStack>
                                            <Section.Header title="Configuración Bancaria" icon={CreditCard} />
                                            <FormField
                                                control={form.control}
                                                name="bank"
                                                render={({ field, fieldState }) => (
                                                    <LabeledSelect
                                                        label="Entidad Bancaria"
                                                        value={field.value || ""}
                                                        onChange={field.onChange}
                                                        disabled={isSystemManaged}
                                                        error={fieldState.error?.message}
                                                        options={banks.map((b: Bank) => ({
                                                            value: b.id.toString(),
                                                            label: b.name
                                                        }))}
                                                    />
                                                )}
                                            />
                                            <FormField
                                                control={form.control}
                                                name="account_number"
                                                render={({ field, fieldState }) => (
                                                    <LabeledInput
                                                        label="N° de Cuenta Bancaria"
                                                        placeholder="Ej: 0123456789"
                                                        disabled={isSystemManaged}
                                                        error={fieldState.error?.message}
                                                        {...field}
                                                    />
                                                )}
                                            />
                                            </FormStack>
                                        </div>
                                    )}

                                    {/* Credit Line Section (solo CHECKING) */}
                                    {type === "CHECKING" && (
                                        <FormStack>
                                            <Section.Header title="Línea de Crédito (Sobregiro)" icon={ScrollText} />
                                            {creditLineData ? (
                                                <div className="rounded-lg border p-4 space-y-3">
                                                    <div className="grid grid-cols-2 gap-3 text-sm">
                                                        <div>
                                                            <span className="text-muted-foreground">Límite</span>
                                                            <p className="font-medium"><MoneyDisplay amount={parseFloat(creditLineData.credit_limit)} weight="medium" /></p>
                                                        </div>
                                                        <div>
                                                            <span className="text-muted-foreground">Utilizado</span>
                                                            <p className="font-medium"><MoneyDisplay amount={parseFloat(creditLineData.used_amount)} weight="medium" /></p>
                                                        </div>
                                                        <div>
                                                            <span className="text-muted-foreground">Disponible</span>
                                                            <p className="font-medium text-success-text"><MoneyDisplay amount={parseFloat(creditLineData.available_amount)} weight="medium" /></p>
                                                        </div>
                                                        <div>
                                                            <span className="text-muted-foreground">Estado</span>
                                                            <StatusBadge status={creditLineData.status} variant="badge" />
                                                        </div>
                                                    </div>
                                                    <div className="flex gap-2 pt-2 border-t">
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() => setCreditLineDrawerOpen(true)}
                                                        >
                                                            <Pencil className="h-3.5 w-3.5 mr-1" />
                                                            Editar
                                                        </Button>
                                                        {creditLineData.status === 'ACTIVE' && (
                                                            <Button
                                                                type="button"
                                                                variant="outline"
                                                                size="sm"
                                                                onClick={() => creditLineActions.ctx.onArchive(creditLineData.id)}
                                                            >
                                                                <Archive className="h-3.5 w-3.5 mr-1" />
                                                                Archivar
                                                            </Button>
                                                        )}
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
                                                    <p className="mb-2">No tiene línea de crédito asociada</p>
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => setCreditLineDrawerOpen(true)}
                                                    >
                                                        <Plus className="h-3.5 w-3.5 mr-1" />
                                                        Agregar Línea de Crédito
                                                    </Button>
                                                </div>
                                            )}
                                        </FormStack>
                                    )}

                                    {/* Section 3: Accounting */}
                                    <FormStack>
                                        <Section.Header title="Integración Contable" icon={Lock} />
                                        <FormField
                                            control={form.control}
                                            name="account"
                                            render={({ field, fieldState }) => (
                                                <AccountSelector
                                                    label={type === 'CREDIT_CARD' ? "Cuenta de Pasivo (Tarjeta por pagar)"
                                                        : type === 'LOAN' ? "Cuenta de Pasivo (Préstamo por pagar)"
                                                            : "Cuenta del Plan de Cuentas"}
                                                    value={field.value}
                                                    onChange={field.onChange}
                                                    accountType={isLiabilityType(type) ? "LIABILITY" : "ASSET"}
                                                    isReconcilable={isLiabilityType(type) ? undefined : true}
                                                    placeholder="Seleccione cuenta..."
                                                    disabled={isSystemManaged || frozen.has("account")}
                                                    error={fieldState.error?.message}
                                                />
                                            )}
                                        />
                                    </FormStack>
                            </form>
                        </Form>
    )

    return (
        <>
            <EntityDrawer
                archetype="catalog"
                label="treasury.treasuryaccount"
                size="medium"
                record={entityData}
                recordPending={recordPending}
                open={open}
                onOpenChange={onOpenChange}
                actions={recordPending ? [] : forDrawer(entityData)}
                isLoading={open && loading}
                form={{ id: formId, pending: isSubmitting, disabled: isSystemManaged, lockFields: isSystemManaged, fields: TREASURY_ACCOUNT_FORM_FIELDS, submitLabel: entityData ? "Guardar Cambios" : "Crear Cuenta" }}
                identityOptions={{
                    feminine: true,
                    overrideSubtitle: isSystemManaged
                        ? "Esta cuenta es gestionada automáticamente por el proveedor de terminal de cobro. No puede modificarse directamente."
                        : entityData
                            ? "Modifique los detalles de la cuenta y revise su historial."
                            : "Complete la información para registrar una nueva cuenta.",
                }}
            >
                {(ctx) => renderForm(ctx.readOnly || recordPending)}
            </EntityDrawer>

            {recordActions.dialogs}
            {creditLineActions.dialogs}
            <CreditLineDrawer
                open={creditLineDrawerOpen}
                onOpenChange={(o) => {
                    setCreditLineDrawerOpen(o)
                    if (!o) {
                        // Reload credit line data when drawer closes
                        if (accountId && entityData?.account_type === 'CHECKING') {
                            import('@/lib/api').then(m =>
                                m.default.get<CreditLine[]>('/treasury/credit-lines/', { params: { treasury_account_id: accountId } })
                            ).then(({ data }) => setCreditLineData(data[0] || null))
                                .catch(() => setCreditLineData(null))
                        }
                    }
                }}
                treasuryAccountId={type === 'CHECKING' ? accountId ?? undefined : undefined}
                creditLine={creditLineData}
            />
        </>
    )
}
