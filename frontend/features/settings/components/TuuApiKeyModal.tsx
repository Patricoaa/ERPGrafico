"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { KeyRound } from "lucide-react"
import { Form, FormField } from "@/components/ui/form"
import { Button } from "@/components/ui/button"
import { ActionConfirmModal, BaseModal, CancelButton, FormFooter, FormStack, LabeledInput, LabeledSelect, SubmitButton } from "@/components/shared"
import { getFieldErrorMessage } from "@/lib/errors"
import { useTerminalProviders } from "@/features/treasury"
import type { PaymentTerminalProvider } from "@/features/treasury"

import { tuuApiKeySchema, type TuuApiKeyFormValues } from "./tuuApiKeyModal.schema"

interface TuuApiKeyModalProps {
    /** `null` pide elegir el proveedor entre `assignable`. */
    provider: PaymentTerminalProvider | null
    assignable: PaymentTerminalProvider[]
    open: boolean
    onOpenChange: (open: boolean) => void
}

/** Asocia, reemplaza o quita la API key TUU de un proveedor. Se monta al abrir. */
export function TuuApiKeyModal({ provider, assignable, open, onOpenChange }: TuuApiKeyModalProps) {
    const { updateProvider, removeProviderApiKey } = useTerminalProviders()
    const [confirmOpen, setConfirmOpen] = useState(false)
    const replacing = provider?.has_api_key ?? false
    const preselected = provider ?? (assignable.length === 1 ? assignable[0] : null)

    const form = useForm<TuuApiKeyFormValues>({
        resolver: zodResolver(tuuApiKeySchema),
        defaultValues: { provider_id: preselected ? String(preselected.id) : "", api_key: "" },
    })

    const onSubmit = async (values: TuuApiKeyFormValues) => {
        const target = provider ?? assignable.find((p) => String(p.id) === values.provider_id)
        if (!target) return
        try {
            await updateProvider({
                id: target.id,
                data: target.has_api_key ? { api_key: values.api_key } : { provider_type: "TUU", api_key: values.api_key },
            })
            onOpenChange(false)
        } catch (error) {
            // El hook ya muestra el aviso; el rechazo de la key queda además en el campo.
            const message = getFieldErrorMessage(error, "api_key")
            if (message) form.setError("api_key", { message })
        }
    }

    const onRemove = async () => {
        if (!provider) return
        try {
            await removeProviderApiKey(provider.id)
            setConfirmOpen(false)
            onOpenChange(false)
        } catch {
            // El hook ya muestra el error.
        }
    }

    return (
        <>
            <BaseModal
                open={open}
                onOpenChange={onOpenChange}
                size="sm"
                icon={KeyRound}
                title={replacing ? "Reemplazar API key" : "Asociar API key"}
                description={provider ? `Proveedor: ${provider.name}` : "Elija el proveedor que representa su cuenta TUU."}
                footer={
                    <FormFooter
                        leftActions={replacing ? (
                            <Button type="button" variant="destructive" onClick={() => setConfirmOpen(true)}>
                                Quitar
                            </Button>
                        ) : undefined}
                        actions={
                            <>
                                <CancelButton onClick={() => onOpenChange(false)} />
                                <SubmitButton type="submit" loading={form.formState.isSubmitting} onClick={form.handleSubmit(onSubmit)}>
                                    {replacing ? "Reemplazar" : "Asociar"}
                                </SubmitButton>
                            </>
                        }
                    />
                }
            >
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)}>
                        <FormStack>
                            {!provider && (
                                <FormField
                                    control={form.control}
                                    name="provider_id"
                                    render={({ field, fieldState }) => (
                                        <LabeledSelect
                                            label="Proveedor de terminal de cobro"
                                            required
                                            value={field.value}
                                            onChange={field.onChange}
                                            options={assignable.map((p) => ({ value: String(p.id), label: p.name }))}
                                            error={fieldState.error?.message}
                                        />
                                    )}
                                />
                            )}
                            <FormField
                                control={form.control}
                                name="api_key"
                                render={({ field, fieldState }) => (
                                    <LabeledInput
                                        label="API key"
                                        type="password"
                                        autoComplete="off"
                                        required
                                        {...field}
                                        placeholder="Pegue la API key de TUU"
                                        hint="Se guarda cifrada y no se vuelve a mostrar."
                                        error={fieldState.error?.message}
                                    />
                                )}
                            />
                        </FormStack>
                    </form>
                </Form>
            </BaseModal>

            <ActionConfirmModal
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                onConfirm={onRemove}
                title="Quitar API key"
                confirmText="Quitar API key"
                description="El proveedor dejará de sincronizar ventas. Las ventas ya importadas se conservan."
                variant="destructive"
            />
        </>
    )
}
