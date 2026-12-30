"use client"

import { useCallback, useMemo, useState, type ReactNode } from "react"
import { useGlobalModals } from "@/components/providers"
import { ActionConfirmModal, DatePicker, FormStack, LabeledContainer } from "@/components/shared"
import { parseDateOnly, toDateOnlyISO } from "@/lib/utils"
import type { EmployeeActionsCtx, EmployeeRecord } from "../employeeActions"
import { useEmployeeMutations } from "./useEmployeeMutations"
import { businessToday } from "@/lib/business-date"

/** Empleado: confirmation (with the end date) and mutation of its record actions, shared by the row and the drawer (ADR-0171). */
export function useEmployeeRecordActions(): { ctx: EmployeeActionsCtx; dialogs: ReactNode } {
    const { openEntity } = useGlobalModals()
    const { archiveEmployee } = useEmployeeMutations()
    const [target, setTarget] = useState<EmployeeRecord | null>(null)
    const [endDate, setEndDate] = useState("")
    const isArchiving = target?.is_active === true

    const askArchive = useCallback((employee: EmployeeRecord) => {
        setEndDate(businessToday())
        setTarget(employee)
    }, [])

    const confirm = async () => {
        if (!target) return
        try {
            await archiveEmployee({ id: target.id, is_active: !target.is_active, ...(target.is_active ? { end_date: endDate } : {}) })
        } catch {
            // The mutation reports the error
        } finally {
            setTarget(null)
        }
    }

    // Stable: the list re-renders every row when row callbacks change.
    const ctx = useMemo<EmployeeActionsCtx>(() => ({ onEdit: (id) => openEntity("hr.employee", id), onArchive: askArchive }), [openEntity, askArchive])
    const name = target?.contact_detail?.name

    const dialogs = (
        <ActionConfirmModal
            open={target !== null}
            onOpenChange={(open: boolean) => { if (!open) setTarget(null) }}
            title={isArchiving ? "Archivar Empleado" : "Restaurar Empleado"}
            variant={isArchiving ? "warning" : "default"}
            onConfirm={confirm}
            confirmText={isArchiving ? "Archivar" : "Restaurar"}
            disabled={isArchiving && !endDate}
            description={isArchiving ? (
                <FormStack>
                    <p>
                        ¿Archivar la ficha de <strong>{name}</strong>?
                        Dejará de recibir liquidaciones automáticas y de aparecer al crear anticipos o inasistencias.
                        Su historial se conserva y puede restaurarla más adelante.
                    </p>
                    <LabeledContainer label="Fecha de egreso" required>
                        <DatePicker
                            date={endDate ? parseDateOnly(endDate) : undefined}
                            onDateChange={(d) => setEndDate(d ? toDateOnlyISO(d) : "")}
                            className="w-full border-none bg-transparent hover:bg-transparent shadow-none"
                        />
                    </LabeledContainer>
                </FormStack>
            ) : (
                <p>
                    ¿Restaurar la ficha de <strong>{name}</strong>?
                    Se limpiará su fecha de egreso{target?.end_date ? ` (${target.end_date})` : ""}.
                </p>
            )}
        />
    )
    return { ctx, dialogs }
}
