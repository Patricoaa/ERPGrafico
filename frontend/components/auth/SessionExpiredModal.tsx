"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { LogOut, LockKeyhole } from "lucide-react"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { Button } from "@/components/ui/button"
import { Form, FormField } from "@/components/ui/form"
import { BaseModal, Banner, FormStack, LabeledInput, SubmitButton } from "@/components/shared"
import { authApi } from "@/hooks/authApi"
import { errorStatus } from "@/lib/errors"

const schema = z.object({ password: z.string().min(1, { message: "Ingresa tu contraseña" }) })

interface SessionExpiredModalProps {
    open: boolean
    username: string
    /** Called with the new tokens once the same user signed in again. */
    onRestored: (tokens: { access: string; refresh?: string }) => void
    onLogout: () => void
}

/**
 * La sesión venció mientras se trabajaba: pide la contraseña sobre la misma pantalla, sin navegar,
 * para no perder el formulario abierto (P1-16). Solo reingresa al mismo usuario.
 */
export function SessionExpiredModal({ open, username, onRestored, onLogout }: SessionExpiredModalProps) {
    const [error, setError] = useState("")
    const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { password: "" } })

    async function onSubmit(values: z.infer<typeof schema>) {
        setError("")
        try {
            const tokens = await authApi.login({ username, password: values.password })
            form.reset()
            onRestored(tokens)
        } catch (err: unknown) {
            setError(errorStatus(err) === 401 ? "Contraseña incorrecta" : "No se pudo conectar con el servidor. Intenta nuevamente.")
        }
    }

    return (
        <BaseModal
            open={open}
            // La sesión no se puede descartar sin elegir: reingresar o salir.
            onOpenChange={() => undefined}
            showCloseButton={false}
            onEscapeKeyDown={(e) => e.preventDefault()}
            onInteractOutside={(e) => e.preventDefault()}
            size="sm"
            icon={LockKeyhole}
            title="Tu sesión venció"
            description="Ingresa tu contraseña para seguir. Lo que tenías en pantalla se conserva."
            asDialog
        >
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)}>
                    <FormStack>
                        <LabeledInput label="Usuario" value={username} readOnly autoComplete="username" />
                        <FormField
                            control={form.control}
                            name="password"
                            render={({ field, fieldState }) => (
                                <LabeledInput
                                    type="password"
                                    label="Contraseña"
                                    autoComplete="current-password"
                                    autoFocus
                                    error={fieldState.error?.message}
                                    {...field}
                                />
                            )}
                        />
                        {error && <Banner tone="destructive" live="alert">{error}</Banner>}
                        <div className="flex items-center justify-between gap-3">
                            <Button type="button" variant="ghost" onClick={onLogout}>
                                <LogOut className="mr-2 size-4" />
                                Salir
                            </Button>
                            <SubmitButton loading={form.formState.isSubmitting} icon={false}>Continuar</SubmitButton>
                        </div>
                    </FormStack>
                </form>
            </Form>
        </BaseModal>
    )
}
