"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { get, type FieldValues, type Path, type PathValue, type UseFormReturn } from "react-hook-form"
import type { ZodType } from "zod"

export type AutoSaveStatus = "idle" | "dirty" | "invalid" | "saving" | "synced" | "error"

export type AutoSaveValidateResult = true | string

/** `validate` a partir del esquema Zod del formulario: no se envía lo que el esquema rechaza. */
export function zodValidate<T>(schema: ZodType): (values: T) => AutoSaveValidateResult {
    return (values) => {
        const result = schema.safeParse(values)
        return result.success ? true : result.error.issues[0].message
    }
}

export interface UseAutoSaveFormOptions<T extends FieldValues> {
    form: UseFormReturn<T>
    onSave: (values: T) => Promise<void>
    debounceMs?: number
    enabled?: boolean
    validate?: (values: T) => AutoSaveValidateResult
    syncedDurationMs?: number
}

export interface UseAutoSaveFormReturn {
    status: AutoSaveStatus
    invalidReason: string | null
    lastSavedAt: Date | null
    flush: () => Promise<void>
    retry: () => Promise<void>
}

/**
 * Centralized autosave for react-hook-form.
 *
 * Subscribes to field-level changes via `form.watch(callback)`. Programmatic
 * resets (no `info.name`) are ignored, so loading initial data via
 * `form.reset(values)` does not trigger a save loop. Successful saves
 * re-baseline the form via an internal reset flagged with `isResettingRef`.
 *
 * Statuses: `idle | dirty | invalid | saving | synced | error`.
 */
export function useAutoSaveForm<T extends FieldValues>(
    opts: UseAutoSaveFormOptions<T>,
): UseAutoSaveFormReturn {
    const {
        form,
        onSave,
        debounceMs = 1000,
        enabled = true,
        validate,
        syncedDurationMs = 3000,
    } = opts

    const [status, setStatus] = useState<AutoSaveStatus>("idle")
    const [invalidReason, setInvalidReason] = useState<string | null>(null)
    const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null)

    const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const syncedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const onSaveRef = useRef(onSave)
    const validateRef = useRef(validate)
    const enabledRef = useRef(enabled)
    const debounceMsRef = useRef(debounceMs)
    const isSavingRef = useRef(false)
    const isResettingRef = useRef(false)
    const hasPendingChangesRef = useRef(false)
    const isUnmountedRef = useRef(false)
    // Cuenta las ediciones del usuario para saber si hubo alguna mientras se guardaba.
    const changeCountRef = useRef(0)
    const scheduleSaveRef = useRef<() => void>(() => {})

    useEffect(() => {
        onSaveRef.current = onSave
        validateRef.current = validate
        enabledRef.current = enabled
        debounceMsRef.current = debounceMs
    }, [onSave, validate, enabled, debounceMs])

    const clearDebounce = () => {
        if (debounceTimerRef.current) {
            clearTimeout(debounceTimerRef.current)
            debounceTimerRef.current = null
        }
    }

    const clearSyncedTimer = () => {
        if (syncedTimerRef.current) {
            clearTimeout(syncedTimerRef.current)
            syncedTimerRef.current = null
        }
    }

    const performSaveRef = useRef<() => Promise<void>>(async () => {})

    const performSave = useCallback(async () => {
        if (isSavingRef.current) return
        const values = form.getValues()
        const validation = validateRef.current?.(values) ?? true
        if (validation !== true) {
            setStatus("invalid")
            setInvalidReason(validation)
            return
        }
        isSavingRef.current = true
        const changesAtStart = changeCountRef.current
        const changedMeanwhile = () => changeCountRef.current !== changesAtStart
        // Lo editado durante el guardado no se envió: se vuelve a programar (o se envía ya si la vista se cerró).
        let chained = false
        const saveAgain = () => {
            chained = true
            isSavingRef.current = false
            if (isUnmountedRef.current || !enabledRef.current) void performSaveRef.current()
            else scheduleSaveRef.current()
        }
        setStatus("saving")
        setInvalidReason(null)
        try {
            await onSaveRef.current(values)
            const current = form.getValues()
            isResettingRef.current = true
            form.reset(values, {
                keepValues: true,
                keepErrors: true,
                keepTouched: true,
                keepIsSubmitted: true,
            })
            if (changedMeanwhile()) {
                // La base pasa a ser lo guardado; lo escrito después queda marcado como sin guardar.
                for (const key of Object.keys(current)) {
                    form.setValue(key as Path<T>, current[key] as PathValue<T, Path<T>>, { shouldDirty: true })
                }
                isResettingRef.current = false
                saveAgain()
                return
            }
            isResettingRef.current = false
            hasPendingChangesRef.current = false
            // The save flushed on unmount ends after cleanup: nothing left to show or to schedule.
            if (isUnmountedRef.current) return
            setLastSavedAt(new Date())
            setStatus("synced")
            clearSyncedTimer()
            syncedTimerRef.current = setTimeout(() => {
                setStatus((current) => (current === "synced" ? "idle" : current))
                syncedTimerRef.current = null
            }, syncedDurationMs)
        } catch {
            if (!isUnmountedRef.current) setStatus("error")
            if (changedMeanwhile()) saveAgain()
        } finally {
            if (!chained) isSavingRef.current = false
        }
    }, [form, syncedDurationMs])

    const scheduleSave = useCallback(() => {
        if (!enabledRef.current) return
        if (isSavingRef.current) return
        const validation = validateRef.current?.(form.getValues()) ?? true
        if (validation !== true) {
            clearDebounce()
            setStatus("invalid")
            setInvalidReason(validation)
            return
        }
        setStatus("dirty")
        setInvalidReason(null)
        clearDebounce()
        debounceTimerRef.current = setTimeout(() => {
            debounceTimerRef.current = null
            void performSave()
        }, debounceMsRef.current)
    }, [form, performSave])

    useEffect(() => {
        performSaveRef.current = performSave
        scheduleSaveRef.current = scheduleSave
    }, [performSave, scheduleSave])

    useEffect(() => {
        const subscription = form.watch((_values, info) => {
            if (isResettingRef.current) return
            if (!info.name) return
            // `reset(..., { keepDirtyValues: true })` avisa de cada campo que cambia el servidor: con nada
            // pendiente y el valor igual a su base, no hay edición del usuario que guardar.
            if (
                !hasPendingChangesRef.current &&
                !isSavingRef.current &&
                JSON.stringify(get(form.getValues(), info.name)) === JSON.stringify(get(form.control._defaultValues, info.name))
            ) return
            hasPendingChangesRef.current = true
            if (enabledRef.current) changeCountRef.current += 1
            scheduleSave()
        })
        return () => subscription.unsubscribe()
    }, [form, scheduleSave])

    useEffect(() => {
        isUnmountedRef.current = false
        return () => {
            isUnmountedRef.current = true
            clearDebounce()
            clearSyncedTimer()
            if (hasPendingChangesRef.current && !isSavingRef.current) {
                void performSave()
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const flush = useCallback(async () => {
        clearDebounce()
        if (hasPendingChangesRef.current) {
            await performSave()
        }
    }, [performSave])

    const retry = useCallback(async () => {
        clearDebounce()
        await performSave()
    }, [performSave])

    return { status, invalidReason, lastSavedAt, flush, retry }
}
