"use client"

import { useEffect, useState, type ReactNode } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Cloud, FolderSearch } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Form, FormField } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Banner, Section, SkeletonShell, SubmitButton } from "@/components/shared"
import { Can } from "@/components/auth"
import { NextcloudFilePickerModal } from "@/components/selectors"
import { useNextcloudSettings } from "@/hooks/useNextcloud"
import type { NextcloudSettings } from "@/hooks/nextcloudApi"
import {
    missingForActivation,
    nextcloudSettingsSchema,
    type NextcloudSettingsFormValues,
} from "./NextcloudSettingsView.schema"

const PERMISSION = "core.change_nextcloudsettings"

/** Section.Row no tiene slot de error: va bajo el control, como en los otros formularios de ajustes. */
function withError(control: ReactNode, message: string | undefined) {
    return (
        <div>
            {control}
            {message && <p role="alert" className="mt-1 max-w-72 text-2xs text-destructive">{message}</p>}
        </div>
    )
}

function toFormValues(settings: NextcloudSettings): NextcloudSettingsFormValues {
    return {
        enabled: settings.enabled,
        base_url: settings.base_url,
        public_url: settings.public_url,
        username: settings.username,
        root_path: settings.root_path,
        app_password: "",
    }
}

/**
 * Configuración Global → Integraciones → Nextcloud (ADR-0227). Una cuenta de servicio de solo
 * lectura; la contraseña de aplicación se guarda cifrada y no se vuelve a mostrar. Guardado
 * explícito: activar con datos a medias no tiene sentido, así que no hay autoguardado.
 */
export function NextcloudSettingsView() {
    const { settings, isLoading, updateSettings, isUpdating, testConnection, isTesting } = useNextcloudSettings()
    const [changingPassword, setChangingPassword] = useState(false)
    const [pickingRoot, setPickingRoot] = useState(false)
    const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)

    const form = useForm<NextcloudSettingsFormValues>({
        resolver: zodResolver(nextcloudSettingsSchema),
        defaultValues: { enabled: false, base_url: "", public_url: "", username: "", root_path: "", app_password: "" },
    })

    useEffect(() => {
        if (settings) form.reset(toFormValues(settings))
    }, [settings, form])

    const hasPassword = settings?.has_app_password ?? false
    const showPasswordInput = !hasPassword || changingPassword
    const { isDirty: dirty, dirtyFields } = form.formState
    // El explorador usa la conexión guardada: con datos de conexión sin guardar listaría otro servidor.
    const connectionDirty = Boolean(dirtyFields.enabled || dirtyFields.base_url || dirtyFields.username || dirtyFields.app_password)
    const canBrowseRoot = Boolean(settings?.enabled && hasPassword && !connectionDirty)

    const onSubmit = form.handleSubmit(async (values) => {
        const problem = missingForActivation(values, hasPassword)
        if (problem) {
            form.setError("enabled", { message: problem })
            return
        }
        const { app_password, ...rest } = values
        try {
            await updateSettings(app_password ? { ...rest, app_password } : rest)
            setChangingPassword(false)
            setResult(null)
        } catch {
            // El hook ya mostró el error.
        }
    })

    const onTest = async () => {
        try {
            const outcome = await testConnection()
            setResult(
                outcome.ok
                    ? { ok: true, message: `Conexión correcta: la cuenta ve ${outcome.entries ?? 0} elementos en la carpeta raíz.` }
                    : { ok: false, message: outcome.detail ?? "No se pudo conectar." },
            )
        } catch {
            // El hook ya mostró el error.
        }
    }

    return (
        <SkeletonShell isLoading={isLoading && !settings} ariaLabel="Cargando configuración de Nextcloud">
            <div className="w-full">
                <Section
                    title="Nextcloud"
                    description="Archivos de trabajo de la empresa que se adjuntan como referencia. El ERP solo lee."
                    icon={Cloud}
                >
                    <Form {...form}>
                        <form onSubmit={(event) => { event.preventDefault(); void onSubmit() }}>
                            <FormField
                                control={form.control}
                                name="enabled"
                                render={({ field, fieldState }) => (
                                    <Section.Row
                                        title="Integración activa"
                                        description="Ofrece «Desde Nextcloud» al adjuntar archivos."
                                        control={withError(<Switch checked={field.value} onCheckedChange={field.onChange} aria-label="Integración activa" />, fieldState.error?.message)}
                                    />
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="base_url"
                                render={({ field, fieldState }) => (
                                    <Section.Row
                                        title="Dirección del servidor"
                                        description="La que usa el ERP para hablar con Nextcloud. Un nombre estable de la red privada, con HTTPS si es posible."
                                        control={withError(<Input {...field} aria-label="Dirección del servidor" placeholder="https://nube.ejemplo.ts.net" className="h-control-md w-72" />, fieldState.error?.message)}
                                    />
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="public_url"
                                render={({ field, fieldState }) => (
                                    <Section.Row
                                        title="Dirección para abrir enlaces"
                                        description="La que usan las personas y su cliente de escritorio. Vacío: la misma del servidor."
                                        control={withError(<Input {...field} aria-label="Dirección para abrir enlaces" placeholder="http://192.168.1.135:30027" className="h-control-md w-72" />, fieldState.error?.message)}
                                    />
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="username"
                                render={({ field, fieldState }) => (
                                    <Section.Row
                                        title="Usuario de servicio"
                                        description="Cuenta propia del ERP, con acceso solo a las carpetas que se quieran exponer."
                                        control={withError(<Input {...field} aria-label="Usuario de servicio" autoComplete="off" className="h-control-md w-52" />, fieldState.error?.message)}
                                    />
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="app_password"
                                render={({ field }) =>
                                    showPasswordInput ? (
                                        <Section.Row
                                            title="Contraseña de aplicación"
                                            description="Créala en Nextcloud (Seguridad). Se guarda cifrada y no se vuelve a mostrar."
                                            control={<Input {...field} type="password" autoComplete="new-password" aria-label="Contraseña de aplicación" className="h-control-md w-52" />}
                                            actions={hasPassword ? (
                                                <Button type="button" variant="ghost" size="sm" onClick={() => { field.onChange(""); setChangingPassword(false) }}>
                                                    Cancelar
                                                </Button>
                                            ) : undefined}
                                        />
                                    ) : (
                                        <Section.Row
                                            title="Contraseña de aplicación"
                                            description="Configurada y cifrada; no se vuelve a mostrar."
                                            actions={(
                                                <Can permission={PERMISSION}>
                                                    <Button type="button" variant="ghost" size="sm" onClick={() => setChangingPassword(true)}>
                                                        Cambiar
                                                    </Button>
                                                </Can>
                                            )}
                                        />
                                    )
                                }
                            />
                            <FormField
                                control={form.control}
                                name="root_path"
                                render={({ field, fieldState }) => (
                                    <Section.Row
                                        title="Carpeta raíz"
                                        description="El explorador no sale de esta carpeta. Vacío: toda la cuenta de servicio."
                                        control={withError(
                                            <div className="flex items-center gap-1">
                                                <Input {...field} aria-label="Carpeta raíz" placeholder="/Archivos Imprenta" className="h-control-md w-52" />
                                                <Can permission={PERMISSION}>
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        disabled={!canBrowseRoot}
                                                        title={canBrowseRoot ? undefined : "Guarda la conexión (activa, con contraseña) para explorar"}
                                                        onClick={() => setPickingRoot(true)}
                                                    >
                                                        <FolderSearch className="size-3.5" /> Elegir…
                                                    </Button>
                                                </Can>
                                            </div>,
                                            fieldState.error?.message,
                                        )}
                                    />
                                )}
                            />
                            <Section.Row
                                title="Guardar y probar"
                                description="Prueba la conexión guardada. Guarda primero si cambiaste algo."
                                actions={(
                                    <Can permission={PERMISSION}>
                                        <div className="flex shrink-0 items-center gap-1">
                                            <Button type="button" variant="outline" size="sm" disabled={isTesting || dirty || !hasPassword} onClick={() => void onTest()}>
                                                Probar conexión
                                            </Button>
                                            <SubmitButton type="submit" size="sm" loading={isUpdating} disabled={!dirty && form.getValues("app_password") === ""}>
                                                Guardar
                                            </SubmitButton>
                                        </div>
                                    </Can>
                                )}
                            />
                        </form>
                    </Form>
                    {pickingRoot && (
                        <NextcloudFilePickerModal
                            open
                            mode="folder"
                            onOpenChange={setPickingRoot}
                            onPickFolder={(path) => form.setValue("root_path", path, { shouldDirty: true, shouldValidate: true })}
                        />
                    )}
                    {result && (
                        <Banner tone={result.ok ? "success" : "destructive"} className="mt-3">
                            {result.message}
                        </Banner>
                    )}
                </Section>
            </div>
        </SkeletonShell>
    )
}
