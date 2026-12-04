"use client"

import { Bug } from "lucide-react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Button } from "@/components/ui/button"
import { Form, FormField } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { EmptyState, Section, Skeleton, SubmitButton } from "@/components/shared"
import { formatDebugClock } from "@/lib/debug-clock"
import { useDebugClock } from "../hooks/useDebugClock"
import { useDebugToolsAccess } from "../hooks/useDebugToolsAccess"
import { debugClockSchema, type DebugClockFormValues } from "./DebugClockForm.schema"

export function DebugSettingsView() {
    const allowed = useDebugToolsAccess()
    const { clock, isLoading, isError, refetch, setClock, resetClock, isSaving } = useDebugClock(allowed)
    const form = useForm<DebugClockFormValues>({
        resolver: zodResolver(debugClockSchema),
        defaultValues: { datetime: "" },
    })

    if (!allowed) {
        return <EmptyState context="generic" title="Herramientas de depuración no disponibles" variant="compact" />
    }

    if (isLoading) {
        return <Skeleton data-testid="debug-clock-loading" className="h-48 w-full" />
    }

    if (isError || !clock) {
        return (
            <EmptyState
                context="generic"
                title="No se pudo leer el reloj de depuración"
                variant="compact"
                action={<Button type="button" variant="outline" onClick={() => void refetch()}>Reintentar</Button>}
            />
        )
    }

    const onSubmit = async (values: DebugClockFormValues) => {
        try {
            await setClock(values.datetime)
        } catch {
            // El hook ya muestra el error.
        }
    }

    const onReset = async () => {
        try {
            await resetClock()
            form.reset({ datetime: "" })
        } catch {
            // El hook ya muestra el error.
        }
    }

    return (
        <div className="max-w-xl mx-auto">
            <Section
                title="Reloj del servidor"
                description="Solo desarrollo. Altera la hora de todo el servidor (hora de Santiago); Celery Beat y las APIs externas siguen en hora real. Las sesiones sobreviven a los cambios de hora."
                icon={Bug}
            >
                <Section.Row
                    title="Hora actual del servidor"
                    description={clock.active ? "Reloj alterado" : "Hora real"}
                    value={formatDebugClock(clock.now)}
                    plain
                />
                {clock.active && <Section.Note tone="warning">El reloj del servidor está alterado.</Section.Note>}
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)}>
                        <FormField
                            control={form.control}
                            name="datetime"
                            render={({ field, fieldState }) => (
                                <Section.Row
                                    title="Fecha y hora"
                                    description="Fija una hora de servidor para pruebas locales."
                                    control={(
                                        <div className="w-56">
                                            <Input type="datetime-local" aria-label="Fecha y hora" {...field} className="h-control-md" aria-invalid={!!fieldState.error} />
                                            {fieldState.error?.message && <p role="alert" className="mt-1 text-2xs text-destructive">{fieldState.error.message}</p>}
                                        </div>
                                    )}
                                    actions={(
                                        <div className="flex shrink-0 gap-1">
                                            <SubmitButton loading={isSaving}>Fijar hora</SubmitButton>
                                            <Button type="button" variant="ghost" size="sm" disabled={isSaving || !clock.active} onClick={() => void onReset()}>
                                                Volver a la hora real
                                            </Button>
                                        </div>
                                    )}
                                />
                            )}
                        />
                    </form>
                </Form>
            </Section>
        </div>
    )
}
