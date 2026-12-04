import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { useAutoSaveForm, zodValidate } from './useAutoSaveForm'

interface TestFormValues {
    name: string
    age: number
}

function setupHook(opts?: {
    onSave?: (values: TestFormValues) => Promise<void>
    debounceMs?: number
    enabled?: boolean
    validate?: (values: TestFormValues) => true | string
    syncedDurationMs?: number
    defaultValues?: TestFormValues
}) {
    const onSave = opts?.onSave ?? vi.fn().mockResolvedValue(undefined)
    const defaultValues = opts?.defaultValues ?? { name: 'init', age: 30 }
    // Every status the hook goes through, in order: asserting the sequence does not
    // depend on catching a short-lived state (e.g. 'synced') between two polls.
    const statuses: string[] = []

    const result = renderHook(() => {
        const form = useForm<TestFormValues>({ defaultValues })
        useEffect(() => {
            form.register('name')
            form.register('age')
        }, [form])
        const auto = useAutoSaveForm({
            form,
            onSave,
            debounceMs: opts?.debounceMs ?? 30,
            enabled: opts?.enabled ?? true,
            validate: opts?.validate,
            syncedDurationMs: opts?.syncedDurationMs ?? 80,
        })
        if (statuses[statuses.length - 1] !== auto.status) statuses.push(auto.status)
        return { form, auto }
    })

    return { ...result, onSave, statuses }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

describe('useAutoSaveForm', () => {
    it('schedules no timer when the save flushed on unmount finishes afterwards', async () => {
        const syncedDurationMs = 54_321
        const { result, unmount, onSave } = setupHook({ debounceMs: 10_000, syncedDurationMs })
        act(() => {
            result.current.form.setValue('name', 'changed', { shouldDirty: true })
        })
        await waitFor(() => expect(result.current.auto.status).toBe('dirty'))
        const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout')

        unmount()
        await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
        await wait(0)

        const delays = setTimeoutSpy.mock.calls.map(([, delay]) => delay)
        setTimeoutSpy.mockRestore()
        expect(delays).not.toContain(syncedDurationMs)
    })

    it('starts in idle status with a clean form', () => {
        const { result } = setupHook()
        expect(result.current.auto.status).toBe('idle')
        expect(result.current.auto.invalidReason).toBeNull()
        expect(result.current.auto.lastSavedAt).toBeNull()
    })

    it('debounces the save and fires once after the delay', async () => {
        const { result, onSave } = setupHook({ debounceMs: 300 })

        act(() => {
            result.current.form.setValue('name', 'changed', { shouldDirty: true })
        })

        await waitFor(() => expect(result.current.auto.status).toBe('dirty'))
        expect(onSave).not.toHaveBeenCalled()

        await wait(20)
        expect(onSave).not.toHaveBeenCalled()

        await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
        expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ name: 'changed' }))
    })

    it('coalesces consecutive edits into a single save', async () => {
        const { result, onSave } = setupHook({ debounceMs: 60 })

        act(() => {
            result.current.form.setValue('name', 'a', { shouldDirty: true })
        })
        await wait(20)
        act(() => {
            result.current.form.setValue('name', 'ab', { shouldDirty: true })
        })
        await wait(20)
        act(() => {
            result.current.form.setValue('name', 'abc', { shouldDirty: true })
        })

        expect(onSave).not.toHaveBeenCalled()

        await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
        expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ name: 'abc' }))
    })

    it('transitions through dirty → saving → synced → idle', async () => {
        // The save stays pending until released, so 'saving' is a real, observable state
        let release: () => void = () => {}
        const pending = vi.fn(() => new Promise<void>((resolve) => { release = resolve }))
        const { result, onSave, statuses } = setupHook({ debounceMs: 30, syncedDurationMs: 60, onSave: pending })

        act(() => {
            result.current.form.setValue('name', 'changed', { shouldDirty: true })
        })

        await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(result.current.auto.status).toBe('saving'))
        await act(async () => { release() })
        await waitFor(() => expect(result.current.auto.status).toBe('idle'))
        expect(result.current.auto.lastSavedAt).toBeInstanceOf(Date)
        expect(statuses).toEqual(['idle', 'dirty', 'saving', 'synced', 'idle'])
    })

    it('gates the save when validate returns a string and exposes the reason', async () => {
        const validate = (v: TestFormValues) => v.age >= 18 || 'Debe ser mayor de edad'
        const { result, onSave } = setupHook({ debounceMs: 30, validate })

        act(() => {
            result.current.form.setValue('age', 10, { shouldDirty: true })
        })

        await waitFor(() => expect(result.current.auto.status).toBe('invalid'))
        expect(result.current.auto.invalidReason).toBe('Debe ser mayor de edad')

        await wait(80)
        expect(onSave).not.toHaveBeenCalled()

        act(() => {
            result.current.form.setValue('age', 25, { shouldDirty: true })
        })

        await waitFor(() => expect(result.current.auto.status).toBe('dirty'))
        expect(result.current.auto.invalidReason).toBeNull()

        await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
    })

    it('marks status as error when onSave throws', async () => {
        const onSave = vi.fn().mockRejectedValue(new Error('boom'))
        const { result } = setupHook({ debounceMs: 30, onSave })

        act(() => {
            result.current.form.setValue('name', 'x', { shouldDirty: true })
        })

        await waitFor(() => expect(result.current.auto.status).toBe('error'))
    })

    it('retry() reintenta el save tras error', async () => {
        const onSave = vi
            .fn<(values: TestFormValues) => Promise<void>>()
            .mockRejectedValueOnce(new Error('boom'))
            .mockResolvedValueOnce(undefined)
        const { result } = setupHook({ debounceMs: 30, onSave })

        act(() => {
            result.current.form.setValue('name', 'x', { shouldDirty: true })
        })

        await waitFor(() => expect(result.current.auto.status).toBe('error'))

        await act(async () => {
            await result.current.auto.retry()
        })

        await waitFor(() => expect(result.current.auto.status).toBe('synced'))
        expect(onSave).toHaveBeenCalledTimes(2)
    })

    it('flush() guarda inmediatamente y cancela el debounce pendiente', async () => {
        const { result, onSave } = setupHook({ debounceMs: 5000 })

        act(() => {
            result.current.form.setValue('name', 'urgent', { shouldDirty: true })
        })

        expect(onSave).not.toHaveBeenCalled()

        await act(async () => {
            await result.current.auto.flush()
        })

        expect(onSave).toHaveBeenCalledTimes(1)
        expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ name: 'urgent' }))
    })

    it('respeta enabled=false (no dispara save)', async () => {
        const { result, onSave } = setupHook({ debounceMs: 30, enabled: false })

        act(() => {
            result.current.form.setValue('name', 'x', { shouldDirty: true })
        })

        await wait(80)
        expect(onSave).not.toHaveBeenCalled()
    })

    describe('cambios hechos mientras se guarda', () => {
        function deferredSave() {
            const resolvers: Array<(ok: boolean) => void> = []
            const onSave = vi.fn((_values: TestFormValues) => new Promise<void>((resolve, reject) => {
                resolvers.push((ok) => (ok ? resolve() : reject(new Error('x'))))
            }))
            return { onSave, settle: (ok = true) => act(async () => { resolvers.shift()?.(ok) }) }
        }

        const type = (result: ReturnType<typeof setupHook>['result'], name: string) =>
            act(() => { result.current.form.setValue('name', name, { shouldDirty: true }) })

        it('se envían al terminar y el formulario sigue sucio entretanto', async () => {
            const { onSave, settle } = deferredSave()
            const { result } = setupHook({ onSave })
            type(result, 'a')
            await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
            type(result, 'ab')
            await settle()
            expect(result.current.form.getFieldState('name').isDirty).toBe(true)
            await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2))
            expect(onSave.mock.calls[1][0]).toMatchObject({ name: 'ab' })
            await settle()
            await waitFor(() => expect(result.current.auto.status).toBe('synced'))
            expect(result.current.form.getFieldState('name').isDirty).toBe(false)
        })

        it('volver al valor anterior durante el guardado también queda pendiente', async () => {
            const { onSave, settle } = deferredSave()
            const { result } = setupHook({ onSave })
            type(result, 'otro')
            await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
            type(result, 'init')
            await settle()
            expect(result.current.form.getFieldState('name').isDirty).toBe(true)
            await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2))
            expect(onSave.mock.calls[1][0]).toMatchObject({ name: 'init' })
        })

        it('se envían aunque el guardado en curso falle', async () => {
            const { onSave, settle } = deferredSave()
            const { result } = setupHook({ onSave })
            type(result, 'a')
            await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
            type(result, 'ab')
            await settle(false)
            await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2))
        })

        it('se envían si la vista se cierra antes de que termine', async () => {
            const { onSave, settle } = deferredSave()
            const { result, unmount } = setupHook({ onSave, debounceMs: 30 })
            type(result, 'a')
            await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
            type(result, 'ab')
            unmount()
            await settle()
            await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2))
            expect(onSave.mock.calls[1][0]).toMatchObject({ name: 'ab' })
        })

        it('sin cambios nuevos no vuelve a guardar', async () => {
            const { onSave, settle } = deferredSave()
            const { result } = setupHook({ onSave })
            type(result, 'a')
            await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
            await settle()
            await wait(100)
            expect(onSave).toHaveBeenCalledTimes(1)
        })
    })

    it('zodValidate devuelve el primer mensaje del esquema', () => {
        const validate = zodValidate(z.object({ name: z.string().min(2, 'Muy corto') }))
        expect(validate({ name: 'a' })).toBe('Muy corto')
        expect(validate({ name: 'ab' })).toBe(true)
    })

    describe('datos que llegan del servidor', () => {
        it('un reset con keepDirtyValues no guarda nada', async () => {
            const { result, onSave } = setupHook()
            act(() => { result.current.form.reset({ name: 'del servidor', age: 41 }, { keepDirtyValues: true }) })
            await wait(100)
            expect(onSave).not.toHaveBeenCalled()
            expect(result.current.auto.status).toBe('idle')
        })

        it('volver al valor original tras un valor inválido sale del estado inválido', async () => {
            const { result } = setupHook({ validate: (v) => v.name !== '' || 'Requerido' })
            act(() => { result.current.form.setValue('name', '', { shouldDirty: true }) })
            await waitFor(() => expect(result.current.auto.status).toBe('invalid'))
            act(() => { result.current.form.setValue('name', 'init', { shouldDirty: true }) })
            await waitFor(() => expect(result.current.auto.status).not.toBe('invalid'))
        })
    })

    it('envía lo editado aunque enabled pase a false durante el guardado', async () => {
        const resolvers: Array<() => void> = []
        const onSave = vi.fn((_values: TestFormValues) => new Promise<void>((resolve) => { resolvers.push(resolve) }))
        const { result, rerender } = renderHook(({ enabled }) => {
            const form = useForm<TestFormValues>({ defaultValues: { name: 'init', age: 30 } })
            useEffect(() => { form.register('name') }, [form])
            const auto = useAutoSaveForm({ form, onSave, enabled, debounceMs: 30 })
            return { form, auto }
        }, { initialProps: { enabled: true } })

        act(() => { result.current.form.setValue('name', 'a', { shouldDirty: true }) })
        await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
        act(() => { result.current.form.setValue('name', 'ab', { shouldDirty: true }) })
        rerender({ enabled: false })
        await act(async () => { resolvers.shift()?.() })
        await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2))
        expect(onSave.mock.calls[1][0]).toMatchObject({ name: 'ab' })
        await act(async () => { resolvers.shift()?.() })
        await waitFor(() => expect(result.current.auto.status).not.toBe('saving'))
    })
})
