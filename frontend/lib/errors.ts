import { toast } from "sonner"
import type { FieldPath, FieldValues, UseFormSetError } from "react-hook-form"

/**
 * Standard API error shape returned by the Django backend.
 */
export interface ApiError {
    message: string
    detail?: string
    errors?: Record<string, string[]>
    status?: number
}

/**
 * Shape of an Axios-like error with response data.
 */
interface AxiosLikeError {
    response?: {
        data?: {
            error?: string
            detail?: string
            message?: string
            [key: string]: unknown
        }
        status?: number
    }
    message?: string
}

/**
 * Type guard for API errors.
 */
export function isApiError(error: unknown): error is ApiError {
    return (
        typeof error === "object" &&
        error !== null &&
        "message" in error &&
        typeof (error as ApiError).message === "string"
    )
}

/**
 * Type guard for Axios-like errors with response data.
 */
function isAxiosLikeError(error: unknown): error is AxiosLikeError {
    return (
        typeof error === "object" &&
        error !== null &&
        "response" in error &&
        typeof (error as AxiosLikeError).response === "object"
    )
}

/**
 * HTTP status of an API error (Axios-like), or `undefined` when the error has no response.
 */
export function errorStatus(error: unknown): number | undefined {
    return isAxiosLikeError(error) ? error.response?.status : undefined
}

export type ErrorKind = "network" | "unauthorized" | "forbidden" | "not_found" | "server" | "other"

/** Classifies a failed request: no response = network; otherwise by HTTP status. */
export function errorKind(error: unknown): ErrorKind {
    const status = isAxiosLikeError(error) ? error.response?.status : undefined
    if (status !== undefined) {
        if (status === 401) return "unauthorized"
        if (status === 403) return "forbidden"
        if (status === 404) return "not_found"
        if (status >= 500) return "server"
        return "other"
    }
    // Axios network failures have no `response`; the message is the browser's.
    if (typeof error === "object" && error !== null) {
        const { message, code } = error as { message?: unknown; code?: unknown }
        if (message === "Network Error" || message === "Failed to fetch" || code === "ERR_NETWORK" || code === "ECONNABORTED") return "network"
        if ("response" in error && !(error as { response?: unknown }).response) return "network"
    }
    return "other"
}

/**
 * Copy for a list or panel that could not load, by kind of failure. `retry` is false when trying
 * again cannot help (no permission), so the screen does not offer it.
 */
export function loadErrorCopy(error: unknown): { description: string; retry: boolean } {
    switch (errorKind(error)) {
        case "network":
            return { description: "No hay conexión con el servidor. Revisa tu red e intenta nuevamente.", retry: true }
        case "forbidden":
            return { description: "No tienes permiso para ver esta información. Pide acceso a un administrador.", retry: false }
        case "unauthorized":
            return { description: "Tu sesión venció. Vuelve a ingresar para continuar.", retry: false }
        case "server":
            return { description: "El servidor tuvo un problema. Intenta nuevamente en unos minutos.", retry: true }
        case "not_found":
            return { description: "Esta información ya no existe o fue movida.", retry: false }
        default:
            return { description: "Ocurrió un error inesperado. Intenta nuevamente.", retry: true }
    }
}

/**
 * Backend error envelope `{error: {message, code, details, timestamp}}` of an Axios-like error,
 * or `null` when the response does not carry it (network error, DRF flat body…).
 */
export function errorEnvelope(error: unknown): { message: string; code: string; details: Record<string, unknown> } | null {
    if (!isAxiosLikeError(error)) return null
    const env = error.response?.data?.error
    if (typeof env !== "object" || env === null) return null
    const { message, code, details } = env as Record<string, unknown>
    if (typeof message !== "string" || typeof code !== "string") return null
    const detailsObj = typeof details === "object" && details !== null ? (details as Record<string, unknown>) : {}
    return { message, code, details: detailsObj }
}

/**
 * Extract a user-friendly error message from any error type.
 * Handles: Axios errors, ApiError, native Error, and unknown.
 */
export function getErrorMessage(error: unknown): string {
    if (errorKind(error) === "network") return "No hay conexión con el servidor. Revisa tu red."
    // Axios-like errors (most common in this codebase)
    if (isAxiosLikeError(error)) {
        const data = error.response?.data
        if (data) {
            // Handle custom error shape from core.api.exceptions
            if (typeof data.error === "object" && data.error !== null) {
                const errObj = data.error as Record<string, unknown>;
                if (typeof errObj.message === "string") return errObj.message;
                if (Array.isArray(errObj.message) && errObj.message.length > 0) {
                    const firstMsg = (errObj.message as unknown[])[0];
                    if (typeof firstMsg === "string") return firstMsg;
                }
            }

            // DRF standard fields
            if (typeof data.error === "string") return data.error
            if (typeof data.detail === "string") return data.detail
            if (typeof data.message === "string") return data.message

            // Field-level validation errors { field: ["msg"] }
            if (typeof data === "object") {
                const fieldErrors = Object.entries(data)
                    .filter(([, v]) => Array.isArray(v))
                    .map(([key, v]) => `${key}: ${(v as string[]).join(", ")}`)
                if (fieldErrors.length > 0) return fieldErrors.join("\n")
            }

            if (typeof data === "string") return data
        }
    }

    // ApiError shape from lib/result.ts (often returned by API wrappers)
    if (typeof error === "object" && error !== null) {
        const errObj = error as Record<string, unknown>
        if (typeof errObj.message === "string" && "code" in errObj) {
            return errObj.message
        }
    }

    if (isApiError(error)) {
        return error.detail ?? error.message
    }
    if (error instanceof Error) {
        return error.message
    }
    return String(error)
}

/**
 * Extract the first validation message for a specific field from a Django/DRF
 * error response (`error.details.<field>: string[]`). Returns null when absent.
 */
export function getFieldErrorMessage(error: unknown, field: string): string | null {
    if (!isAxiosLikeError(error)) return null
    const data = error.response?.data
    const errObj = data?.error
    if (typeof errObj !== "object" || errObj === null) return null
    const details = (errObj as Record<string, unknown>).details
    if (typeof details !== "object" || details === null) return null
    const fieldValue = (details as Record<string, unknown>)[field]
    if (Array.isArray(fieldValue) && typeof fieldValue[0] === "string") return fieldValue[0]
    if (typeof fieldValue === "string") return fieldValue
    return null
}

/**
 * Apply the backend's field errors (`error.details`) to a react-hook-form form. Keys may be
 * dotted paths (`pricing.adjustments.2.min_quantity`), applied as RHF paths.
 *
 * - `prefix`: only keys starting with it are applied, with the prefix removed
 *   (`variant_updates.0.` → `pricing.base.gross`).
 * - `known`: filter of the (prefix-stripped) paths the form actually renders.
 *
 * Returns the applied paths; the caller shows a toast for whatever was not applied.
 */
export function applyApiFieldErrors<T extends FieldValues>(
    error: unknown,
    setError: UseFormSetError<T>,
    options: { prefix?: string; known?: (path: string) => boolean } = {},
): string[] {
    const env = errorEnvelope(error)
    if (!env) return []
    const { prefix = "", known } = options
    const applied: string[] = []
    for (const [key, value] of Object.entries(env.details)) {
        if (!key.startsWith(prefix)) continue
        const path = key.slice(prefix.length)
        if (!path || (known && !known(path))) continue
        const messages = Array.isArray(value) ? value.filter((m): m is string => typeof m === "string") : [value]
        const message = messages.filter((m) => typeof m === "string").join(" ")
        if (!message) continue
        setError(path as FieldPath<T>, { type: "server", message })
        applied.push(path)
    }
    return applied
}

/**
 * Unified API error handler for toast notifications.
 * Replaces scattered `catch (error: unknown) { toast.error(...) }` patterns.
 *
 * @example
 * try {
 *   await api.post("/endpoint", data)
 *   toast.success("Guardado exitosamente")
 * } catch (error: unknown) {
 *   showApiError(error, "No se pudo guardar")
 * }
 */
export function showApiError(error: unknown, fallbackMessage = "Ha ocurrido un error"): void {
    console.error(fallbackMessage, error)
    const message = getErrorMessage(error)

    if (isApiError(error) && error.errors) {
        const firstFieldErrors = Object.values(error.errors)[0]
        if (firstFieldErrors?.length) {
            toast.error(firstFieldErrors[0])
            return
        }
    }

    toast.error(message || fallbackMessage)
}
