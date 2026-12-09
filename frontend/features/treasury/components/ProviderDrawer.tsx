"use client"

import { useState } from "react"
import Link from "next/link"
import { useInitializeDrawerForm } from "@/hooks/useInitializeDrawerForm"
import { useForm, Controller } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Settings } from "lucide-react"
import { useTerminalProviders } from "../hooks/useTerminalProviders"
import { useProviderRecordActions } from "../hooks/useTerminalRecordActions"
import type { PaymentTerminalProvider, PaymentTerminalProviderCreatePayload, PaymentTerminalProviderUpdatePayload } from "../types"
import { providerActions } from "./providerActions"
import { AccountSelector } from "@/components/selectors/AccountSelector"
import { TreasuryAccountSelector } from "@/components/selectors/TreasuryAccountSelector"
import { AdvancedContactSelector } from "@/components/selectors/AdvancedContactSelector"
import { ProductSelector } from "@/components/selectors/ProductSelector"
import { Form, FormField } from "@/components/ui/form"
import { EntityDrawer, useRecordActions } from "@/features/_shared"
import { LabeledInput, Section, FormStack } from "@/components/shared"
import { toast } from "sonner"
import { providerSchema, type ProviderFormValues } from "./providerDrawerSchema"

interface ProviderDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    provider?: PaymentTerminalProvider | null
    /** The detail is still loading (ADR-0170): the form stays disabled. */
    recordPending?: boolean
    onSuccess?: () => void
}

/** Proveedor de terminal de cobro y sus cuentas de recaudación y comisiones — arquetipo catálogo (ADR-0170). */
export function ProviderDrawer({ open, onOpenChange, provider, recordPending = false, onSuccess }: ProviderDrawerProps) {
    const { createProvider, updateProvider } = useTerminalProviders()
    const [loading, setLoading] = useState(false)

    const form = useForm<ProviderFormValues>({
        resolver: zodResolver(providerSchema),
        defaultValues: {
            name: "",
            supplier: null,
            receivable_account: null,
            commission_expense_account: null,
            commission_iva_account: null,
            commission_product: null,
            default_deposit_account: null,
        }
    })

    useInitializeDrawerForm({
        form,
        open,
        initialData: provider,
        recordPending,
        defaultValues: () => ({
            name: "",
            supplier: null,
            receivable_account: null,
            commission_expense_account: null,
            commission_iva_account: null,
            commission_product: null,
            default_deposit_account: null,
        }),
        mapData: (data) => ({
            name: data.name,
            supplier: data.supplier?.toString() || null,
            receivable_account: data.receivable_account?.toString() || null,
            commission_expense_account: data.commission_expense_account?.toString() || null,
            commission_iva_account: data.commission_iva_account?.toString() || null,
            commission_product: data.commission_product?.toString() || null,
            default_deposit_account: data.default_deposit_account?.toString() || null,
        }),
    })

    // Record actions: same definition, confirmation and permission as the row (ADR-0171).
    const recordActions = useProviderRecordActions()
    const { forDrawer } = useRecordActions(providerActions, recordActions.ctx, "treasury.terminalprovider")

    const onSubmit = async (values: ProviderFormValues) => {
        if (!values.name) {
            toast.error("Por favor, asigne un nombre o seleccione un contacto.")
            return
        }

        setLoading(true)
        try {
            const data = {
                name: values.name,
                supplier: values.supplier ? Number(values.supplier) : undefined,
                receivable_account: values.receivable_account ? Number(values.receivable_account) : undefined,
                commission_expense_account: values.commission_expense_account ? Number(values.commission_expense_account) : undefined,
                commission_iva_account: values.commission_iva_account ? Number(values.commission_iva_account) : undefined,
                commission_product: values.commission_product ? Number(values.commission_product) : undefined,
                default_deposit_account: values.default_deposit_account ? Number(values.default_deposit_account) : null,
                is_active: true,
            }

            if (provider) {
                await updateProvider({ id: provider.id, data: data as unknown as PaymentTerminalProviderUpdatePayload })
            } else {
                // Alta siempre Manual; pasa a TUU al asociarle una key en Integraciones (ADR-0198).
                await createProvider({ ...data, provider_type: "MANUAL" } as unknown as PaymentTerminalProviderCreatePayload)
            }
            onSuccess?.()
            onOpenChange(false)
        } catch {
            // Error handled by hook
        } finally {
            setLoading(false)
        }
    }

    return (
        <>
            <EntityDrawer
                archetype="catalog"
                size="medium"
                label="treasury.terminalprovider"
                record={provider}
                recordPending={recordPending}
                open={open}
                onOpenChange={onOpenChange}
                actions={forDrawer(provider)}
                form={{ id: "provider-form", pending: loading, fields: ["name", "supplier", "receivable_account", "commission_expense_account", "commission_iva_account", "commission_product", "default_deposit_account"] }}
            >
                <Form {...form}>
                    <form id="provider-form" onSubmit={form.handleSubmit(onSubmit)}><FormStack level="sections">
                                <Section title="Información General">
                                <FormStack>
                                    <FormStack>
                                        <Controller
                                            control={form.control}
                                            name="supplier"
                                            render={({ field }) => (
                                                <AdvancedContactSelector
                                                    value={field.value || null}
                                                    onChange={(val) => {
                                                        field.onChange(val)
                                                    }}
                                                    onSelectContact={(contact) => {
                                                        const currentName = form.getValues("name")
                                                        if (!currentName) form.setValue("name", contact.name)
                                                    }}
                                                    label="Contacto / Entidad (Proveedor)"
                                                />
                                            )}
                                        />
                                    </FormStack>

                                    <FormStack>
                                        <FormField
                                            control={form.control}
                                            name="name"
                                            render={({ field }) => (
                                                <LabeledInput
                                                    label="Nombre / Alias"
                                                    required
                                                    {...field}
                                                    placeholder="Ej: Transbank Local Primary"
                                                />
                                            )}
                                        />
                                    </FormStack>
                                </FormStack>
                                </Section>

                                {provider?.provider_type === "TUU" && (
                                    <p className="text-sm text-muted-foreground">
                                        La API key se administra en{" "}
                                        <Link href="/settings/integrations/tuu" className="font-medium text-primary underline underline-offset-2">
                                            Configuración Global → Integraciones → TUU
                                        </Link>.
                                    </p>
                                )}

                                <Section.Header title="Configuración Contable" icon={Settings} />

                                <FormStack>
                                    <FormStack>
                                        <Controller
                                            control={form.control}
                                            name="receivable_account"
                                            render={({ field }) => (
                                                <AccountSelector
                                                    value={field.value || null}
                                                    onChange={(v) => field.onChange(v)}
                                                    accountType="ASSET"
                                                    label="Cuenta Puente Recaudación"
                                                />
                                            )}
                                        />
                                    </FormStack>
                                    <Controller
                                        control={form.control}
                                        name="commission_expense_account"
                                        render={({ field }) => (
                                            <AccountSelector
                                                value={field.value || null}
                                                onChange={(v) => field.onChange(v)}
                                                accountType="EXPENSE"
                                                label="Cuenta Gasto Comisiones"
                                            />
                                        )}
                                    />
                                    <Controller
                                        control={form.control}
                                        name="commission_iva_account"
                                        render={({ field }) => (
                                            <AccountSelector
                                                value={field.value || null}
                                                onChange={(v) => field.onChange(v)}
                                                accountType="ASSET"
                                                label="Cuenta Puente IVA de Comisiones"
                                            />
                                        )}
                                    />
                                    <Controller
                                        control={form.control}
                                        name="commission_product"
                                        render={({ field }) => (
                                            <ProductSelector
                                                value={field.value || null}
                                                onChange={(v) => field.onChange(v)}
                                                label="Producto Servicio Comisión"
                                                productTypes={['SERVICE']}
                                            />
                                        )}
                                    />
                                    <Controller
                                        control={form.control}
                                        name="default_deposit_account"
                                        render={({ field }) => (
                                            <TreasuryAccountSelector
                                                value={field.value || null}
                                                onChange={(v) => field.onChange(v)}
                                                accountTypes={['CHECKING', 'CASH']}
                                                label="Cuenta de Tesorería por Defecto (Depósito)"
                                            />
                                        )}
                                    />
                                </FormStack>
                    </FormStack></form>
                </Form>
            </EntityDrawer>
            {recordActions.dialogs}
        </>
    )
}

export default ProviderDrawer
