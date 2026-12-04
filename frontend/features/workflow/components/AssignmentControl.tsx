"use client"

import type * as React from "react"
import { AlertCircle, CheckCircle2, Loader2, User, Users } from "lucide-react"

import { FormStack } from "@/components/shared"
import { GroupSelector } from "@/components/selectors/GroupSelector"
import { UserSelector } from "@/components/selectors/UserSelector"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { AutoSaveStatus } from "@/hooks/useAutoSaveForm"

export function RowSaveIndicator({ status }: { status: AutoSaveStatus }) {
    return (
        <div className="w-4 h-4 flex items-center justify-center shrink-0">
            {status === "saving"  && <Loader2     className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
            {status === "synced"  && <CheckCircle2 className="h-3.5 w-3.5 text-success" />}
            {status === "error"   && <AlertCircle  className="h-3.5 w-3.5 text-destructive" />}
            {status === "invalid" && <AlertCircle  className="h-3.5 w-3.5 text-warning-text" />}
        </div>
    )
}

interface AssignmentControlProps {
    /** Nombre de la tarea o evento; compone los nombres accesibles. */
    label: string
    mode: "user" | "group"
    userValue: number | null
    groupValue: number | null
    onModeChange: (mode: "user" | "group") => void
    onUserChange: (value: number | null) => void
    onGroupChange: (value: number | null) => void
    status: AutoSaveStatus
    /** Campo extra sobre el responsable (p. ej. día de generación). */
    children?: React.ReactNode
}

/** Responsable de una regla: segmentado Usuario / Grupo (solo iconos) junto a su selector y el estado de guardado. */
export function AssignmentControl({
    label, mode, userValue, groupValue, onModeChange, onUserChange, onGroupChange, status, children,
}: AssignmentControlProps) {
    const ownerLabel = `Responsable: ${label}`
    return (
        <div className="w-full @md:w-80">
            <FormStack>
                {children}
                <div data-assignment-row className="flex items-center">
                    <ToggleGroup
                        type="single"
                        variant="segmented"
                        value={mode}
                        onValueChange={(next) => {
                            if (next === "user" || next === "group") onModeChange(next)
                        }}
                        aria-label={`Tipo de responsable: ${label}`}
                        className="w-fit shrink-0"
                    >
                        <ToggleGroupItem value="user" size="sm" aria-label="Usuario" title="Usuario"><User className="h-3 w-3" aria-hidden /></ToggleGroupItem>
                        <ToggleGroupItem value="group" size="sm" aria-label="Grupo" title="Grupo"><Users className="h-3 w-3" aria-hidden /></ToggleGroupItem>
                    </ToggleGroup>
                    {/* Un solo campo compuesto: el aire va como relleno, no como ritmo entre campos (ADR-0172). */}
                    <div className="min-w-0 flex-1 px-2">
                        {mode === "group" ? (
                            <GroupSelector
                                variant="inline"
                                ariaLabel={ownerLabel}
                                valueMode="id"
                                value={groupValue ?? undefined}
                                onChange={(v) => onGroupChange(typeof v === "number" ? v : null)}
                                placeholder="Añadir grupo..."
                            />
                        ) : (
                            <UserSelector
                                variant="inline"
                                ariaLabel={ownerLabel}
                                value={userValue}
                                onChange={onUserChange}
                                placeholder="Añadir usuario..."
                            />
                        )}
                    </div>
                    <RowSaveIndicator status={status} />
                </div>
            </FormStack>
        </div>
    )
}
