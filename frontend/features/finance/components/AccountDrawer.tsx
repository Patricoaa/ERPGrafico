"use client"

import { useState, useEffect, useMemo } from "react"
import { frozenFieldsOf } from "@/lib/edit-policy"
import { showApiError } from "@/lib/errors"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Book } from "lucide-react"
import { Form, FormField } from "@/components/ui/form"
import { AccountSelector } from "@/components/selectors/AccountSelector"
import { useAccountMutations, useAccountRecordActions, accountActions, type Account, type AccountPayload } from "@/features/accounting"
import { LabeledInput, LabeledSelect, PeriodPicker, SkeletonShell , FormStack } from "@/components/shared"
import { datesOf, periodOf, presetsOf, REPORT_PERIOD_PRESETS } from "@/lib/date-presets"
import { Collection, useCollectionQuery, useEntityCollection } from "@/components/entity-view"
import { EntityDrawer, useRecordActions } from "@/features/_shared"
import {
    LedgerSummaryPanel,
    ledgerMovementActions,
    ledgerMovementDrawerViews,
    ledgerMovementEntity,
    useLedger,
    type LedgerMovementActionsCtx,
} from "@/features/accounting"
import { format } from "date-fns"
import { useServerDate } from "@/hooks/useServerDate"
import { useNavigator } from "@/hooks/useNavigator"
import { useOptionalGlobalModalActions } from "@/components/providers/GlobalModalProvider"
import { useDocumentOutput } from "@/features/documents"
import { ledgerView, parseLedgerView, type LedgerRange } from "../lib/ledgerView"

const ACCOUNT_PERIOD_PRESETS = presetsOf(REPORT_PERIOD_PRESETS)

const accountSchema = z.object({
    code: z.string().optional().or(z.literal("")),
    name: z.string().min(1, "El nombre es requerido"),
    account_type: z.enum(["ASSET", "LIABILITY", "EQUITY", "INCOME", "EXPENSE"]),
    parent: z.string().optional().or(z.literal("")),
})

type AccountFormValues = z.infer<typeof accountSchema>

function normalizeParent(parent: unknown): string {
    if (parent === null || parent === undefined) return ""
    if (typeof parent === "object") {
        return String((parent as Record<string, unknown>).id ?? "")
    }
    return String(parent)
}

type AccountType = AccountFormValues["account_type"]

const FORM_FIELDS = ["name", "account_type", "parent"]

interface AccountDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    /** Absent → create. */
    account?: Account | null
    /** The detail (with `edit_lock`) is still loading (ADR-0170): the form stays disabled. */
    recordPending?: boolean
    /** The whole chart: parent selector and type inheritance. */
    accounts?: Pick<Account, "id" | "account_type">[]
    onSuccess?: () => void
    /** `ledger[:desde:hasta]` abre en Libro Mayor con ese período (ADR-0259). */
    view?: string
}

/** Ficha de una cuenta contable: datos y Libro Mayor — arquetipo maestro (ADR-0170). */
export function AccountDrawer({ open, onOpenChange, account, recordPending = false, accounts = [], onSuccess, view }: AccountDrawerProps) {
    const { createAccount, updateAccount, isCreating, isUpdating } = useAccountMutations()
    const loading = isCreating || isUpdating

    const form = useForm<AccountFormValues>({
        resolver: zodResolver(accountSchema),
        defaultValues: {
            code: account?.code || "",
            name: account?.name || "",
            account_type: (account?.account_type as AccountType) || "ASSET",
            parent: normalizeParent(account?.parent) || undefined,
        },
    })

    const isEditMode = !!account?.id
    const hasParent = isEditMode && !!account?.parent
    const frozen = frozenFieldsOf(account)
    const hasChildren = isEditMode && !account?.is_selectable

    useInitializeDrawerForm({
        form,
        open,
        initialData: account,
        recordPending,
        mapData: (data) => ({
            code: data.code,
            name: data.name,
            account_type: data.account_type as AccountType,
            parent: normalizeParent(data.parent) || undefined,
        }),
        defaultValues: () => ({
            code: "",
            name: "",
            account_type: "ASSET" as const,
            parent: undefined,
        }),
    })

    // A new account inherits its parent's type.
    const watchParentId = form.watch("parent")
    useEffect(() => {
        if (!watchParentId || watchParentId === "__none__" || watchParentId === "none") return
        const parent = accounts.find((a) => String(a.id) === watchParentId.toString())
        if (parent) form.setValue("account_type", parent.account_type as AccountType)
    }, [watchParentId, accounts, form])

    // Record actions: same definition, confirmation and permission as the row (ADR-0171).
    const recordActions = useAccountRecordActions()
    const { forDrawer } = useRecordActions(accountActions, recordActions.ctx, "accounting.account")

    async function onSubmit(data: AccountFormValues) {
        try {
            const payload: AccountPayload = {
                code: data.code || "",
                name: data.name,
                account_type: data.account_type,
                parent: (data.parent && data.parent !== "__none__" && data.parent !== "none") ? Number(data.parent) : null,
            }
            if (account?.id) {
                await updateAccount({ id: account.id, payload })
            } else {
                await createAccount(payload)
            }
            form.reset()
            onOpenChange(false)
            onSuccess?.()
        } catch (error) {
            showApiError(error, "Error al guardar la cuenta")
        }
    }

    const renderForm = (locked: boolean) => (
        <Form {...form}>
            <form id="account-form" onSubmit={form.handleSubmit(onSubmit)}>
                <FormStack level="sections">
                <FormField
                    control={form.control}
                    name="code"
                    render={({ field }) => <LabeledInput label="Código" disabled {...field} />}
                />
                <FormField
                    control={form.control}
                    name="name"
                    render={({ field, fieldState }) => (
                        <LabeledInput
                            label="Nombre"
                            required
                            placeholder="Ej: Caja Chica"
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
                            error={fieldState.error?.message}
                            disabled={locked || hasParent || frozen.has("account_type") || hasChildren}
                            options={[
                                { value: "ASSET", label: "Activo" },
                                { value: "LIABILITY", label: "Pasivo" },
                                { value: "EQUITY", label: "Patrimonio" },
                                { value: "INCOME", label: "Ingreso" },
                                { value: "EXPENSE", label: "Gasto" },
                            ]}
                        />
                    )}
                />
                <FormField
                    control={form.control}
                    name="parent"
                    render={({ field, fieldState }) => (
                        <AccountSelector
                            label="Cuenta Padre (opcional)"
                            value={field.value}
                            onChange={field.onChange}
                            showAll={true}
                            error={fieldState.error?.message}
                            disabled={locked || frozen.has("parent") || hasChildren}
                        />
                    )}
                />
                </FormStack>
            </form>
        </Form>
    )

    // Ledger tab state
    const [requestedLedger] = useState(() => parseLedgerView(view))
    const [activeTab, setActiveTab] = useState(requestedLedger ? "ledger" : "form")
    const [dateRange, setDateRange] = useState<LedgerRange | undefined>(requestedLedger?.range)
    const { serverDate } = useServerDate()

    useEffect(() => {
        if (serverDate && !dateRange && activeTab === "ledger") {
            requestAnimationFrame(() => {
                setDateRange({
                    from: new Date(serverDate.getFullYear(), serverDate.getMonth(), 1),
                    to: serverDate,
                })
            })
        }
    }, [serverDate, dateRange, activeTab])

    // Al volver del asiento la ficha se monta de nuevo: la pestaña recuerda el libro mayor y su período.
    const setEntityView = useOptionalGlobalModalActions()?.setEntityView
    const currentView = activeTab === "ledger" ? ledgerView(dateRange) : undefined
    useEffect(() => {
        if (open && account?.id) setEntityView?.("accounting.account", account.id, currentView)
    }, [open, account?.id, currentView, setEntityView])

    // Fetch ledger data only when on the ledger tab and with an account id
    const accountId = account?.id
    const startStr = dateRange ? format(dateRange.from, 'yyyy-MM-dd') : ''
    const endStr = dateRange ? format(dateRange.to, 'yyyy-MM-dd') : ''
    const { data: ledgerData, isLoading: ledgerLoading, error: ledgerError, refetch: refetchLedger } = useLedger(accountId ?? 0, startStr, endStr)

    // Libro mayor en PDF con el mismo rango que se ve en pantalla (ADR-0169).
    const outputRef = useMemo(
        () => (accountId && activeTab === "ledger" && startStr && endStr
            ? { label: "accounting.account", id: accountId, params: { start_date: startStr, end_date: endStr } }
            : null),
        [accountId, activeTab, startStr, endStr],
    )
    const output = useDocumentOutput(outputRef)

    // Ledger command bar with its own URL keys (`ledger_…`): the drawer opens over the accounts list.
    const ledgerQuery = useCollectionQuery(ledgerMovementEntity, { sorting: "client", urlPrefix: "ledger_" })
    const ledgerSearch = ledgerQuery.search

    const { filterFn: filterLedger } = ledgerSearch
    const filteredMovements = useMemo(() => filterLedger(ledgerData?.movements ?? []), [filterLedger, ledgerData?.movements])

    // El asiento se abre en su propia pestaña (ADR-0168).
    const navigator = useNavigator()
    const openEntry = (id: number) => navigator.open({ label: "accounting.journalentry", id })

    const collection = useEntityCollection(
        ledgerMovementEntity,
        { rows: filteredMovements, isFiltered: ledgerSearch.isFiltered, error: ledgerError, refetch: () => { void refetchLedger() } },
        { pagination: { mode: "none" } },
    )

    const ledgerMovementActionsCtx: LedgerMovementActionsCtx = {
        onViewEntry: openEntry,
    }

    const ledgerContent = accountId ? (
        <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden">
            <SkeletonShell isLoading={ledgerLoading} ariaLabel="Cargando libro mayor">
                <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden gap-4">
                    {dateRange && (
                        <LedgerSummaryPanel
                            openingBalance={ledgerData?.opening_balance}
                            periodDebit={ledgerData?.period_debit}
                            periodCredit={ledgerData?.period_credit}
                            closingBalance={ledgerData?.closing_balance}
                            fromDate={dateRange?.from}
                            toDate={dateRange?.to}
                        />
                    )}

                    {/* Table — fills remaining height */}
                    <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
                        {dateRange ? (
                            <Collection.Root
                                collection={collection}
                                query={ledgerQuery}
                                actions={ledgerMovementActions.forCollection(ledgerMovementActionsCtx)}
                                onOpen={(mov) => openEntry(mov.entry_id)}
                            >
                                <Collection.Toolbar>
                                    <PeriodPicker
                                        name="Período"
                                        value={periodOf(dateRange)}
                                        presets={ACCOUNT_PERIOD_PRESETS}
                                        clearable={false}
                                        onChange={(period) => period && setDateRange(datesOf(period))}
                                    />
                                </Collection.Toolbar>
                                <Collection.View
                                    table={ledgerMovementDrawerViews.table}
                                    emptyTitle="Sin movimientos"
                                    emptyDescription="No hay movimientos para el período seleccionado."
                                />
                            </Collection.Root>
                        ) : (
                            <div className="flex-1 flex items-center justify-center text-muted-foreground">
                                Seleccione un rango de fechas para ver los movimientos.
                            </div>
                        )}
                    </div>
                </div>
            </SkeletonShell>
        </div>
    ) : null

    return (
        <>
            <EntityDrawer
                archetype="master"
                label="accounting.account"
                record={account}
                recordPending={recordPending}
                open={open}
                onOpenChange={onOpenChange}
                // Partial data (an EntityBadge row) must not drive archive/restore: wait for the detail.
                actions={recordPending ? [] : forDrawer(account)}
                output={outputRef && ledgerData ? { onPrint: output.print, onDownload: output.download } : undefined}
                form={{ id: "account-form", pending: loading, fields: FORM_FIELDS }}
                identityOptions={account ? { overrideSubtitle: `${account.code || ""} • ${form.watch("name") || account.name}` } : undefined}
            >
                {(ctx) => account ? (
                    <EntityDrawer.Tabs
                        activeTab={activeTab}
                        onTabChange={setActiveTab}
                        tabs={[
                            // forceMount: the footer submits `account-form` from any tab.
                            { value: "form", label: "Ficha", icon: Book, form: true, forceMount: true, content: renderForm(ctx.readOnly || recordPending) },
                            {
                                value: "ledger",
                                label: "Libro Mayor",
                                icon: Book,
                                badge: filteredMovements.length ? filteredMovements.length : undefined,
                                hideRightRail: true,
                                fill: true,
                                content: ledgerContent,
                            },
                        ]}
                    />
                ) : renderForm(ctx.readOnly)}
            </EntityDrawer>
            {recordActions.dialogs}
        </>
    )
}
